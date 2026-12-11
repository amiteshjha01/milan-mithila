import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sendMock = vi.fn()

vi.mock('resend', () => ({
  Resend: class MockResend {
    emails = {
      send: sendMock,
    }
  },
}))

describe('Transactional mailer & email templates', () => {
  const prevApiKey = process.env.RESEND_API_KEY
  const prevFrom = process.env.EMAIL_FROM

  beforeEach(async () => {
    sendMock.mockReset()
    process.env.RESEND_API_KEY = 're_test_mock_key'
    process.env.EMAIL_FROM = 'Mithila Milan <noreply@mithilamilan.com>'
    const { resetMailerClientForTests } = await import('@/lib/mailer')
    resetMailerClientForTests()
  })

  afterEach(() => {
    if (prevApiKey === undefined) delete process.env.RESEND_API_KEY
    else process.env.RESEND_API_KEY = prevApiKey
    if (prevFrom === undefined) delete process.env.EMAIL_FROM
    else process.env.EMAIL_FROM = prevFrom
  })

  it('sends password reset email via Resend with single-use link and expiry', async () => {
    sendMock.mockResolvedValue({ data: { id: 'email_123' }, error: null })
    const { sendPasswordResetEmail } = await import('@/lib/mailer')

    const res = await sendPasswordResetEmail('asha@example.com', 'https://milan-mithila.vercel.app/reset-password?token=abc', 'Asha Jha')
    expect(res).toEqual({ ok: true, id: 'email_123' })
    expect(sendMock).toHaveBeenCalledTimes(1)
    const arg = sendMock.mock.calls[0][0]
    expect(arg.from).toBe('Mithila Milan <noreply@mithilamilan.com>')
    expect(arg.to).toEqual(['asha@example.com'])
    expect(arg.subject).toContain('Reset your Mithila Milan password')
    expect(arg.html).toContain('Namaskar Asha')
    expect(arg.html).toContain('30 minutes')
    expect(arg.text).toContain('https://milan-mithila.vercel.app/reset-password?token=abc')
  })

  it('handles Resend API error responses gracefully without throwing', async () => {
    sendMock.mockResolvedValue({ data: null, error: { name: 'validation_error', message: 'Domain not verified' } })
    const { sendWelcomeEmail } = await import('@/lib/mailer')

    const res = await sendWelcomeEmail('asha@example.com', 'https://milan-mithila.vercel.app/dashboard', 'Asha')
    expect(res).toEqual({ ok: false, error: 'Domain not verified' })
  })

  it('handles Resend transport exceptions gracefully', async () => {
    sendMock.mockRejectedValue(new Error('Network timeout'))
    const { sendVerificationEmail } = await import('@/lib/mailer')

    const res = await sendVerificationEmail('asha@example.com', 'https://milan-mithila.vercel.app/verify-email?token=xyz', 'Asha')
    expect(res).toEqual({ ok: false, error: 'Email delivery failed' })
  })

  it('skips sending cleanly when RESEND_API_KEY is missing', async () => {
    delete process.env.RESEND_API_KEY
    const { resetMailerClientForTests, sendPasswordChangedEmail } = await import('@/lib/mailer')
    resetMailerClientForTests()

    const res = await sendPasswordChangedEmail('asha@example.com', 'https://milan-mithila.vercel.app/login', 'Asha')
    expect(res.ok).toBe(false)
    expect(res.skipped).toBe(true)
    expect(sendMock).not.toHaveBeenCalled()
  })

  it('HTML-escapes user names in email templates', async () => {
    const { buildWelcomeEmail } = await import('@/lib/email-templates')
    const rendered = buildWelcomeEmail({ name: '<script>alert(1)</script> Jha', dashboardUrl: 'https://milan-mithila.vercel.app/dashboard' })
    expect(rendered.html).not.toContain('<script>')
    expect(rendered.html).toContain('&lt;script&gt;')
  })
})
