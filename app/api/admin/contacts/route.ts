import { NextResponse } from 'next/server'
import { z } from 'zod'
import { MongoContactSubmission } from '@/lib/mongodb-models'
import { authenticate, escapeRegex, fail, OBJECT_ID_RE, readJson, serverError } from '@/lib/security/guard'

export const dynamic = 'force-dynamic'

const patchSchema = z.object({
  id: z.string().regex(OBJECT_ID_RE),
  status: z.enum(['NEW', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']),
  adminNotes: z.string().trim().max(1000).optional(),
})

export async function GET(request: Request) {
  try {
    const result = await authenticate(request, { roles: ['ADMIN', 'MODERATOR'], adminSession: true })
    if (!result.ok) return result.response

    const url = new URL(request.url)
    const status = url.searchParams.get('status')?.trim().toUpperCase()
    const category = url.searchParams.get('category')?.trim().toUpperCase()
    const q = url.searchParams.get('q')?.trim().slice(0, 80)
    const page = Math.max(1, Number(url.searchParams.get('page') || 1) || 1)
    const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit') || 20) || 20))

    const filter: Record<string, any> = {}
    if (status && ['NEW', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'].includes(status)) filter.status = status
    if (category && ['GENERAL', 'SUPPORT', 'PRIVACY_GRIEVANCE', 'TRUST_SAFETY', 'PARTNERSHIP'].includes(category)) {
      filter.category = category
    }
    if (q) {
      const rx = { $regex: escapeRegex(q), $options: 'i' }
      filter.$or = [{ name: rx }, { email: rx }, { subject: rx }, { message: rx }]
    }

    const [items, total] = await Promise.all([
      MongoContactSubmission.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      MongoContactSubmission.countDocuments(filter),
    ])

    const res = NextResponse.json({
      ok: true,
      inquiries: items.map((i: any) => ({
        id: String(i._id),
        referenceId: `INQ-${String(i._id).slice(-6).toUpperCase()}`,
        name: i.name,
        email: i.email,
        category: i.category,
        subject: i.subject,
        message: i.message,
        status: i.status,
        adminNotes: i.adminNotes || '',
        resolvedAt: i.resolvedAt || null,
        createdAt: i.createdAt,
      })),
      total,
      page,
      limit,
    })
    res.headers.set('Cache-Control', 'no-store')
    return res
  } catch (error) {
    return serverError('admin/contacts GET', error)
  }
}

export async function PATCH(request: Request) {
  try {
    const result = await authenticate(request, { roles: ['ADMIN', 'MODERATOR'], adminSession: true })
    if (!result.ok) return result.response

    const parsed = patchSchema.safeParse(await readJson(request))
    if (!parsed.success) return fail(400, 'Invalid inquiry update payload.')

    const { id, status, adminNotes } = parsed.data
    const update: Record<string, any> = { status }
    if (adminNotes !== undefined) update.adminNotes = adminNotes
    if (status === 'RESOLVED' || status === 'CLOSED') {
      update.resolvedAt = new Date()
    } else {
      update.resolvedAt = null
    }

    const updated: any = await MongoContactSubmission.findByIdAndUpdate(id, { $set: update }, { returnDocument: 'after' }).lean()
    if (!updated) return fail(404, 'Contact inquiry not found.')

    const res = NextResponse.json({
      ok: true,
      inquiry: {
        id: String(updated._id),
        status: updated.status,
        adminNotes: updated.adminNotes || '',
        resolvedAt: updated.resolvedAt || null,
      },
    })
    res.headers.set('Cache-Control', 'no-store')
    return res
  } catch (error) {
    return serverError('admin/contacts PATCH', error)
  }
}
