import { ApiError, errorResponse, json, readJson, clientIp } from '@/lib/api'
import { assertSameOrigin, destroyAllSessions, createCustomerSession, hashPassword, requireUser, verifyPassword } from '@/lib/auth'
import { col } from '@/lib/collections'
import { rateLimit } from '@/lib/rate-limit'
import { changePasswordSchema } from '@/lib/validation'
import type { UserDocument } from '@/types/user'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    const user = await requireUser()
    await rateLimit('chg-pass', `${user._id}:${clientIp(request)}`, 10, 900)
    const input = await readJson(request, changePasswordSchema)
    if (!(await verifyPassword(input.currentPassword, user.passwordHash))) {
      throw new ApiError(400, 'Current password is incorrect')
    }
    await (await col<UserDocument>('users')).updateOne(
      { _id: user._id },
      { $set: { passwordHash: await hashPassword(input.newPassword), updatedAt: new Date() } },
    )
    await destroyAllSessions(user._id) // sign out every other device
    await createCustomerSession(user._id)
    return json({ message: 'Password updated' })
  } catch (error) {
    return errorResponse(error)
  }
}
