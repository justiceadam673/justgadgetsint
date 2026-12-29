import {
  createHash,
  createHmac,
  timingSafeEqual,
} from 'node:crypto'

const sessionCookieName = 'justgadget_admin_session'
const sessionDurationSeconds = 12 * 60 * 60

function matchesSecret(expected: string, provided: string) {
  const expectedDigest = createHash('sha256').update(expected).digest()
  const providedDigest = createHash('sha256').update(provided).digest()
  return timingSafeEqual(expectedDigest, providedDigest)
}

function getCookieValue(request: Request, name: string) {
  const cookieHeader = request.headers.get('cookie') || ''
  for (const part of cookieHeader.split(';')) {
    const [key, ...value] = part.trim().split('=')
    if (key === name) return value.join('=')
  }
  return ''
}

export function isAdminSessionConfigured() {
  return Boolean(
    process.env.ADMIN_PASSWORD &&
      process.env.AUTH_SECRET &&
      process.env.AUTH_SECRET.length >= 32,
  )
}

export function matchesEnvAdminPassword(password: string) {
  const expectedPassword = process.env.ADMIN_PASSWORD
  return Boolean(expectedPassword && matchesSecret(expectedPassword, password))
}

/** Signs a new admin session. Check the password first (see checkAdminPassword). */
export function createAdminSession() {
  const secret = process.env.AUTH_SECRET
  if (!secret || secret.length < 32) return null

  const expiresAt = Math.floor(Date.now() / 1000) + sessionDurationSeconds
  const payload = Buffer.from(JSON.stringify({ expiresAt })).toString('base64url')
  const signature = createHmac('sha256', secret)
    .update(payload)
    .digest('base64url')

  return {
    token: `${payload}.${signature}`,
    maxAge: sessionDurationSeconds,
  }
}

export const adminSessionCookieName = sessionCookieName

export function hasValidAdminSession(request: Request) {
  return verifyAdminToken(getCookieValue(request, sessionCookieName))
}

export function verifyAdminToken(token: string) {
  const [payload, signature, ...rest] = token.split('.')
  const secret = process.env.AUTH_SECRET
  if (!payload || !signature || rest.length > 0 || !secret || secret.length < 32) {
    return false
  }

  const expectedSignature = createHmac('sha256', secret)
    .update(payload)
    .digest('base64url')
  if (!matchesSecret(expectedSignature, signature)) return false

  try {
    const session: unknown = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    )
    if (
      !session ||
      typeof session !== 'object' ||
      !('expiresAt' in session) ||
      typeof session.expiresAt !== 'number'
    ) {
      return false
    }
    return session.expiresAt > Math.floor(Date.now() / 1000)
  } catch {
    return false
  }
}

export function adminSessionCookie(token: string, maxAge: number) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  return `${sessionCookieName}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`
}

export function clearAdminSessionCookie() {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  return `${sessionCookieName}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure}`
}

export function authorizeAdmin(request: Request): Response | null {
  if (hasValidAdminSession(request)) return null

  const expectedKey = process.env.ADMIN_API_KEY
  const authorization = request.headers.get('authorization')
  const providedKey = authorization?.startsWith('Bearer ')
    ? authorization.slice('Bearer '.length)
    : ''

  if (expectedKey && providedKey && matchesSecret(expectedKey, providedKey)) {
    return null
  }

  if (!expectedKey && !isAdminSessionConfigured()) {
    return Response.json(
      { error: 'Admin authentication is not configured' },
      { status: 503 },
    )
  }

  return Response.json({ error: 'Unauthorized' }, { status: 401 })
}
