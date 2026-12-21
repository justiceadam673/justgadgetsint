import { z } from 'zod'
import { ApiError, errorResponse, json, readJson, clientIp } from '@/lib/api'
import { assertSameOrigin, destroyAllSessions, hashPassword, hashToken } from '@/lib/auth'
import { col } from '@/lib/collections'
import { rateLimit } from '@/lib/rate-limit'
import { passwordSchema } from '@/lib/validation'
import type { UserDocument } from '@/types/user'
import type { ObjectId } from 'mongodb'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    await rateLimit('reset-ip', clientIp(request), 20, 3600)
    const { token, password } = await readJson(
      request,
      z.object({ token: z.string().min(20).max(100), password: passwordSchema }),
    )
    const resets = await col<{ _id: string; userId: ObjectId; expiresAt: Date }>('password_resets')
    // findOneAndDelete makes the token single-use even under concurrent requests.
    const reset = await resets.findOneAndDelete({
      _id: hashToken(token),
      expiresAt: { $gt: new Date() },
    })
    if (!reset) throw new ApiError(400, 'This reset link is invalid or has expired')
    await (await col<UserDocument>('users')).updateOne(
      { _id: reset.userId },
      { $set: { passwordHash: await hashPassword(password), updatedAt: new Date() } },
    )
    await resets.deleteMany({ userId: reset.userId }) // older links must stop working too
    await destroyAllSessions(reset.userId)
    return json({ message: 'Password updated. You can now sign in.' })
  } catch (error) {
    return errorResponse(error)
  }
}
