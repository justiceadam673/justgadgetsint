import { ApiError, clientIp, errorResponse, json } from '@/lib/api'
import { assertSameOrigin, hashToken, newToken } from '@/lib/auth'
import { adminResetEmail, adminResets } from '@/lib/admin-password'
import { isEmailConfigured, sendEmail } from '@/lib/email'
import { rateLimit } from '@/lib/rate-limit'
import { getSiteUrl } from '@/lib/site-url'

export const runtime = 'nodejs'

/** Emails a one-hour admin reset link to the owner's address (never to an address typed here). */
export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    await rateLimit('admin-forgot-ip', clientIp(request), 5, 3600)
    await rateLimit('admin-forgot', 'admin', 5, 3600)
    const to = adminResetEmail()
    if (!to || !isEmailConfigured()) {
      throw new ApiError(503, 'Admin reset emails are not set up. Add ADMIN_EMAIL and email settings in Vercel.')
    }
    const token = newToken()
    await (await adminResets()).insertOne({ _id: hashToken(token), expiresAt: new Date(Date.now() + 60 * 60 * 1000) })
    const base = getSiteUrl() || new URL(request.url).origin
    const link = `${base}/admin/reset-password?token=${token}`
    const result = await sendEmail({ to, ...adminResetMessage(link) })
    if (!result.sent) {
      if (process.env.NODE_ENV !== 'production') console.info(`[dev] Admin reset link: ${link}`)
      else throw new ApiError(502, 'The reset email could not be sent. Please try again in a few minutes.')
    }
    return json({ message: `A reset link has been sent to ${maskEmail(to)}. It works once, for 1 hour. Check your spam folder too.` })
  } catch (error) {
    return errorResponse(error)
  }
}

function maskEmail(address: string) {
  const [name, domain] = address.split('@')
  return `${name.slice(0, 2)}${'•'.repeat(Math.max(name.length - 2, 1))}@${domain}`
}

function adminResetMessage(link: string) {
  return {
    subject: 'Reset your JUSTGadget admin password',
    text: `Someone asked to reset the JUSTGadget admin password.\n\nUse this link to choose a new one (works once, for 1 hour):\n${link}\n\nIf this was not you, ignore this email. Your current password keeps working.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#171717;line-height:1.5">
<h1 style="font-size:22px">Reset your admin password</h1>
<p>Someone asked to reset the JUSTGadget admin password. The link works once and is valid for 1 hour.</p>
<p style="margin:24px 0"><a href="${link}" style="background:#df2433;color:#ffffff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold;display:inline-block">Choose a new admin password</a></p>
<p style="font-size:13px;color:#65645f">If the button does not work, copy this address into your browser:<br><a href="${link}" style="color:#65645f;word-break:break-all">${link}</a></p>
<p style="font-size:13px;color:#65645f">If this was not you, ignore this email. Your current password keeps working.</p>
</div>`,
  }
}
