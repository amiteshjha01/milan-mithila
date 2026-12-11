import { Resend } from 'resend'
import {
  buildPasswordChangedEmail,
  buildPasswordResetEmail,
  buildVerificationEmail,
  buildWelcomeEmail,
} from '@/lib/email-templates'

export interface MailResult {
  ok: boolean
  id?: string
  skipped?: boolean
  error?: string
}

let cachedClient: Resend | null = null
let cachedApiKey: string | null = null

function getResendClient(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY?.trim()
  if (!apiKey) return null
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new Resend(apiKey)
    cachedApiKey = apiKey
  }
  return cachedClient
}

function getFromAddress(): string | null {
  const configured = process.env.EMAIL_FROM?.trim()
  if (configured) return configured
  if (process.env.NODE_ENV !== 'production') {
    return 'Mithila Milan <onboarding@resend.dev>'
  }
  return null
}

export function isMailerConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim() && getFromAddress())
}

export function resetMailerClientForTests() {
  cachedClient = null
  cachedApiKey = null
}

export async function sendEmail(params: {
  to: string
  subject: string
  html: string
  text: string
}): Promise<MailResult> {
  const client = getResendClient()
  const from = getFromAddress()

  if (!client || !from) {
    if (process.env.NODE_ENV !== 'test') {
      console.warn('[mailer] Transactional email skipped: RESEND_API_KEY or EMAIL_FROM is not configured.')
    }
    return { ok: false, skipped: true, error: 'Email provider not configured' }
  }

  try {
    const { data, error } = await client.emails.send({
      from,
      to: [params.to],
      subject: params.subject,
      html: params.html,
      text: params.text,
    })

    if (error) {
      console.error(`[mailer] Resend delivery failed: ${error.name || 'ResendError'}`)
      return { ok: false, error: error.message || 'Email delivery failed' }
    }

    return { ok: true, id: data?.id }
  } catch (err) {
    const name = err instanceof Error ? err.name : 'Error'
    console.error(`[mailer] Resend transport error: ${name}`)
    return { ok: false, error: 'Email delivery failed' }
  }
}

export async function sendPasswordResetEmail(
  to: string,
  resetUrl: string,
  name?: string
): Promise<MailResult> {
  if (process.env.NODE_ENV !== 'production' && process.env.MM_LOG_RESET_LINKS === '1') {
    console.info(`[dev-mailer] password reset for ${to}: ${resetUrl}`)
  }
  const rendered = buildPasswordResetEmail({ name, resetUrl, expiresInMinutes: 30 })
  return sendEmail({ to, ...rendered })
}

export async function sendWelcomeEmail(
  to: string,
  dashboardUrl: string,
  name?: string
): Promise<MailResult> {
  const rendered = buildWelcomeEmail({ name, dashboardUrl })
  return sendEmail({ to, ...rendered })
}

export async function sendVerificationEmail(
  to: string,
  verifyUrl: string,
  name?: string
): Promise<MailResult> {
  if (process.env.NODE_ENV !== 'production' && process.env.MM_LOG_RESET_LINKS === '1') {
    console.info(`[dev-mailer] email verification for ${to}: ${verifyUrl}`)
  }
  const rendered = buildVerificationEmail({ name, verifyUrl, expiresInHours: 24 })
  return sendEmail({ to, ...rendered })
}

export async function sendPasswordChangedEmail(
  to: string,
  loginUrl: string,
  name?: string,
  changedAt?: Date
): Promise<MailResult> {
  const rendered = buildPasswordChangedEmail({ name, loginUrl, changedAt })
  return sendEmail({ to, ...rendered })
}
