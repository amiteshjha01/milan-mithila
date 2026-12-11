import { describe, expect, it } from 'vitest'
import { call, signup } from './helpers'
import { HIDDEN_TEXT, PLACEHOLDER_PHOTO } from '@/lib/security/privacy'

describe('Sprint 1 – Incognito / Parda Mode (directional PENDING visibility)', () => {
  it('allows a PENDING interest recipient to view a CONNECTIONS_ONLY sender basic profile without granting CONNECTION privileges', async () => {
    const pardaSender = await signup({ fullName: 'Parda Sender', gender: 'Woman' })
    const recipient = await signup({ fullName: 'Recipient Member', gender: 'Man' })
    const stranger = await signup({ fullName: 'Stranger Member', gender: 'Man' })

    const settings = await import('@/app/api/settings/route')
    const me = await import('@/app/api/profile/me/route')
    const profiles = await import('@/app/api/profiles/route')
    const profileById = await import('@/app/api/profiles/[profileId]/route')
    const interests = await import('@/app/api/interests/route')
    const messages = await import('@/app/api/messages/route')

    // Sender sets CONNECTIONS_ONLY (Parda mode) + connection-gated fields
    await call(settings.POST, 'POST', '/api/settings', {
      cookie: pardaSender.cookie,
      body: { visibility: 'CONNECTIONS_ONLY', culturalVisibility: 'CONNECTIONS' },
    })
    await call(me.POST, 'POST', '/api/profile/me', {
      cookie: pardaSender.cookie,
      body: {
        form: {
          gotra: 'ConnectionOnlyGotra',
          familyDescription: 'ConnectionOnlyFamilySecret',
          familyVisibility: 'Connections only',
          valuesAlignment: { relocation: 'Open to relocating' },
          valuesVisibility: 'Connections only',
          photos: [{ url: 'https://cdn.example.com/parda-secret.jpg', primary: true, visibility: 'MUTUAL_CONSENT' }],
        },
      },
    })

    // 1. Out of Discover for non-connections
    const discoverRes = await call(profiles.GET, 'GET', '/api/profiles', { cookie: recipient.cookie })
    expect(discoverRes.json.profiles.map((p: any) => p.id)).not.toContain(pardaSender.profileCode)

    // 2. Stranger gets 404
    const strangerDetail = await call(profileById.GET, 'GET', `/api/profiles/${pardaSender.profileCode}`, {
      cookie: stranger.cookie,
      params: { profileId: pardaSender.profileCode },
    })
    expect(strangerDetail.status).toBe(404)

    // 3. Sender initiates a PENDING interest to recipient
    const sent = await call(interests.POST, 'POST', '/api/interests', {
      cookie: pardaSender.cookie,
      body: { receiverId: recipient.profileCode },
    })
    expect(sent.status).toBe(200)

    // 4. Recipient CAN now view basic profile (200), but NOT connection-only fields or MUTUAL_CONSENT photos
    const recipientDetail = await call(profileById.GET, 'GET', `/api/profiles/${pardaSender.profileCode}`, {
      cookie: recipient.cookie,
      params: { profileId: pardaSender.profileCode },
    })
    expect(recipientDetail.status).toBe(200)
    expect(recipientDetail.json.profile.gotra).toBe(HIDDEN_TEXT)
    expect(recipientDetail.json.profile.familySummary).toBe(HIDDEN_TEXT)
    expect(recipientDetail.json.profile.valuesAlignment).toBeUndefined()
    expect(recipientDetail.json.profile.photos).toEqual([PLACEHOLDER_PHOTO])
    expect(recipientDetail.text).not.toContain('ConnectionOnlyGotra')
    expect(recipientDetail.text).not.toContain('ConnectionOnlyFamilySecret')
    expect(recipientDetail.text).not.toContain('parda-secret.jpg')

    // 5. Messaging is STILL blocked while interest is only PENDING
    const msgRes = await call(messages.POST, 'POST', '/api/messages', {
      cookie: recipient.cookie,
      body: { recipientId: pardaSender.profileCode, text: 'Hello before accept' },
    })
    expect(msgRes.status).toBe(403)

    // 6. Stranger STILL gets 404 even after sender sent interest to recipient
    const strangerStill404 = await call(profileById.GET, 'GET', `/api/profiles/${pardaSender.profileCode}`, {
      cookie: stranger.cookie,
      params: { profileId: pardaSender.profileCode },
    })
    expect(strangerStill404.status).toBe(404)
  })
})

describe('Sprint 1 – Mithila Cultural Profile & no hardcoded lineage defaults', () => {
  it('does not assign hardcoded Kashyapa or Sakri defaults to new members', async () => {
    const member = await signup({ fullName: 'Neha Thakur', gender: 'Woman' })
    const me = await import('@/app/api/profile/me/route')
    const { MongoProfile } = await import('@/lib/mongodb-models')

    const raw: any = await MongoProfile.findOne({ userId: member.userId }).lean()
    expect(raw.gotra).toBeUndefined()
    expect(raw.mool).toBeUndefined()
    expect(raw.ancestralVillage).toBeUndefined()

    const meRes = await call(me.GET, 'GET', '/api/profile/me', { cookie: member.cookie })
    expect(meRes.status).toBe(200)
    expect(meRes.json.profile.gotra).toBe('')
    expect(meRes.json.profile.mool).toBe('')
    expect(meRes.json.profile.ancestralVillage).toBe('')
  })

  it('stores optional cultural fields and gates them behind culturalVisibility / familyVisibility', async () => {
    const bride = await signup({ fullName: 'Kriti Jha', gender: 'Woman' })
    const viewer = await signup({ fullName: 'Viewer Man', gender: 'Man' })
    const me = await import('@/app/api/profile/me/route')
    const profileById = await import('@/app/api/profiles/[profileId]/route')

    const saveRes = await call(me.POST, 'POST', '/api/profile/me', {
      cookie: bride.cookie,
      body: {
        form: {
          maithiliFluency: 'Native / Fluent',
          ancestralRegion: 'Darbhanga–Madhubani',
          culturalInterests: ['Madhubani Art', 'Vidyapati Sangeet'],
          familyCustoms: 'Sama Chakeva celebration every Kartik',
          culturalVisibility: 'Only me',
          familyVisibility: 'Only me',
        },
      },
    })
    expect(saveRes.status).toBe(200)

    const detail = await call(profileById.GET, 'GET', `/api/profiles/${bride.profileCode}`, {
      cookie: viewer.cookie,
      params: { profileId: bride.profileCode },
    })
    expect(detail.status).toBe(200)
    expect(detail.json.profile.maithiliFluency).toBeUndefined()
    expect(detail.json.profile.ancestralRegion).toBeUndefined()
    expect(detail.json.profile.culturalInterests).toEqual([])
    expect(detail.json.profile.familyCustoms).toBeUndefined()
    expect(detail.text).not.toContain('Sama Chakeva celebration every Kartik')
  })
})

describe('Sprint 1 – Values & Life-Stage Alignment Check-In', () => {
  it('defaults to PRIVATE, supports partial updates and clearing, and shares only per owner permission', async () => {
    const bride = await signup({ fullName: 'Ananya Mishra', gender: 'Woman' })
    const viewer = await signup({ fullName: 'Rohan Jha', gender: 'Man' })
    const me = await import('@/app/api/profile/me/route')
    const profileById = await import('@/app/api/profiles/[profileId]/route')
    const interests = await import('@/app/api/interests/route')

    // 1. Default visibility is 'Only me' (PRIVATE)
    const initial = await call(me.GET, 'GET', '/api/profile/me', { cookie: bride.cookie })
    expect(initial.json.profile.valuesVisibility).toBe('Only me')

    // 2. Partial save
    const save1 = await call(me.POST, 'POST', '/api/profile/me', {
      cookie: bride.cookie,
      body: {
        form: {
          valuesAlignment: {
            relocation: 'Open to relocating',
            careerPriority: 'Both careers equal',
          },
        },
      },
    })
    expect(save1.status).toBe(200)

    // 3. Unconnected viewer cannot see PRIVATE values
    const before = await call(profileById.GET, 'GET', `/api/profiles/${bride.profileCode}`, {
      cookie: viewer.cookie,
      params: { profileId: bride.profileCode },
    })
    expect(before.status).toBe(200)
    expect(before.json.profile.valuesAlignment).toBeUndefined()

    // 4. Connect viewer & bride
    const sent = await call(interests.POST, 'POST', '/api/interests', {
      cookie: viewer.cookie,
      body: { receiverId: bride.profileCode },
    })
    await call(interests.POST, 'POST', '/api/interests', {
      cookie: bride.cookie,
      body: { action: 'ACCEPT', interestId: sent.json.interest._id },
    })

    // Still PRIVATE -> even ACCEPTED connection cannot see it
    const stillPrivate = await call(profileById.GET, 'GET', `/api/profiles/${bride.profileCode}`, {
      cookie: viewer.cookie,
      params: { profileId: bride.profileCode },
    })
    expect(stillPrivate.json.profile.valuesAlignment).toBeUndefined()

    // 5. Bride switches to 'Connections only' and clears careerPriority
    await call(me.POST, 'POST', '/api/profile/me', {
      cookie: bride.cookie,
      body: {
        form: {
          valuesVisibility: 'Connections only',
          valuesAlignment: {
            careerPriority: '',
          },
        },
      },
    })

    const shared = await call(profileById.GET, 'GET', `/api/profiles/${bride.profileCode}`, {
      cookie: viewer.cookie,
      params: { profileId: bride.profileCode },
    })
    expect(shared.json.profile.valuesAlignment).toEqual({ relocation: 'Open to relocating' })
  })
})
