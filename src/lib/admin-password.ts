import { col } from '@/lib/collections'
import { hashPassword, verifyPassword } from '@/lib/password'

/**
 * The admin password starts as ADMIN_PASSWORD in Vercel. Once the owner resets it from
 * the "Forgot password?" page, the new password is stored (hashed) in the database and
 * replaces ADMIN_PASSWORD, so no Vercel change or redeploy is needed.
 */
interface AdminCredentialDocument {
  _id: 'admin'
  passwordHash: string
  updatedAt: Date
}

interface AdminResetDocument {
  _id: string
  expiresAt: Date
}

const credentials = () => col<AdminCredentialDocument>('admin_credentials')
// Kept apart from customer reset links so one can never be used as the other.
export const adminResets = () => col<AdminResetDocument>('admin_password_resets')

/** Where admin reset links go: ADMIN_EMAIL if set, otherwise the store's own sending address. */
export function adminResetEmail() {
  const address = (process.env.ADMIN_EMAIL || process.env.SMTP_USER || '').trim()
  return address.includes('@') ? address : ''
}

export async function storedAdminPasswordHash() {
  const doc = await (await credentials()).findOne({ _id: 'admin' })
  return doc?.passwordHash || null
}

export async function setAdminPassword(password: string) {
  await (await credentials()).updateOne(
    { _id: 'admin' },
    { $set: { passwordHash: await hashPassword(password), updatedAt: new Date() } },
    { upsert: true },
  )
}

/**
 * Checks a password against the stored one when the owner has reset it, otherwise against
 * ADMIN_PASSWORD. If the database cannot be reached, ADMIN_PASSWORD still works so the
 * owner is never locked out by a database outage.
 */
export async function checkAdminPassword(
  password: string,
  matchesEnvPassword: (password: string) => boolean,
) {
  let stored: string | null = null
  try {
    stored = await storedAdminPasswordHash()
  } catch (error) {
    console.error('Admin password lookup failed; using ADMIN_PASSWORD', error instanceof Error ? error.message : error)
  }
  return stored ? verifyPassword(password, stored) : matchesEnvPassword(password)
}
