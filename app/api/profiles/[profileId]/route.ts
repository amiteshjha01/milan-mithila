import { NextResponse } from 'next/server'
import { MithilaProfile, MongoShortlist, MongoInterest, MongoUser } from '@/lib/mongodb-models'
import { authenticate, fail, serverError } from '@/lib/security/guard'
import {
  canViewProfile,
  fieldAccess,
  getConnectionCodes,
  getViewer,
  hasPendingIncomingInterest,
  relationTo,
  serializeProfileDetail,
} from '@/lib/security/privacy'
import { buildCompatibilityBrief } from '@/lib/compatibility'

export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: { params: Promise<{ profileId: string }> }) {
  try {
    const result = await authenticate(request)
    if (!result.ok) return result.response
    const { profileId } = await params
    // Lookup is by public profile code only (no raw ObjectId lookups).
    if (!/^MM-[A-Za-z0-9-]{1,30}$/.test(profileId)) return fail(404, 'Profile not found.')

    const viewer = await getViewer(result.auth)
    const p: any = await MithilaProfile.findOne({ profileCode: profileId }).lean()
    const owner: any = p ? await MongoUser.findById(p.userId, 'accountStatus').lean() : null
    const [connections, pendingIncoming] = p
      ? await Promise.all([getConnectionCodes(viewer), hasPendingIncomingInterest(viewer, p.profileCode)])
      : [new Set<string>(), false]
    const relation = p ? relationTo(p, viewer, connections) : 'MEMBER'

    // 404 (not 403) for hidden profiles so their existence is not revealed.
    if (!p || !canViewProfile(p, relation, owner?.accountStatus === 'ACTIVE', pendingIncoming)) {
      return fail(404, 'Profile not found.')
    }

    const [shortlisted, interested, me] = await Promise.all([
      MongoShortlist.exists({ userId: { $in: viewer.keys }, profileId: p.profileCode }),
      MongoInterest.exists({ senderId: { $in: viewer.keys }, receiverId: p.profileCode }),
      MithilaProfile.findOne({ userId: viewer.userId }).lean(),
    ])
    const profilePayload = {
      ...serializeProfileDetail(p, relation, { shortlisted: Boolean(shortlisted), interested: Boolean(interested) }),
      matchBrief: buildCompatibilityBrief(me, p, fieldAccess(p, relation)),
    }
    const res = NextResponse.json({ ok: true, profile: profilePayload })
    res.headers.set('Cache-Control', 'private, no-store')
    return res
  } catch (error) {
    return serverError('profiles/[id] GET', error)
  }
}
