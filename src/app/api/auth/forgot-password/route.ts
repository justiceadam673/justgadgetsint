import { z } from 'zod'
import { errorResponse, json, readJson, clientIp } from '@/lib/api'
import { assertSameOrigin, hashToken, newToken } from '@/lib/auth'
import { col } from '@/lib/collections'
import { rateLimit } from '@/lib/rate-limit'
import { emailSchema } from '@/lib/validation'
import { sendEmail } from '@/lib/notifications'
import { getSiteUrl } from '@/lib/site-url'
import type { UserDocument } from '@/types/user'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    await rateLimit('forgot-ip', clientIp(request), 10, 3600)
    const { email } = await readJson(request, z.object({ email: emailSchema }))
    await rateLimit('forgot-email', email, 3, 3600)
    const user = await (await col<UserDocument>('users')).findOne({ email })
    if (user && user.status === 'active') {
      const token = newToken()
      await (await col('password_resets')).insertOne({
        _id: hashToken(token) as never,
        userId: user._id,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      })
      const base = getSiteUrl() || new URL(request.url).origin
      const link = `${base}/reset-password?token=${token}`
      const result = await sendEmail({
        to: user.email,
        subject: 'Reset your JUSTGadget password',
        text: `Hi ${user.name},\n\nUse this link to choose a new password (valid for 1 hour):\n${link}\n\nIf you did not request this, you can ignore this email.`,
      })
      if (!result.sent && process.env.NODE_ENV !== 'production') {
        console.info(`[dev] Password reset link for ${user.email}: ${link}`)
      }
    }
    // Same response either way so emails cannot be enumerated.
    return json({ message: 'If that email has an account, a reset link is on its way.' })
  } catch (error) {
    return errorResponse(error)
  }
}
