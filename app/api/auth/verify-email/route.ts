import { NextResponse } from 'next/server'
import { z } from 'zod'
import { connectMongo } from '@/lib/mongodb'
import { MongoProfile, MongoUser } from '@/lib/mongodb-models'
import { checkRateLimit, fail, getClientIp, isSameOriginRequest, readJson, serverError } from '@/lib/security/guard'
import { hashToken } from '@/lib/security/session'

export const dynamic = 'force-dynamic'

const verifySchema = z.object({ token: z.string().min(20).max(200) })

/**
 * Consumes a single-use email verification token and marks the member's email as verified.
 */
export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return fail(403, 'Cross-site request blocked.')
  try {
    const blocked = await checkRateLimit(`verify-email:ip:${getClientIp(request)}`, 20, 60 * 60_000)
    if (blocked) return blocked

    const parsed = verifySchema.safeParse(await readJson(request))
    if (!parsed.success) return fail(400, 'This verification link is invalid or has expired.')

    const mongo = await connectMongo()
    if (!mongo) return fail(503, 'Service temporarily unavailable.')

    const tokenHash = hashToken(parsed.data.token)
    const updated: any = await MongoUser.findOneAndUpdate(
      { emailVerificationToken: tokenHash, emailVerificationExpires: { $gt: new Date() } },
      {
        $set: { isVerified: true },
        $unset: { emailVerificationToken: 1, emailVerificationExpires: 1 },
      },
      { returnDocument: 'after' }
    ).lean()

    if (!updated) return fail(400, 'This verification link is invalid or has expired.')

    await MongoProfile.updateOne(
      { userId: updated._id },
      {
        $set: {
          emailVerified: true,
          verificationLabel: 'Email verified',
        },
      }
    )

    return NextResponse.json({ ok: true, message: 'Your email address has been verified.' })
  } catch (error) {
    return serverError('auth/verify-email', error)
  }
}
