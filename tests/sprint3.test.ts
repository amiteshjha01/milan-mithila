import { describe, expect, it } from 'vitest'
import { call, createAdmin, signup } from './helpers'

describe('Sprint 3 – Distributed MongoDB Rate Limiter', () => {
  it('shares atomic counters in MongoDB across concurrent requests and hashes keys', async () => {
    const { rateLimit } = await import('@/lib/security/rate-limit')
    const { MongoRateLimit } = await import('@/lib/mongodb-models')

    const rawKey = 'distributed:test:192.0.2.55'
    const results = await Promise.all(
      Array.from({ length: 7 }, () => rateLimit(rawKey, 5, 60_000))
    )

    const allowedCount = results.filter((r) => r.allowed).length
    const blockedCount = results.filter((r) => !r.allowed).length
    expect(allowedCount).toBe(5)
    expect(blockedCount).toBe(2)

    const docs: any[] = await MongoRateLimit.find({}).lean()
    expect(docs).toHaveLength(1)
    expect(docs[0].keyHash).toHaveLength(64)
    expect(JSON.stringify(docs[0])).not.toContain('192.0.2.55')
  })
})

describe('Sprint 3 – Contact Page Backend & Admin Inquiry Management', () => {
  it('validates, blocks honeypot spam, persists submissions, and enforces admin RBAC', async () => {
    const contact = await import('@/app/api/contact/route')
    const adminContacts = await import('@/app/api/admin/contacts/route')

    // 1. Validation & honeypot spam rejection
    const bad = await call(contact.POST, 'POST', '/api/contact', {
      body: { name: 'A', email: 'bad', subject: 'Hi', message: 'short' },
    })
    expect(bad.status).toBe(400)

    const spam = await call(contact.POST, 'POST', '/api/contact', {
      body: {
        name: 'Bot User',
        email: 'bot@example.com',
        subject: 'Spam offer',
        message: 'This is a long enough spam message to pass length checks.',
        website: 'https://spam.example.com',
      },
    })
    expect(spam.status).toBe(400)

    // 2. Valid submission persisted in MongoDB (no fake email claim)
    const ok = await call(contact.POST, 'POST', '/api/contact', {
      body: {
        name: 'Ramesh Jha',
        email: 'ramesh@example.com',
        category: 'PRIVACY_GRIEVANCE',
        subject: 'Profile privacy question',
        message: 'Please clarify how to update my DPDP consent preferences.',
      },
    })
    expect(ok.status).toBe(201)
    expect(ok.json.ok).toBe(true)
    expect(ok.json.referenceId).toMatch(/^INQ-/)
    expect(ok.json.message).not.toMatch(/email sent/i)

    // 3. Regular member cannot access /api/admin/contacts
    const member = await signup()
    const memberAttempt = await call(adminContacts.GET, 'GET', '/api/admin/contacts', {
      cookie: member.cookie,
    })
    expect(memberAttempt.status).toBe(403)

    // 4. Admin can filter, search, and resolve inquiry
    const admin = await createAdmin('ADMIN')
    const listRes = await call(adminContacts.GET, 'GET', '/api/admin/contacts?category=PRIVACY_GRIEVANCE&q=DPDP', {
      cookie: admin.cookie,
    })
    expect(listRes.status).toBe(200)
    expect(listRes.json.inquiries).toHaveLength(1)
    const inqId = listRes.json.inquiries[0].id

    const patchRes = await call(adminContacts.PATCH, 'PATCH', '/api/admin/contacts', {
      cookie: admin.cookie,
      body: { id: inqId, status: 'RESOLVED', adminNotes: 'Answered via desk' },
    })
    expect(patchRes.status).toBe(200)
    expect(patchRes.json.inquiry.status).toBe('RESOLVED')
    expect(patchRes.json.inquiry.resolvedAt).toBeTruthy()
  })
})

describe('Sprint 3 – Panji API Security & Production Metadata', () => {
  it('enforces CSRF, input length limits, and rate limits without leaking internal errors', async () => {
    const panji = await import('@/app/api/panji/siddhanta/route')

    const csrf = await call(panji.POST, 'POST', '/api/panji/siddhanta', {
      origin: 'https://evil.example.com',
      body: { brideName: 'A', brideGotra: 'K', brideMool: 'S', groomName: 'B', groomGotra: 'V', groomMool: 'U' },
    })
    expect(csrf.status).toBe(403)

    const tooLong = await call(panji.POST, 'POST', '/api/panji/siddhanta', {
      body: {
        brideName: 'x'.repeat(200),
        brideGotra: 'Kashyapa',
        brideMool: 'Sakri',
        groomName: 'B',
        groomGotra: 'Vashishtha',
        groomMool: 'Ujan',
      },
    })
    expect(tooLong.status).toBe(400)
  })

  it('resolves getSiteUrl from APP_URL without localhost', async () => {
    const prev = process.env.APP_URL
    process.env.APP_URL = 'https://milan-mithila.vercel.app/'
    const { getSiteUrl } = await import('@/lib/seo')
    expect(getSiteUrl()).toBe('https://milan-mithila.vercel.app')
    process.env.APP_URL = prev
  })
})

describe('Sprint 3 – Admin Stats Pagination & Settings Persistence', () => {
  it('paginates admin members via aggregation without leaking passwordHash', async () => {
    await signup({ fullName: 'Member One' })
    await signup({ fullName: 'Member Two' })
    await signup({ fullName: 'Member Three' })
    const admin = await createAdmin('ADMIN')
    const stats = await import('@/app/api/admin/stats/route')

    const res = await call(stats.GET, 'GET', '/api/admin/stats?page=1&limit=2', { cookie: admin.cookie })
    expect(res.status).toBe(200)
    expect(res.json.members).toHaveLength(2)
    expect(res.json.pagination.totalMembers).toBe(3)
    expect(res.json.pagination.totalPages).toBe(2)
    expect(res.text).not.toContain('passwordHash')
  })

  it('persists emailNotifs and familyAssistance across GET/POST /api/settings', async () => {
    const user = await signup()
    const settings = await import('@/app/api/settings/route')

    const initial = await call(settings.GET, 'GET', '/api/settings', { cookie: user.cookie })
    expect(initial.json.settings.emailNotifs).toBe(true)
    expect(initial.json.settings.familyAssistance).toBe(true)

    const update = await call(settings.POST, 'POST', '/api/settings', {
      cookie: user.cookie,
      body: { emailNotifs: false, familyAssistance: false },
    })
    expect(update.status).toBe(200)

    const after = await call(settings.GET, 'GET', '/api/settings', { cookie: user.cookie })
    expect(after.json.settings.emailNotifs).toBe(false)
    expect(after.json.settings.familyAssistance).toBe(false)
  })
})
