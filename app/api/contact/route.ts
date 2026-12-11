import { NextResponse } from 'next/server'
import { z } from 'zod'
import { connectMongo } from '@/lib/mongodb'
import { MongoContactSubmission } from '@/lib/mongodb-models'
import { checkRateLimit, fail, getClientIp, isSameOriginRequest, readJson, serverError } from '@/lib/security/guard'

export const dynamic = 'force-dynamic'

const contactSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(254),
  category: z.enum(['GENERAL', 'SUPPORT', 'PRIVACY_GRIEVANCE', 'TRUST_SAFETY', 'PARTNERSHIP']).default('GENERAL'),
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(10).max(3000),
  // Honeypot spam trap: legitimate browsers leave this empty.
  website: z.string().trim().max(0).optional(),
})

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return fail(403, 'Cross-site request blocked.')
  try {
    const ip = getClientIp(request)
    const blocked = await checkRateLimit(`contact:${ip}`, 5, 60 * 60_000, 'Too many inquiries submitted. Please try again later.')
    if (blocked) return blocked

    const parsed = contactSchema.safeParse(await readJson(request))
    if (!parsed.success) {
      return fail(400, 'Please fill out name, valid email, subject, and message (at least 10 characters).')
    }

    const mongo = await connectMongo()
    if (!mongo) return fail(503, 'Service temporarily unavailable.')

    const { name, email, category, subject, message } = parsed.data
    const created = await MongoContactSubmission.create({
      name,
      email,
      category,
      subject,
      message,
      status: 'NEW',
    })

    const res = NextResponse.json(
      {
        ok: true,
        referenceId: `INQ-${String(created._id).slice(-6).toUpperCase()}`,
        message: 'Your inquiry has been submitted and recorded for review by our community desk.',
      },
      { status: 201 }
    )
    res.headers.set('Cache-Control', 'no-store')
    return res
  } catch (error) {
    return serverError('contact POST', error)
  }
}
