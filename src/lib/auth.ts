import { randomBytes, createHash } from 'node:crypto'
import { hashPassword, verifyPassword } from '@/lib/password'
import { cookies } from 'next/headers'
import { ObjectId } from 'mongodb'
import { getDb } from '@/lib/db'
import { ApiError } from '@/lib/api'
import {
  adminSessionCookieName,
  authorizeAdmin,
  verifyAdminToken,
} from '@/lib/admin-auth'
import type { PublicUser, UserDocument } from '@/types/user'


export { hashPassword, verifyPassword }
export const customerCookieName = 'justgadget_session'
const SESSION_DAYS = 30

export function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

export function newToken() {
  return randomBytes(32).toString('base64url')
}

interface SessionDoc {
  _id: string // sha256 of the cookie token
  userId: ObjectId
  createdAt: Date
  expiresAt: Date
}

export function toPublicUser(user: UserDocument): PublicUser {
  return {
    id: user._id.toHexString(),
    email: user.email,
    name: user.name,
    phone: user.phone,
    role: user.role,
    status: user.status,
  }
}

export async function createCustomerSession(userId: ObjectId) {
  const token = newToken()
  const now = new Date()
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 86_400_000)
  await (await getDb())
    .collection<SessionDoc>('sessions')
    .insertOne({ _id: hashToken(token), userId, createdAt: now, expiresAt })
  const jar = await cookies()
  jar.set(customerCookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_DAYS * 86_400,
  })
}

export async function destroyCustomerSession() {
  const jar = await cookies()
  const token = jar.get(customerCookieName)?.value
  if (token) {
    await (await getDb())
      .collection<SessionDoc>('sessions')
      .deleteOne({ _id: hashToken(token) })
  }
  jar.delete(customerCookieName)
}

export async function destroyAllSessions(userId: ObjectId) {
  await (await getDb())
    .collection<SessionDoc>('sessions')
    .deleteMany({ userId })
}

/** Resolves the signed-in customer/admin user from the session cookie. */
export async function getSessionUser(): Promise<UserDocument | null> {
  const jar = await cookies()
  const token = jar.get(customerCookieName)?.value
  if (!token || token.length > 200) return null
  const db = await getDb()
  const session = await db
    .collection<SessionDoc>('sessions')
    .findOne({ _id: hashToken(token), expiresAt: { $gt: new Date() } })
  if (!session) return null
  const user = await db
    .collection<UserDocument>('users')
    .findOne({ _id: session.userId })
  if (!user || user.status !== 'active') return null
  return user
}

export async function requireUser() {
  const user = await getSessionUser()
  if (!user) throw new ApiError(401, 'Please sign in to continue')
  return user
}

/** Server-component check: is the legacy admin password session valid? */
export async function hasAdminCookieSession() {
  const jar = await cookies()
  return verifyAdminToken(jar.get(adminSessionCookieName)?.value || '')
}

/** Server-component check covering both admin mechanisms. */
export async function isAdminRequestContext() {
  if (await hasAdminCookieSession()) return true
  const user = await getSessionUser()
  return user?.role === 'ADMIN'
}

/**
 * Route-handler admin gate. Accepts (1) the existing admin password session,
 * (2) the existing bearer ADMIN_API_KEY, (3) a signed-in user with role ADMIN.
 * Returns the acting user (if any) so actions can be attributed.
 */
export async function requireAdmin(request: Request) {
  const legacy = authorizeAdmin(request)
  if (!legacy) {
    assertSameOrigin(request, true)
    return { user: null as UserDocument | null, via: 'admin-session' as const }
  }
  const user = await getSessionUser()
  if (user?.role === 'ADMIN') {
    assertSameOrigin(request)
    return { user, via: 'user' as const }
  }
  if (legacy.status === 503) throw new ApiError(503, 'Admin authentication is not configured')
  throw new ApiError(user ? 403 : 401, user ? 'Administrator access required' : 'Unauthorized')
}

/**
 * CSRF defence for cookie-authenticated state changes: SameSite=Lax cookies
 * plus an Origin/Host match on every non-safe method.
 */
export function assertSameOrigin(request: Request, allowBearer = false) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return
  if (allowBearer && request.headers.get('authorization')?.startsWith('Bearer ')) return
  const origin = request.headers.get('origin')
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host')
  if (!origin) {
    // Non-browser clients send no Origin; browsers always do for cross-site POSTs.
    if (request.headers.get('sec-fetch-site') === 'cross-site') {
      throw new ApiError(403, 'Cross-site request blocked')
    }
    return
  }
  try {
    if (new URL(origin).host !== host) throw new Error('mismatch')
  } catch {
    throw new ApiError(403, 'Cross-site request blocked')
  }
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase()
}

/** Drop-in replacement for authorizeAdmin() that also accepts ADMIN-role users. */
export async function adminGate(request: Request): Promise<Response | null> {
  try {
    await requireAdmin(request)
    return null
  } catch (error) {
    if (error instanceof ApiError) {
      return Response.json({ error: error.message }, { status: error.status })
    }
    throw error
  }
}

/** For server-component pages: redirects to sign-in when there is no active session. */
export async function requirePageUser(next: string) {
  const user = await getSessionUser()
  if (!user) {
    const { redirect } = await import('next/navigation')
    redirect(`/login?next=${encodeURIComponent(next)}`)
  }
  return user as UserDocument
}
