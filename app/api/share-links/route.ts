import { NextResponse } from 'next/server'
import { z } from 'zod'
import { MongoProfile, MongoShareLink, MongoUser } from '@/lib/mongodb-models'
import { authenticate, checkRateLimit, fail, readJson, serverError } from '@/lib/security/guard'
import { generateToken, hashToken } from '@/lib/security/session'

export const dynamic = 'force-dynamic'

const createSchema = z.object({
  label: z.string().trim().max(80).optional(),
  scope: z.enum(['CARD_ONLY', 'WITH_FAMILY', 'WITH_CULTURAL']).default('CARD_ONLY'),
  expiryHours: z.union([z.literal(24), z.literal(72), z.literal(168)]).default(72),
})

function linkStatus(doc: any): 'ACTIVE' | 'EXPIRED' | 'REVOKED' {
  if (doc.revokedAt) return 'REVOKED'
  if (new Date(doc.expiresAt).getTime() <= Date.now()) return 'EXPIRED'
  return 'ACTIVE'
}

function appBaseUrl(): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, '')
  return process.env.NODE_ENV === 'production' ? 'https://milan-mithila.vercel.app' : 'http://localhost:3000'
}

export async function GET(request: Request) {
  try {
    const result = await authenticate(request)
    if (!result.ok) return result.response
    const links: any[] = await MongoShareLink.find({ userId: result.auth.user.id })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean()

    const res = NextResponse.json({
      ok: true,
      links: links.map((l) => ({
        id: String(l._id),
        label: l.label || '',
        scope: l.scope,
        status: linkStatus(l),
        expiresAt: l.expiresAt,
        revokedAt: l.revokedAt || null,
        viewCount: l.viewCount || 0,
        lastViewedAt: l.lastViewedAt || null,
        createdAt: l.createdAt,
      })),
    })
    res.headers.set('Cache-Control', 'no-store')
    return res
  } catch (error) {
    return serverError('share-links GET', error)
  }
}

export async function POST(request: Request) {
  try {
    const result = await authenticate(request)
    if (!result.ok) return result.response
    const { auth } = result

    const blocked = await checkRateLimit(`share-create:${auth.user.id}`, 15, 60 * 60_000, 'Too many share links created. Please try again later.')
    if (blocked) return blocked

    const parsed = createSchema.safeParse(await readJson(request))
    if (!parsed.success) return fail(400, 'Invalid share link options.')
    const { label, scope, expiryHours } = parsed.data

    const profile: any = await MongoProfile.findOne({ userId: auth.user.id }, 'profileCode').lean()
    if (!profile) return fail(404, 'Create your profile before generating a share link.')

    const rawToken = generateToken()
    const expiresAt = new Date(Date.now() + expiryHours * 3600_000)

    const created = await MongoShareLink.create({
      tokenHash: hashToken(rawToken),
      userId: auth.user.id,
      profileCode: profile.profileCode,
      ...(label ? { label } : {}),
      scope,
      expiresAt,
    })

    await MongoUser.updateOne(
      { _id: auth.user.id },
      {
        $push: {
          consentLogs: {
            consentType: `SHARE_LINK_CREATED_${scope}`,
            grantedAt: new Date(),
            version: '2026.1',
          },
        },
      }
    )

    const shareUrl = `${appBaseUrl()}/share/${encodeURIComponent(rawToken)}`
    const res = NextResponse.json({
      ok: true,
      shareUrl,
      link: {
        id: String(created._id),
        label: created.label || '',
        scope: created.scope,
        status: 'ACTIVE',
        expiresAt: created.expiresAt,
        viewCount: 0,
        createdAt: created.createdAt,
      },
    })
    res.headers.set('Cache-Control', 'no-store')
    return res
  } catch (error) {
    return serverError('share-links POST', error)
  }
}
