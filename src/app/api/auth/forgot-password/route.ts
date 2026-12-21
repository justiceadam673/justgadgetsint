import { z } from 'zod'
import { ApiError, errorResponse, json, readJson, clientIp } from '@/lib/api'
import { assertSameOrigin, hashToken, newToken } from '@/lib/auth'
import { col } from '@/lib/collections'
import { rateLimit } from '@/lib/rate-limit'
import { emailSchema } from '@/lib/validation'
import { isEmailConfigured, passwordResetEmail, sendEmail } from '@/lib/email'
import { getSiteUrl } from '@/lib/site-url'
import type { UserDocument } from '@/types/user'
import type { ObjectId } from 'mongodb'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    await rateLimit('forgot-ip', clientIp(request), 10, 3600)
    const { email } = await readJson(request, z.object({ email: emailSchema }))
    await rateLimit('forgot-email', email, 3, 3600)
    if (!isEmailConfigured() && process.env.NODE_ENV === 'production') {
      console.error('Password reset is unavailable: no email provider is configured')
      throw new ApiError(503, 'We cannot send reset emails right now. Please contact support.')
    }
    const user = await (await col<UserDocument>('users')).findOne({ email })
    if (user && user.status === 'active') {
      const token = newToken()
      const resets = await col<{ _id: string; userId: ObjectId; expiresAt: Date }>('password_resets')
      await resets.insertOne({
        _id: hashToken(token),
        userId: user._id,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      })
      const base = getSiteUrl() || new URL(request.url).origin
      const link = `${base}/reset-password?token=${token}`
      const result = await sendEmail({ to: user.email, ...passwordResetEmail(user.name, link) })
      if (!result.sent && process.env.NODE_ENV !== 'production') {
        console.info(`[dev] Password reset link for ${user.email}: ${link}`)
      }
    }
    // Same response either way so emails cannot be enumerated.
    return json({ message: 'If that email has an account, a reset link is on its way. Check your spam folder too.' })
  } catch (error) {
    return errorResponse(error)
  }
}
