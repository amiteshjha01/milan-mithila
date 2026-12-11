import { NextResponse } from 'next/server'
import { MongoUser } from '@/lib/mongodb-models'
import { authenticate, checkRateLimit, fail, serverError } from '@/lib/security/guard'
import { generateToken, hashToken } from '@/lib/security/session'
import { sendVerificationEmail } from '@/lib/mailer'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    const result = await authenticate(request)
    if (!result.ok) return result.response
    const { auth } = result

    const blocked = await checkRateLimit(`resend-verify:user:${auth.user.id}`, 3, 60 * 60_000, 'Too many verification requests. Please try again later.')
    if (blocked) return blocked

    const user: any = await MongoUser.findById(auth.user.id).lean()
    if (!user) return fail(401, 'Authentication required.')
    if (user.isVerified) {
      return NextResponse.json({ ok: true, alreadyVerified: true, message: 'Your email address is already verified.' })
    }

    const base = (process.env.APP_URL || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:3000')).replace(/\/+$/, '')
    if (!base) return fail(503, 'Service temporarily unavailable.')

    const token = generateToken()
    await MongoUser.updateOne(
      { _id: user._id },
      {
        $set: {
          emailVerificationToken: hashToken(token),
          emailVerificationExpires: new Date(Date.now() + 24 * 3600_000),
        },
      }
    )

    const mailResult = await sendVerificationEmail(
      user.email,
      `${base}/verify-email?token=${encodeURIComponent(token)}`,
      user.name
    )

    if (!mailResult.ok && !mailResult.skipped) {
      return fail(502, 'We could not send the verification email right now. Please try again shortly.')
    }

    return NextResponse.json({ ok: true, message: 'Verification email sent. Please check your inbox.' })
  } catch (error) {
    return serverError('auth/resend-verification', error)
  }
}
