import { clientIp, errorResponse } from '@/lib/api'
import { isAdminRequestContext } from '@/lib/auth'
import { rateLimit } from '@/lib/rate-limit'
import { checkAdminPassword } from '@/lib/admin-password'
import {
  adminSessionCookie,
  clearAdminSessionCookie,
  createAdminSession,
  hasValidAdminSession,
  isAdminSessionConfigured,
  matchesEnvAdminPassword,
} from '@/lib/admin-auth'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  // Staff accounts with the ADMIN role count too, exactly as they do on every other admin route.
  if (!hasValidAdminSession(request) && !(await isAdminRequestContext())) {
    return Response.json({ authenticated: false }, { status: 401 })
  }
  return Response.json({ authenticated: true })
}

export async function POST(request: Request) {
  try {
    await rateLimit('admin-login', clientIp(request), 10, 900)
  } catch (error) {
    return errorResponse(error)
  }
  if (!isAdminSessionConfigured()) {
    return Response.json(
      { error: 'Set ADMIN_PASSWORD and a 32-character AUTH_SECRET first' },
      { status: 503 },
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Request body must be valid JSON' }, { status: 400 })
  }

  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    !('password' in body) ||
    typeof body.password !== 'string' ||
    body.password.length === 0 ||
    body.password.length > 200
  ) {
    return Response.json({ error: 'A valid admin password is required' }, { status: 400 })
  }

  const session = (await checkAdminPassword(body.password, matchesEnvAdminPassword))
    ? createAdminSession()
    : null
  if (!session) {
    return Response.json({ error: 'Invalid admin password' }, { status: 401 })
  }

  return Response.json(
    { authenticated: true },
    {
      headers: {
        'Set-Cookie': adminSessionCookie(session.token, session.maxAge),
        'Cache-Control': 'no-store',
      },
    },
  )
}

export async function DELETE() {
  return Response.json(
    { authenticated: false },
    {
      headers: {
        'Set-Cookie': clearAdminSessionCookie(),
        'Cache-Control': 'no-store',
      },
    },
  )
}
