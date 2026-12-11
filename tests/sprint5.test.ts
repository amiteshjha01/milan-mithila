import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { call, signup } from './helpers'
import { PLACEHOLDER_PHOTO } from '@/lib/security/privacy'
import { PLACEHOLDER_AVATAR } from '@/lib/accounts'

describe('Sprint 5 – C1 to C5 UAT Regression Tests', () => {
  it('C1: Female member discovers Male profiles and Male member discovers Female profiles', async () => {
    const woman = await signup({ fullName: 'Asha Jha', gender: 'Woman' })
    const man = await signup({ fullName: 'Rohan Mishra', gender: 'Man' })
    const profiles = await import('@/app/api/profiles/route')

    // Female sees Male even if client passes ?targetGender=Woman
    const womanView = await call(profiles.GET, 'GET', '/api/profiles?targetGender=Woman', { cookie: woman.cookie })
    expect(womanView.status).toBe(200)
    const womanIds = womanView.json.profiles.map((p: any) => p.id)
    expect(womanIds).toContain(man.profileCode)
    expect(womanIds).not.toContain(woman.profileCode)

    // Male sees Female
    const manView = await call(profiles.GET, 'GET', '/api/profiles?targetGender=Woman', { cookie: man.cookie })
    expect(manView.status).toBe(200)
    expect(manView.json.profiles.map((p: any) => p.id)).toContain(woman.profileCode)
  })

  it('C2: Expressing interest from profile detail persists across reload and unlocks messaging only after ACCEPT', async () => {
    const woman = await signup({ fullName: 'Priya Jha', gender: 'Woman' })
    const man = await signup({ fullName: 'Amit Thakur', gender: 'Man' })
    const interests = await import('@/app/api/interests/route')
    const profileById = await import('@/app/api/profiles/[profileId]/route')
    const messages = await import('@/app/api/messages/route')

    const sent = await call(interests.POST, 'POST', '/api/interests', {
      cookie: woman.cookie,
      body: { action: 'TOGGLE', receiverId: man.profileCode },
    })
    expect(sent.status).toBe(200)
    expect(sent.json.action).toBe('sent')

    // Reload profile detail -> interested: true
    const detail = await call(profileById.GET, 'GET', `/api/profiles/${man.profileCode}`, {
      cookie: woman.cookie,
      params: { profileId: man.profileCode },
    })
    expect(detail.status).toBe(200)
    expect(detail.json.profile.interested).toBe(true)

    // Messaging blocked before ACCEPT
    const blockedMsg = await call(messages.POST, 'POST', '/api/messages', {
      cookie: woman.cookie,
      body: { recipientId: man.profileCode, text: 'Premature message' },
    })
    expect(blockedMsg.status).toBe(403)

    // Accept -> messaging allowed
    const accepted = await call(interests.POST, 'POST', '/api/interests', {
      cookie: man.cookie,
      body: { action: 'ACCEPT', interestId: sent.json.interest._id },
    })
    expect(accepted.status).toBe(200)

    const okMsg = await call(messages.POST, 'POST', '/api/messages', {
      cookie: woman.cookie,
      body: { recipientId: man.profileCode, text: 'Namaskar!' },
    })
    expect(okMsg.status).toBe(200)
  })

  it('C3: Placeholder avatar points to existing /placeholder-user.jpg asset', () => {
    expect(PLACEHOLDER_PHOTO).toBe('/placeholder-user.jpg')
    expect(PLACEHOLDER_AVATAR).toBe('/placeholder-user.jpg')
    expect(fs.existsSync(path.resolve(process.cwd(), 'public/placeholder-user.jpg'))).toBe(true)
  })

  it('C4: Signup succeeds without Gotra or Mool and stores no assumed lineage', async () => {
    const { POST } = await import('@/app/api/auth/signup/route')
    const { MongoProfile } = await import('@/lib/mongodb-models')

    const res = await call(POST, 'POST', '/api/auth/signup', {
      body: {
        fullName: 'Kajal Jha',
        email: 'kajal-no-gotra@example.com',
        password: 'Strong-Password-2027!',
        gender: 'Woman',
        gotra: '',
      },
    })
    expect(res.status).toBe(200)
    const profile: any = await MongoProfile.findOne({ profileCode: res.json.profileCode }).lean()
    expect(profile.gotra).toBeUndefined()
    expect(profile.mool).toBeUndefined()
    expect(profile.ancestralVillage).toBeUndefined()
  })

  it('C5: Logout revokes session and clears cookie', async () => {
    const u = await signup()
    const { POST } = await import('@/app/api/auth/logout/route')
    const { GET } = await import('@/app/api/auth/me/route')

    const out = await call(POST, 'POST', '/api/auth/logout', { cookie: u.cookie })
    expect(out.status).toBe(200)
    expect(out.setCookie).toMatch(/Max-Age=0/i)

    const me = await call(GET, 'GET', '/api/auth/me', { cookie: u.cookie })
    expect(me.status).toBe(401)
  })

  it('Sprint 5.1: Normalizes legacy /images/placeholder-user.jpg at presentation layer without modifying DB or genuine photos', async () => {
    const { normalizeAvatarUrl } = await import('@/lib/security/privacy')
    expect(normalizeAvatarUrl('/images/placeholder-user.jpg')).toBe('/placeholder-user.jpg')
    expect(normalizeAvatarUrl('')).toBe('/placeholder-user.jpg')
    expect(normalizeAvatarUrl('https://cdn.example.com/real.jpg')).toBe('https://cdn.example.com/real.jpg')
    expect(normalizeAvatarUrl('data:image/png;base64,iVBORw0KGgo=')).toBe('data:image/png;base64,iVBORw0KGgo=')

    const legacyBride = await signup({ fullName: 'Legacy Seeded', gender: 'Woman' })
    const viewer = await signup({ fullName: 'Viewer Man', gender: 'Man' })
    const { MongoProfile } = await import('@/lib/mongodb-models')
    const profiles = await import('@/app/api/profiles/route')
    const me = await import('@/app/api/auth/me/route')

    // Simulate an older DB record containing the legacy placeholder path
    await MongoProfile.collection.updateOne(
      { profileCode: legacyBride.profileCode },
      { $set: { photos: [{ url: '/images/placeholder-user.jpg', isPrimary: true, visibility: 'MEMBERS_ONLY' }] } }
    )

    const discover = await call(profiles.GET, 'GET', '/api/profiles', { cookie: viewer.cookie })
    const card = discover.json.profiles.find((p: any) => p.id === legacyBride.profileCode)
    expect(card.avatar).toBe('/placeholder-user.jpg')
    expect(card.photos).toEqual(['/placeholder-user.jpg'])

    const meRes = await call(me.GET, 'GET', '/api/auth/me', { cookie: legacyBride.cookie })
    expect(meRes.json.user.avatar).toBe('/placeholder-user.jpg')

    // DB record itself remains untouched
    const raw: any = await MongoProfile.findOne({ profileCode: legacyBride.profileCode }).lean()
    expect(raw.photos[0].url).toBe('/images/placeholder-user.jpg')
  })
})
