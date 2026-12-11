import { NextResponse } from 'next/server'
import { MongoShareLink } from '@/lib/mongodb-models'
import { authenticate, fail, OBJECT_ID_RE, serverError } from '@/lib/security/guard'

export const dynamic = 'force-dynamic'

export async function DELETE(request: Request, { params }: { params: Promise<{ shareId: string }> }) {
  try {
    const result = await authenticate(request)
    if (!result.ok) return result.response
    const { shareId } = await params
    if (!OBJECT_ID_RE.test(shareId)) return fail(404, 'Share link not found.')

    const updated: any = await MongoShareLink.findOneAndUpdate(
      { _id: shareId, userId: result.auth.user.id, revokedAt: { $exists: false } },
      { $set: { revokedAt: new Date() } },
      { returnDocument: 'after' }
    ).lean()

    if (!updated) {
      const exists = await MongoShareLink.exists({ _id: shareId, userId: result.auth.user.id })
      if (!exists) return fail(404, 'Share link not found.')
    }

    const res = NextResponse.json({ ok: true, message: 'Share link revoked.' })
    res.headers.set('Cache-Control', 'no-store')
    return res
  } catch (error) {
    return serverError('share-links DELETE', error)
  }
}
