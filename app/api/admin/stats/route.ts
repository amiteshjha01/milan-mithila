import { NextResponse } from 'next/server'
import {
  MongoUser,
  MongoProfile,
  MongoShortlist,
  MongoInterest,
  MongoConversation,
  MongoContactSubmission,
  VipConsultation,
} from '@/lib/mongodb-models'
import { authenticate, serverError } from '@/lib/security/guard'
import { normalizeAvatarUrl } from '@/lib/security/privacy'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    // Independent server-side check: elevated ADMIN-kind session AND ADMIN/MODERATOR role.
    const result = await authenticate(request, { roles: ['ADMIN', 'MODERATOR'], adminSession: true })
    if (!result.ok) return result.response

    const url = new URL(request.url)
    const page = Math.max(1, Number(url.searchParams.get('page') || 1) || 1)
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 50) || 50))
    const skip = (page - 1) * limit

    const [
      totalUsers,
      totalProfiles,
      verifiedProfiles,
      totalShortlists,
      totalInterests,
      totalConversations,
      totalVipConsultations,
      totalContactSubmissions,
      vipConsultations,
      memberRows,
    ] = await Promise.all([
      MongoUser.countDocuments(),
      MongoProfile.countDocuments(),
      MongoProfile.countDocuments({ verified: true }),
      MongoShortlist.countDocuments(),
      MongoInterest.countDocuments(),
      MongoConversation.countDocuments(),
      VipConsultation.countDocuments(),
      MongoContactSubmission.countDocuments(),
      VipConsultation.find().sort({ createdAt: -1 }).limit(20).lean(),
      MongoProfile.aggregate([
        { $sort: { createdAt: -1 } },
        { $skip: skip },
        { $limit: limit },
        {
          $lookup: {
            from: 'users',
            localField: 'userId',
            foreignField: '_id',
            pipeline: [{ $project: { email: 1, role: 1, accountStatus: 1 } }],
            as: 'owner',
          },
        },
        { $unwind: { path: '$owner', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            _id: 1,
            userId: 1,
            profileCode: 1,
            displayName: 1,
            verified: 1,
            verificationLabel: 1,
            gender: 1,
            age: 1,
            currentCity: 1,
            nativeDistrict: 1,
            gotra: 1,
            mool: 1,
            primaryPhoto: { $arrayElemAt: ['$photos.url', 0] },
            createdAt: 1,
            ownerEmail: '$owner.email',
            ownerRole: '$owner.role',
            ownerStatus: '$owner.accountStatus',
          },
        },
      ]),
    ])

    const members = memberRows.map((p: any) => ({
      id: String(p._id),
      userId: String(p.userId),
      profileCode: p.profileCode,
      name: p.displayName,
      email: p.ownerEmail || 'N/A',
      role: p.ownerRole || 'SEEKER',
      accountStatus: p.ownerStatus || 'ACTIVE',
      verified: Boolean(p.verified),
      verificationLabel: p.verificationLabel || 'Email not verified',
      gender: p.gender,
      age: p.age,
      city: p.currentCity,
      nativeDistrict: p.nativeDistrict,
      gotra: p.gotra,
      mool: p.mool,
      avatar: normalizeAvatarUrl(p.primaryPhoto),
      createdAt: p.createdAt,
    }))

    const res = NextResponse.json({
      ok: true,
      stats: {
        totalUsers,
        totalProfiles,
        verifiedProfiles,
        totalShortlists,
        totalInterests,
        totalConversations,
        totalVipConsultations,
        totalContactSubmissions,
      },
      members,
      pagination: {
        page,
        limit,
        totalMembers: totalProfiles,
        totalPages: Math.max(1, Math.ceil(totalProfiles / limit)),
      },
      vipConsultations,
      database: { connected: true },
      viewerRole: result.auth.user.role,
    })
    res.headers.set('Cache-Control', 'no-store')
    return res
  } catch (error) {
    return serverError('admin/stats', error)
  }
}
