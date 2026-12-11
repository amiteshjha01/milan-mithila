import { describe, expect, it } from 'vitest'
import { call, createAdmin, signup } from './helpers'
import { buildCompatibilityBrief } from '@/lib/compatibility'
import { fieldAccess, PLACEHOLDER_PHOTO } from '@/lib/security/privacy'

describe('Sprint 2 – Explainable Compatibility Brief (Why You Match)', () => {
  it('produces deterministic, non-discriminatory explanations without percentages or lineage', () => {
    const viewer = {
      currentCity: 'Bengaluru',
      nativeDistrict: 'Madhubani',
      motherTongue: 'Maithili',
      highestQualification: 'Postgraduate',
      age: 29,
      familyType: 'Nuclear',
      gotra: 'Kashyapa',
      mool: 'Sakri',
      culturalInterests: ['Madhubani Art'],
      valuesAlignment: { relocation: 'Open to relocating', livingArrangement: 'Nuclear setup' },
    }
    const target = {
      currentCity: 'Bengaluru',
      nativeDistrict: 'Madhubani',
      motherTongue: 'Maithili',
      highestQualification: 'Postgraduate',
      age: 27,
      familyType: 'Nuclear',
      gotra: 'Kashyapa', // same gotra must never trigger rejection or appear in brief
      mool: 'Sakri',
      culturalInterests: ['Madhubani Art'],
      valuesAlignment: { relocation: 'Open to relocating', livingArrangement: 'Nuclear setup' },
      valuesVisibility: 'CONNECTIONS',
      culturalVisibility: 'MEMBERS',
      familyVisibility: 'MEMBERS',
    }

    const access = fieldAccess(target, 'CONNECTION')
    const run1 = buildCompatibilityBrief(viewer, target, access)
    const run2 = buildCompatibilityBrief(viewer, target, access)
    expect(run1).toEqual(run2)
    expect(run1.length).toBeGreaterThanOrEqual(2)
    expect(run1.length).toBeLessThanOrEqual(4)
    const joined = run1.join(' ')
    expect(joined).not.toMatch(/%|score|predict/i)
    expect(joined).not.toMatch(/Kashyapa|Sakri|gotra|mool/i)
  })

  it('never leaks restricted valuesAlignment or family fields through matchBrief in APIs', async () => {
    const viewer = await signup({ gender: 'Man', currentCity: 'Delhi', nativeDistrict: 'Darbhanga' })
    const bride = await signup({ gender: 'Woman', currentCity: 'Mumbai', nativeDistrict: 'Madhubani' })
    const me = await import('@/app/api/profile/me/route')
    const profiles = await import('@/app/api/profiles/route')
    const profileById = await import('@/app/api/profiles/[profileId]/route')

    await call(me.POST, 'POST', '/api/profile/me', {
      cookie: viewer.cookie,
      body: { form: { valuesAlignment: { relocation: 'Open to abroad', livingArrangement: 'With parents' } } },
    })
    await call(me.POST, 'POST', '/api/profile/me', {
      cookie: bride.cookie,
      body: {
        form: {
          familyType: 'Joint',
          familyVisibility: 'Only me',
          valuesAlignment: { relocation: 'Open to abroad', livingArrangement: 'With parents' },
          valuesVisibility: 'Only me',
        },
      },
    })

    const listRes = await call(profiles.GET, 'GET', '/api/profiles', { cookie: viewer.cookie })
    const card = listRes.json.profiles.find((p: any) => p.id === bride.profileCode)
    expect(card).toBeDefined()
    expect(Array.isArray(card.matchBrief)).toBe(true)
    expect(card.matchBrief.join(' ')).not.toContain('Open to abroad')
    expect(card.matchBrief.join(' ')).not.toContain('With parents')
    expect(card.matchBrief.join(' ')).not.toContain('Joint')

    const detailRes = await call(profileById.GET, 'GET', `/api/profiles/${bride.profileCode}`, {
      cookie: viewer.cookie,
      params: { profileId: bride.profileCode },
    })
    expect(detailRes.json.profile.matchBrief.join(' ')).not.toContain('Open to abroad')
  })
})

describe('Sprint 2 – Consent-Gated Biodata & Elder Share Links', () => {
  it('stores only hashed tokens, excludes photos/PII/private labels, and enforces expiry, revocation, IDOR, and PAUSED/BLOCKED status', async () => {
    const owner = await signup({
      fullName: 'Sita Jha',
      email: 'sita-secret@example.com',
      phone: '+919876543210',
      gender: 'Woman',
    })
    const other = await signup({ fullName: 'Other User', gender: 'Man' })
    const me = await import('@/app/api/profile/me/route')
    const shareLinks = await import('@/app/api/share-links/route')
    const shareLinkById = await import('@/app/api/share-links/[shareId]/route')
    const publicShare = await import('@/app/api/share/[token]/route')
    const settings = await import('@/app/api/settings/route')
    const { MongoShareLink } = await import('@/lib/mongodb-models')

    // Upload a real photo & private cultural/family details
    await call(me.POST, 'POST', '/api/profile/me', {
      cookie: owner.cookie,
      body: {
        form: {
          employer: 'SecretEmployerCorp',
          annualIncome: '45 LPA Secret',
          gotra: 'SecretGotra',
          culturalVisibility: 'Only me',
          familyDescription: 'SecretFamilyText',
          familyVisibility: 'Only me',
          photos: [{ url: 'https://cdn.example.com/owner-real-photo.jpg', primary: true, visibility: 'PUBLIC' }],
        },
      },
    })

    // 1. Create share link (defaults to 72h & CARD_ONLY)
    const created = await call(shareLinks.POST, 'POST', '/api/share-links', {
      cookie: owner.cookie,
      body: { label: 'Mama ji internal note', scope: 'WITH_CULTURAL' },
    })
    expect(created.status).toBe(200)
    expect(created.json.shareUrl).toMatch(/\/share\/[A-Za-z0-9_-]{20,}/)
    const rawToken = decodeURIComponent(created.json.shareUrl.split('/share/')[1])
    const linkId = created.json.link.id

    // DB stores only SHA-256 hash, never raw token
    const dbDoc: any = await MongoShareLink.findById(linkId).lean()
    expect(dbDoc.tokenHash).toHaveLength(64)
    expect(dbDoc.tokenHash).not.toBe(rawToken)
    expect(JSON.stringify(dbDoc)).not.toContain(rawToken)

    // GET /api/share-links never returns raw token or tokenHash
    const listOwner = await call(shareLinks.GET, 'GET', '/api/share-links', { cookie: owner.cookie })
    expect(listOwner.status).toBe(200)
    expect(listOwner.json.links).toHaveLength(1)
    expect(listOwner.text).not.toContain(rawToken)
    expect(listOwner.text).not.toContain(dbDoc.tokenHash)

    // 2. Public GET /api/share/[token] works without auth, excludes photos, PII, private label, and restricted fields
    const pub = await call(publicShare.GET, 'GET', `/api/share/${rawToken}`, {
      params: { token: rawToken },
    })
    expect(pub.status).toBe(200)
    expect(pub.headers.get('cache-control')).toBe('no-store')
    expect(pub.headers.get('x-robots-tag')).toContain('noindex')
    expect(pub.headers.get('referrer-policy')).toBe('no-referrer')
    expect(pub.json.profile.photos).toEqual([PLACEHOLDER_PHOTO])
    expect(pub.json.profile.image).toBe(PLACEHOLDER_PHOTO)
    expect(pub.json.profile.family).toBeNull()
    expect(pub.json.profile.cultural).toBeNull()
    for (const secret of [
      'owner-real-photo.jpg',
      'sita-secret@example.com',
      '9876543210',
      'SecretEmployerCorp',
      '45 LPA Secret',
      'SecretGotra',
      'SecretFamilyText',
      'Mama ji internal note',
    ]) {
      expect(pub.text).not.toContain(secret)
    }

    // 3. IDOR: other user cannot revoke owner's link
    const idorDel = await call(shareLinkById.DELETE, 'DELETE', `/api/share-links/${linkId}`, {
      cookie: other.cookie,
      params: { shareId: linkId },
    })
    expect(idorDel.status).toBe(404)

    // 4. PAUSED profile invalidates active share link
    await call(settings.POST, 'POST', '/api/settings', { cookie: owner.cookie, body: { visibility: 'PAUSED' } })
    const whilePaused = await call(publicShare.GET, 'GET', `/api/share/${rawToken}`, { params: { token: rawToken } })
    expect(whilePaused.status).toBe(404)
    await call(settings.POST, 'POST', '/api/settings', { cookie: owner.cookie, body: { visibility: 'COMMUNITY' } })

    // 5. Expired link returns 404 even before MongoDB TTL sweep runs
    await MongoShareLink.updateOne({ _id: linkId }, { $set: { expiresAt: new Date(Date.now() - 1000) } })
    const expired = await call(publicShare.GET, 'GET', `/api/share/${rawToken}`, { params: { token: rawToken } })
    expect(expired.status).toBe(404)

    // 6. BLOCKED user invalidates active share link (and revokes user sessions)
    await MongoShareLink.updateOne({ _id: linkId }, { $set: { expiresAt: new Date(Date.now() + 3600_000) } })
    const admin = await createAdmin('ADMIN')
    const adminUsers = await import('@/app/api/admin/users/route')
    await call(adminUsers.POST, 'POST', '/api/admin/users', {
      cookie: admin.cookie,
      body: { action: 'CHANGE_STATUS', userId: owner.userId, status: 'BLOCKED' },
    })
    const whileBlocked = await call(publicShare.GET, 'GET', `/api/share/${rawToken}`, { params: { token: rawToken } })
    expect(whileBlocked.status).toBe(404)

    // 7. Immediate revocation by owner (re-sign in after unblocking)
    await call(adminUsers.POST, 'POST', '/api/admin/users', {
      cookie: admin.cookie,
      body: { action: 'CHANGE_STATUS', userId: owner.userId, status: 'ACTIVE' },
    })
    const login = await import('@/app/api/auth/login/route')
    const reAuth = await call(login.POST, 'POST', '/api/auth/login', {
      body: { email: owner.email, password: owner.password, provider: 'CREDENTIALS' },
    })
    const freshCookie = reAuth.setCookie.split(';')[0]
    const rev = await call(shareLinkById.DELETE, 'DELETE', `/api/share-links/${linkId}`, {
      cookie: freshCookie,
      params: { shareId: linkId },
    })
    expect(rev.status).toBe(200)
    const afterRevoke = await call(publicShare.GET, 'GET', `/api/share/${rawToken}`, { params: { token: rawToken } })
    expect(afterRevoke.status).toBe(404)

    // 8. Invalid / malformed token returns 404
    const bad = await call(publicShare.GET, 'GET', '/api/share/short', { params: { token: 'short' } })
    expect(bad.status).toBe(404)
  })
})
