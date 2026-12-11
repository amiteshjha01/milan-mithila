import { NextResponse } from 'next/server'
import { connectMongo } from '@/lib/mongodb'
import { MongoProfile, MongoShareLink, MongoUser } from '@/lib/mongodb-models'
import { checkRateLimit, fail, getClientIp, serverError } from '@/lib/security/guard'
import { hashToken } from '@/lib/security/session'
import { normalizeProfileVisibility, serializeSharedProfile, type ShareScope } from '@/lib/security/privacy'

export const dynamic = 'force-dynamic'

function notFoundResponse() {
  const res = fail(404, 'This shared profile link is invalid, expired, or has been revoked.')
  res.headers.set('Cache-Control', 'no-store')
  res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive')
  res.headers.set('Referrer-Policy', 'no-referrer')
  return res
}

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const blocked = await checkRateLimit(`share-view:${getClientIp(request)}`, 30, 15 * 60_000)
    if (blocked) return blocked

    const { token } = await params
    if (!token || token.length < 20 || token.length > 200) {
      return notFoundResponse()
    }

    const mongo = await connectMongo()
    if (!mongo) return fail(503, 'Service temporarily unavailable.')

    const link: any = await MongoShareLink.findOne({ tokenHash: hashToken(token) }).lean()
    // Explicit revocation and expiration checks (never rely on MongoDB TTL background sweep).
    if (!link || link.revokedAt || new Date(link.expiresAt).getTime() <= Date.now()) {
      return notFoundResponse()
    }

    const [profile, owner]: any[] = await Promise.all([
      MongoProfile.findOne({ profileCode: link.profileCode }).lean(),
      MongoUser.findById(link.userId, 'accountStatus').lean(),
    ])

    if (
      !profile ||
      !owner ||
      owner.accountStatus !== 'ACTIVE' ||
      normalizeProfileVisibility(profile.visibility) === 'PAUSED'
    ) {
      return notFoundResponse()
    }

    await MongoShareLink.updateOne(
      { _id: link._id },
      { $inc: { viewCount: 1 }, $set: { lastViewedAt: new Date() } }
    )

    const res = NextResponse.json({
      ok: true,
      expiresAt: link.expiresAt,
      scope: link.scope,
      // Internal `label` is intentionally omitted from public responses.
      profile: serializeSharedProfile(profile, (link.scope as ShareScope) || 'CARD_ONLY'),
    })
    res.headers.set('Cache-Control', 'no-store')
    res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive')
    res.headers.set('Referrer-Policy', 'no-referrer')
    return res
  } catch (error) {
    return serverError('share/[token] GET', error)
  }
}
