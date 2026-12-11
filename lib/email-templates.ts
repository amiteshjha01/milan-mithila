/**
 * Responsive, brand-aligned transactional email templates for Mithila Milan.
 * All dynamic user-supplied strings are HTML-escaped to prevent injection.
 */

export interface RenderedEmail {
  subject: string
  html: string
  text: string
}

const BRAND_NAME = 'Mithila Milan'
const BRAND_TAGLINE = 'Maithil Matrimony Rooted in Culture, Consent & Care'
const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL || 'support@mithilamilan.com'
const SITE_URL = (process.env.APP_URL || 'https://milan-mithila.vercel.app').replace(/\/+$/, '')

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function firstNameOf(name?: string): string {
  const trimmed = (name || '').trim()
  if (!trimmed) return 'Member'
  return trimmed.split(/\s+/)[0]
}

function renderLayout(opts: {
  preheader: string
  heading: string
  greeting: string
  bodyHtml: string
  ctaLabel?: string
  ctaUrl?: string
  footnoteHtml?: string
}): string {
  const safePreheader = escapeHtml(opts.preheader)
  const safeHeading = escapeHtml(opts.heading)
  const safeGreeting = escapeHtml(opts.greeting)
  const safeCtaUrl = opts.ctaUrl ? escapeHtml(opts.ctaUrl) : ''
  const safeCtaLabel = opts.ctaLabel ? escapeHtml(opts.ctaLabel) : ''

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeHeading}</title>
</head>
<body style="margin:0;padding:0;background-color:#FAF8F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1F2933;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${safePreheader}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FAF8F5;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background-color:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E8E1D5;">
          <!-- Header -->
          <tr>
            <td style="background-color:#163B30;padding:28px 32px;border-bottom:3px solid #C9A227;">
              <p style="margin:0;font-size:22px;font-weight:700;letter-spacing:0.4px;color:#FAF8F5;font-family:Georgia,'Times New Roman',serif;">
                ${BRAND_NAME}
              </p>
              <p style="margin:4px 0 0;font-size:12px;letter-spacing:0.6px;color:#D8C9A3;">
                ${BRAND_TAGLINE}
              </p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 16px;font-size:21px;line-height:1.3;color:#163B30;font-family:Georgia,'Times New Roman',serif;">
                ${safeHeading}
              </h1>
              <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#2D3748;">
                ${safeGreeting}
              </p>
              ${opts.bodyHtml}
              ${
                safeCtaUrl && safeCtaLabel
                  ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0;">
                      <tr>
                        <td style="border-radius:10px;background-color:#8C2D19;">
                          <a href="${safeCtaUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 26px;font-size:15px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                            ${safeCtaLabel}
                          </a>
                        </td>
                      </tr>
                    </table>
                    <p style="margin:0 0 16px;font-size:12px;line-height:1.5;color:#64748B;word-break:break-all;">
                      If the button does not work, copy and paste this link into your browser:<br />
                      <a href="${safeCtaUrl}" style="color:#163B30;text-decoration:underline;">${safeCtaUrl}</a>
                    </p>`
                  : ''
              }
              ${
                opts.footnoteHtml
                  ? `<div style="margin-top:20px;padding-top:16px;border-top:1px solid #EDE7DC;font-size:13px;line-height:1.6;color:#5A6572;">
                      ${opts.footnoteHtml}
                    </div>`
                  : ''
              }
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#F5F0E6;padding:20px 32px;border-top:1px solid #E8E1D5;font-size:12px;line-height:1.6;color:#5A6572;">
              <p style="margin:0 0 6px;">
                Need assistance? Contact our support desk at
                <a href="mailto:${escapeHtml(SUPPORT_EMAIL)}" style="color:#163B30;text-decoration:underline;">${escapeHtml(SUPPORT_EMAIL)}</a>.
              </p>
              <p style="margin:0;color:#7B848F;">
                &copy; ${new Date().getFullYear()} ${BRAND_NAME} &middot;
                <a href="${escapeHtml(SITE_URL)}" style="color:#7B848F;text-decoration:underline;">${escapeHtml(SITE_URL)}</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

export function buildWelcomeEmail(opts: { name?: string; dashboardUrl: string }): RenderedEmail {
  const first = firstNameOf(opts.name)
  const subject = `Welcome to ${BRAND_NAME} — Your Maithil Matrimony Journey Begins`
  const bodyHtml = `
    <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#2D3748;">
      Welcome to <strong>${BRAND_NAME}</strong>. We are honoured to support you and your family in finding a thoughtful, culturally rooted life partner.
    </p>
    <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#2D3748;">
      Your member profile has been created. You can complete your cultural lineage, family background, and privacy preferences anytime from your dashboard.
    </p>`
  const footnoteHtml = `
    <p style="margin:0;">Your profile visibility and cultural details remain under your explicit control in <strong>Settings &rarr; Privacy</strong>.</p>`

  return {
    subject,
    html: renderLayout({
      preheader: `Namaskar ${first}, welcome to Mithila Milan.`,
      heading: `Welcome to ${BRAND_NAME}`,
      greeting: `Namaskar ${first},`,
      bodyHtml,
      ctaLabel: 'Open Your Dashboard',
      ctaUrl: opts.dashboardUrl,
      footnoteHtml,
    }),
    text: [
      `Namaskar ${first},`,
      '',
      `Welcome to ${BRAND_NAME}. We are honoured to support you and your family in finding a thoughtful, culturally rooted life partner.`,
      '',
      `Open your dashboard: ${opts.dashboardUrl}`,
      '',
      `Your profile visibility and cultural details remain under your explicit control in Settings.`,
      `Need help? Contact ${SUPPORT_EMAIL}`,
    ].join('\n'),
  }
}

export function buildPasswordResetEmail(opts: {
  name?: string
  resetUrl: string
  expiresInMinutes?: number
}): RenderedEmail {
  const first = firstNameOf(opts.name)
  const mins = opts.expiresInMinutes ?? 30
  const subject = `Reset your ${BRAND_NAME} password`
  const bodyHtml = `
    <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#2D3748;">
      We received a request to reset the password for your ${BRAND_NAME} account. Click the button below to choose a new password.
    </p>
    <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#8C2D19;font-weight:600;">
      This link expires in ${mins} minutes and can only be used once.
    </p>`
  const footnoteHtml = `
    <p style="margin:0;">If you did not request a password reset, you can safely ignore this email — your password has not been changed.</p>`

  return {
    subject,
    html: renderLayout({
      preheader: `Reset your Mithila Milan password (valid for ${mins} minutes).`,
      heading: 'Reset Your Password',
      greeting: `Namaskar ${first},`,
      bodyHtml,
      ctaLabel: 'Reset Password',
      ctaUrl: opts.resetUrl,
      footnoteHtml,
    }),
    text: [
      `Namaskar ${first},`,
      '',
      `We received a request to reset the password for your ${BRAND_NAME} account.`,
      `Reset your password using this single-use link (valid for ${mins} minutes):`,
      opts.resetUrl,
      '',
      `If you did not request this, you can safely ignore this email.`,
      `Support: ${SUPPORT_EMAIL}`,
    ].join('\n'),
  }
}

export function buildVerificationEmail(opts: {
  name?: string
  verifyUrl: string
  expiresInHours?: number
}): RenderedEmail {
  const first = firstNameOf(opts.name)
  const hours = opts.expiresInHours ?? 24
  const subject = `Verify your email address for ${BRAND_NAME}`
  const bodyHtml = `
    <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#2D3748;">
      Please confirm your email address so families and prospective matches know your account is verified.
    </p>
    <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#163B30;font-weight:600;">
      This verification link expires in ${hours} hours and can be used once.
    </p>`
  const footnoteHtml = `
    <p style="margin:0;">If you did not create a ${BRAND_NAME} account, you may ignore this email.</p>`

  return {
    subject,
    html: renderLayout({
      preheader: `Confirm your email address on Mithila Milan (valid for ${hours} hours).`,
      heading: 'Verify Your Email Address',
      greeting: `Namaskar ${first},`,
      bodyHtml,
      ctaLabel: 'Verify Email Address',
      ctaUrl: opts.verifyUrl,
      footnoteHtml,
    }),
    text: [
      `Namaskar ${first},`,
      '',
      `Please confirm your email address for ${BRAND_NAME} using this single-use link (valid for ${hours} hours):`,
      opts.verifyUrl,
      '',
      `If you did not create a ${BRAND_NAME} account, you may ignore this email.`,
      `Support: ${SUPPORT_EMAIL}`,
    ].join('\n'),
  }
}

export function buildPasswordChangedEmail(opts: {
  name?: string
  loginUrl: string
  changedAt?: Date
}): RenderedEmail {
  const first = firstNameOf(opts.name)
  const timestamp = (opts.changedAt ?? new Date()).toUTCString()
  const subject = `Your ${BRAND_NAME} password was changed`
  const bodyHtml = `
    <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#2D3748;">
      This is a security confirmation that the password for your ${BRAND_NAME} account was updated on <strong>${escapeHtml(timestamp)}</strong>.
    </p>
    <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#2D3748;">
      All previously active sessions on your account have been signed out for your protection.
    </p>`
  const footnoteHtml = `
    <p style="margin:0;color:#8C2D19;"><strong>Did not make this change?</strong> Please reset your password immediately and contact <a href="mailto:${escapeHtml(SUPPORT_EMAIL)}" style="color:#8C2D19;">${escapeHtml(SUPPORT_EMAIL)}</a>.</p>`

  return {
    subject,
    html: renderLayout({
      preheader: 'Security notification: your Mithila Milan password was updated.',
      heading: 'Password Successfully Changed',
      greeting: `Namaskar ${first},`,
      bodyHtml,
      ctaLabel: 'Sign In to Your Account',
      ctaUrl: opts.loginUrl,
      footnoteHtml,
    }),
    text: [
      `Namaskar ${first},`,
      '',
      `This is a security confirmation that your ${BRAND_NAME} password was updated on ${timestamp}.`,
      `All previously active sessions have been signed out for your protection.`,
      '',
      `Sign in: ${opts.loginUrl}`,
      '',
      `If you did not make this change, please contact ${SUPPORT_EMAIL} immediately.`,
    ].join('\n'),
  }
}
