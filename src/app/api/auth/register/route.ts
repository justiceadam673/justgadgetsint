import { errorResponse, json, readJson, clientIp } from '@/lib/api'
import { assertSameOrigin, createCustomerSession, toPublicUser } from '@/lib/auth'
import { rateLimit } from '@/lib/rate-limit'
import { registerSchema } from '@/lib/validation'
import { registerUser } from '@/lib/users'
import { mergeGuestCartIntoUser } from '@/lib/cart'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    await rateLimit('register', clientIp(request), 10, 3600)
    const input = await readJson(request, registerSchema)
    const user = await registerUser(input)
    await createCustomerSession(user._id)
    await mergeGuestCartIntoUser(user._id)
    return json({ user: toPublicUser(user) }, 201)
  } catch (error) {
    return errorResponse(error)
  }
}
