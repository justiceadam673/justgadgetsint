import { z } from 'zod'
import { ApiError, clientIp, errorResponse, json, readJson } from '@/lib/api'
import { assertSameOrigin, hashToken } from '@/lib/auth'
import { adminResets, setAdminPassword } from '@/lib/admin-password'
import { rateLimit } from '@/lib/rate-limit'
import { passwordSchema } from '@/lib/validation'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    await rateLimit('admin-reset-ip', clientIp(request), 20, 3600)
    const { token, password } = await readJson(
      request,
      z.object({ token: z.string().min(20).max(100), password: passwordSchema }),
    )
    const resets = await adminResets()
    // findOneAndDelete makes the link single-use even under concurrent requests.
    const reset = await resets.findOneAndDelete({ _id: hashToken(token), expiresAt: { $gt: new Date() } })
    if (!reset) throw new ApiError(400, 'This reset link is invalid or has expired. Ask for a new one.')
    await setAdminPassword(password)
    await resets.deleteMany({}) // any other links that are still out stop working too
    return json({ message: 'Admin password changed. You can sign in with it now.' })
  } catch (error) {
    return errorResponse(error)
  }
}
