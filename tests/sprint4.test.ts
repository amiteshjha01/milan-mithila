import { afterEach, describe, expect, it, vi } from 'vitest'
import { call, createAdmin, signup } from './helpers'

describe('Sprint 4 – Production Rate Limiter Failure Handling', () => {
  const origEnv = process.env.NODE_ENV

  afterEach(() => {
    ;(process.env as any).NODE_ENV = origEnv
    vi.restoreAllMocks()
  })

  it('allows within limit, blocks over limit, and shares atomic counter across concurrent calls', async () => {
    const { rateLimit } = await import('@/lib/security/rate-limit')
    const key = 'sprint4:atomic:user1'

    const batch1 = await Promise.all([
      rateLimit(key, 3, 60_000),
      rateLimit(key, 3, 60_000),
      rateLimit(key, 3, 60_000),
    ])
    expect(batch1.every((r) => r.allowed)).toBe(true)

    const over = await rateLimit(key, 3, 60_000)
    expect(over.allowed).toBe(false)
    expect(over.unavailable).toBeUndefined()
  })

  it('fails closed with 503 (never 429) in production when MongoDB is unavailable', async () => {
    ;(process.env as any).NODE_ENV = 'production'
    const mongodb = await import('@/lib/mongodb')
    vi.spyOn(mongodb, 'connectMongo').mockResolvedValue(null)

    const { rateLimit } = await import('@/lib/security/rate-limit')
    const { checkRateLimit } = await import('@/lib/security/guard')

    const rl = await rateLimit('prod:down:ip', 10, 60_000)
    expect(rl.allowed).toBe(false)
    expect(rl.unavailable).toBe(true)

    const res = await checkRateLimit('prod:down:ip', 10, 60_000)
    expect(res).not.toBeNull()
    expect(res!.status).toBe(503)

    // Real endpoint check: /api/panji/siddhanta returns 503 instead of 429
    const panji = await import('@/app/api/panji/siddhanta/route')
    const apiRes = await call(panji.POST, 'POST', '/api/panji/siddhanta', {
      body: {
        brideName: 'A',
        brideGotra: 'Kashyapa',
        brideMool: 'Sakri',
        groomName: 'B',
        groomGotra: 'Vashishtha',
        groomMool: 'Ujan',
      },
    })
    expect(apiRes.status).toBe(503)
  })

  it('fails closed with 503 in production when MongoDB rate-limit operation throws', async () => {
    ;(process.env as any).NODE_ENV = 'production'
    const { MongoRateLimit } = await import('@/lib/mongodb-models')
    vi.spyOn(MongoRateLimit, 'updateOne').mockRejectedValue(new Error('MongoNetworkError'))

    const { rateLimit } = await import('@/lib/security/rate-limit')
    const { checkRateLimit } = await import('@/lib/security/guard')

    const rl = await rateLimit('prod:err:ip', 10, 60_000)
    expect(rl.allowed).toBe(false)
    expect(rl.unavailable).toBe(true)

    const res = await checkRateLimit('prod:err:ip', 10, 60_000)
    expect(res!.status).toBe(503)
  })

  it('falls back to local memory limiter in test/development when MongoDB is unavailable', async () => {
    ;(process.env as any).NODE_ENV = 'test'
    const mongodb = await import('@/lib/mongodb')
    vi.spyOn(mongodb, 'connectMongo').mockResolvedValue(null)

    const { rateLimit, resetRateLimits } = await import('@/lib/security/rate-limit')
    resetRateLimits()

    const r1 = await rateLimit('dev:fallback:ip', 1, 60_000)
    const r2 = await rateLimit('dev:fallback:ip', 1, 60_000)
    expect(r1.allowed).toBe(true)
    expect(r2.allowed).toBe(false)
    expect(r2.unavailable).toBeUndefined()
  })
})

describe('Sprint 4 – Settings Persistence Across Logout/Login & Admin Pagination', () => {
  it('persists emailNotifs and familyAssistance across logout and fresh login', async () => {
    const u = await signup()
    const settings = await import('@/app/api/settings/route')
    const logout = await import('@/app/api/auth/logout/route')
    const login = await import('@/app/api/auth/login/route')

    const save = await call(settings.POST, 'POST', '/api/settings', {
      cookie: u.cookie,
      body: { visibility: 'CONNECTIONS_ONLY', emailNotifs: false, familyAssistance: false },
    })
    expect(save.status).toBe(200)

    await call(logout.POST, 'POST', '/api/auth/logout', { cookie: u.cookie })

    const reLogin = await call(login.POST, 'POST', '/api/auth/login', {
      body: { email: u.email, password: u.password, provider: 'CREDENTIALS' },
    })
    expect(reLogin.status).toBe(200)
    const freshCookie = reLogin.setCookie.split(';')[0]

    const loaded = await call(settings.GET, 'GET', '/api/settings', { cookie: freshCookie })
    expect(loaded.status).toBe(200)
    expect(loaded.json.settings.visibility).toBe('CONNECTIONS')
    expect(loaded.json.settings.emailNotifs).toBe(false)
    expect(loaded.json.settings.familyAssistance).toBe(false)
  })

  it('returns distinct pages of members while keeping KPI stats consistent', async () => {
    await signup({ fullName: 'Page User 1' })
    await signup({ fullName: 'Page User 2' })
    await signup({ fullName: 'Page User 3' })
    const admin = await createAdmin('ADMIN')
    const stats = await import('@/app/api/admin/stats/route')

    const p1 = await call(stats.GET, 'GET', '/api/admin/stats?page=1&limit=2', { cookie: admin.cookie })
    const p2 = await call(stats.GET, 'GET', '/api/admin/stats?page=2&limit=2', { cookie: admin.cookie })

    expect(p1.status).toBe(200)
    expect(p2.status).toBe(200)
    expect(p1.json.members).toHaveLength(2)
    expect(p2.json.members).toHaveLength(1)
    expect(p1.json.stats.totalProfiles).toBe(p2.json.stats.totalProfiles)
    expect(p1.json.pagination.totalPages).toBe(2)
    expect(p2.json.pagination.page).toBe(2)
  })
})
