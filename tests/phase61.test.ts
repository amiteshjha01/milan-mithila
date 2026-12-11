import { describe, expect, it } from 'vitest'
import { call, signup } from './helpers'
import { MongoConversation, MongoInterest, MongoProfile } from '@/lib/mongodb-models'
import * as messagesRoute from '@/app/api/messages/route'
import * as interestsRoute from '@/app/api/interests/route'
import * as profileMeRoute from '@/app/api/profile/me/route'

describe('Phase 6.1 – Default /messages conversation list & security', () => {
  it('requires authentication on GET /api/messages', async () => {
    const res = await call(messagesRoute.GET, 'GET', '/api/messages')
    expect(res.status).toBe(401)
  })

  it('returns accepted mutual connections and existing conversations with peerProfile, excludes pending/IDOR, and redacts blocked', async () => {
    const a = await signup({ email: 'phase61a@example.com', fullName: 'Aarav Jha', gender: 'Man' })
    const b = await signup({ email: 'phase61b@example.com', fullName: 'Sita Mishra', gender: 'Woman' })
    const c = await signup({ email: 'phase61c@example.com', fullName: 'Rohan Thakur', gender: 'Man' })
    const d = await signup({ email: 'phase61d@example.com', fullName: 'Meera Choudhary', gender: 'Woman' })

    await call(profileMeRoute.POST, 'POST', '/api/profile/me', {
      cookie: a.cookie,
      body: { firstName: 'Aarav', lastName: 'Jha', gender: 'Man', age: 28, city: 'Patna', nativeDistrict: 'Darbhanga' },
    })
    await call(profileMeRoute.POST, 'POST', '/api/profile/me', {
      cookie: b.cookie,
      body: { firstName: 'Sita', lastName: 'Mishra', gender: 'Woman', age: 25, city: 'Delhi', nativeDistrict: 'Madhubani' },
    })
    await call(profileMeRoute.POST, 'POST', '/api/profile/me', {
      cookie: c.cookie,
      body: { firstName: 'Rohan', lastName: 'Thakur', gender: 'Man', age: 29, city: 'Pune', nativeDistrict: 'Saharsa' },
    })
    await call(profileMeRoute.POST, 'POST', '/api/profile/me', {
      cookie: d.cookie,
      body: { firstName: 'Meera', lastName: 'Choudhary', gender: 'Woman', age: 26, city: 'Noida', nativeDistrict: 'Sitamarhi' },
    })

    const profA = (await MongoProfile.findOne({ userId: a.userId }).lean()) as any
    const profB = (await MongoProfile.findOne({ userId: b.userId }).lean()) as any
    const profC = (await MongoProfile.findOne({ userId: c.userId }).lean()) as any
    const profD = (await MongoProfile.findOne({ userId: d.userId }).lean()) as any

    // Simulate legacy placeholder path on B
    await MongoProfile.updateOne({ _id: profB._id }, { $set: { photos: [{ url: '/images/placeholder-user.jpg', isPrimary: true }] } })

    // A -> B: ACCEPTED mutual connection with a message
    const sendAB = await call(interestsRoute.POST, 'POST', '/api/interests', {
      cookie: a.cookie,
      body: { receiverId: profB.profileCode },
    })
    expect(sendAB.status).toBe(200)
    const acceptAB = await call(interestsRoute.POST, 'POST', '/api/interests', {
      cookie: b.cookie,
      body: { action: 'ACCEPT', interestId: sendAB.json.interest._id },
    })
    expect(acceptAB.status).toBe(200)

    const postMsg = await call(messagesRoute.POST, 'POST', '/api/messages', {
      cookie: a.cookie,
      body: { recipientId: profB.profileCode, text: 'Pranam Sita ji' },
    })
    expect(postMsg.status).toBe(200)

    // A -> C: ACCEPTED mutual connection without any MongoConversation document
    const sendAC = await call(interestsRoute.POST, 'POST', '/api/interests', {
      cookie: a.cookie,
      body: { receiverId: profC.profileCode },
    })
    expect(sendAC.status).toBe(200)
    await MongoInterest.updateOne({ _id: sendAC.json.interest._id }, { $set: { status: 'ACCEPTED' } })

    // A -> D: PENDING only (must NOT appear in A's conversations)
    await call(interestsRoute.POST, 'POST', '/api/interests', {
      cookie: a.cookie,
      body: { receiverId: profD.profileCode },
    })

    // Unrelated C <-> D conversation (IDOR check: must NOT appear for A)
    await MongoConversation.create({
      participants: [profC.profileCode, profD.profileCode],
      lastMessageText: 'Private C-D chat',
      lastMessageAt: new Date(),
      status: 'ACTIVE',
      messages: [{ senderId: profC.profileCode, text: 'Private C-D chat', sentAt: new Date(), isRead: false }],
    })

    // Default GET /api/messages for A (no targetUserId)
    const listRes = await call(messagesRoute.GET, 'GET', '/api/messages', { cookie: a.cookie })
    expect(listRes.status).toBe(200)
    expect(listRes.json.ok).toBe(true)
    expect(listRes.json.count).toBe(2)

    const convB = listRes.json.conversations.find((x: any) => x.peerProfile?.id === profB.profileCode)
    expect(convB).toBeDefined()
    expect(convB.peerProfile.name).toContain('Sita')
    expect(convB.peerProfile.avatar).toBe('/placeholder-user.jpg')
    expect(convB.lastMessageText).toBe('Pranam Sita ji')
    expect(convB.messages.length).toBeGreaterThanOrEqual(1)

    const convC = listRes.json.conversations.find((x: any) => x.peerProfile?.id === profC.profileCode)
    expect(convC).toBeDefined()
    expect(convC.peerProfile.name).toContain('Rohan')
    expect(convC.messages).toHaveLength(0)

    // Pending D and unrelated C-D chat must not leak to A
    const leakedD = listRes.json.conversations.find((x: any) => x.peerProfile?.id === profD.profileCode)
    expect(leakedD).toBeUndefined()
    expect(JSON.stringify(listRes.json)).not.toContain('Private C-D chat')

    // Block A <-> B conversation and verify messages are redacted
    await MongoConversation.updateOne(
      { participants: { $all: [profA.profileCode, profB.profileCode] } },
      { $set: { status: 'BLOCKED' } }
    )
    const blockedListRes = await call(messagesRoute.GET, 'GET', '/api/messages', { cookie: a.cookie })
    const blockedB = blockedListRes.json.conversations.find((x: any) => x.peerProfile?.id === profB.profileCode)
    expect(blockedB.status).toBe('BLOCKED')
    expect(blockedB.lastMessageText).toBe('Conversation blocked')
    expect(blockedB.messages).toHaveLength(0)
  })
})
