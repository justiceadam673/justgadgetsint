import nodemailer from 'nodemailer'

export type SendResult = { sent: true } | { sent: false; skipped?: boolean; error?: string }

export interface EmailInput {
  to: string
  subject: string
  text: string
  html?: string
}

const TIMEOUT_MS = 10_000

/**
 * SMTP is used when SMTP_USER and SMTP_PASSWORD are set (Gmail unless SMTP_HOST says
 * otherwise); if not, Resend is used when RESEND_API_KEY and EMAIL_FROM are set.
 */
function emailProvider(): 'smtp' | 'resend' | null {
  if (process.env.SMTP_USER && process.env.SMTP_PASSWORD) return 'smtp'
  if (process.env.RESEND_API_KEY && process.env.EMAIL_FROM) return 'resend'
  return null
}

export function isEmailConfigured() {
  return emailProvider() !== null
}

async function sendWithSmtp(input: EmailInput) {
  const user = process.env.SMTP_USER!.trim()
  const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com'
  const port = Number(process.env.SMTP_PORT) || 465
  // Google displays app passwords in groups of four, but the spaces are not part of them.
  const pass = host === 'smtp.gmail.com' ? process.env.SMTP_PASSWORD!.replace(/\s/g, '') : process.env.SMTP_PASSWORD!
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  })
  await transport.sendMail({ from: { name: 'JUSTGadget', address: user }, ...input })
}

async function sendWithResend(input: EmailInput) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, ...input, to: [input.to] }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { message?: string } | null
    throw new Error(`Resend returned ${response.status}${body?.message ? `: ${body.message}` : ''}`)
  }
}

/** Sends one email. Never throws; failures are logged and returned as sent:false. */
export async function sendEmail(input: EmailInput): Promise<SendResult> {
  const provider = emailProvider()
  if (!provider) return { sent: false, skipped: true, error: 'Email provider not configured' }
  try {
    await (provider === 'smtp' ? sendWithSmtp(input) : sendWithResend(input))
    return { sent: true }
  } catch (error) {
    const message = (error instanceof Error ? error.message : 'Email failed')
      // Providers echo addresses back; keep them out of logs and stored records.
      .replace(/[^\s<>()"']+@[^\s<>()"']+/g, '[address]')
      .slice(0, 300)
    console.error(`Email "${input.subject}" failed via ${provider}: ${message}`)
    return { sent: false, error: message }
  }
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)
}

export function passwordResetEmail(name: string, link: string) {
  return {
    subject: 'Reset your JUSTGadget password',
    text: `Hi ${name},\n\nUse this link to choose a new password (valid for 1 hour):\n${link}\n\nIf you did not request this, you can ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#171717;line-height:1.5">
<h1 style="font-size:22px">Reset your password</h1>
<p>Hi ${escapeHtml(name)},</p>
<p>Use the button below to choose a new JUSTGadget password. The link works once and is valid for 1 hour.</p>
<p style="margin:24px 0"><a href="${escapeHtml(link)}" style="background:#df2433;color:#ffffff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold;display:inline-block">Choose a new password</a></p>
<p style="font-size:13px;color:#65645f">If the button does not work, copy this address into your browser:<br><a href="${escapeHtml(link)}" style="color:#65645f;word-break:break-all">${escapeHtml(link)}</a></p>
<p style="font-size:13px;color:#65645f">If you did not request this, you can ignore this email.</p>
</div>`,
  }
}
