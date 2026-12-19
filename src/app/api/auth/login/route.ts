import { errorResponse, json, readJson, clientIp } from '@/lib/api'
import { assertSameOrigin, createCustomerSession, toPublicUser } from '@/lib/auth'
import { rateLimit } from '@/lib/rate-limit'
import { loginSchema } from '@/lib/validation'
import { authenticate } from '@/lib/users'
import { mergeGuestCartIntoUser } from '@/lib/cart'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    const input = await readJson(request, loginSchema)
    // Limit per IP and per target account to blunt credential stuffing.
    await rateLimit('login-ip', clientIp(request), 30, 900)
    await rateLimit('login-email', input.email, 8, 900)
    const user = await authenticate(input.email, input.password)
    await createCustomerSession(user._id)
    await mergeGuestCartIntoUser(user._id)
    return json({ user: toPublicUser(user) })
  } catch (error) {
    return errorResponse(error)
  }
}
