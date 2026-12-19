import { ObjectId, MongoServerError } from 'mongodb'
import { col } from '@/lib/collections'
import { ApiError } from '@/lib/api'
import { hashPassword, verifyPassword, normalizeEmail } from '@/lib/auth'
import { normalizePhone } from '@/lib/validation'
import type { UserDocument } from '@/types/user'

export async function registerUser(input: {
  name: string
  email: string
  password: string
  phone?: string
}) {
  const users = await col<UserDocument>('users')
  const now = new Date()
  const user: UserDocument = {
    _id: new ObjectId(),
    email: normalizeEmail(input.email),
    name: input.name.trim(),
    phone: input.phone ? normalizePhone(input.phone) : '',
    passwordHash: await hashPassword(input.password),
    role: 'CUSTOMER', // roles are never client-selectable
    status: 'active',
    createdAt: now,
    updatedAt: now,
  }
  try {
    await users.insertOne(user)
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      throw new ApiError(409, 'An account with this email already exists')
    }
    throw error
  }
  return user
}

// A real hash so unknown-email logins cost the same time as wrong passwords.
let dummyHash: Promise<string> | undefined

export async function authenticate(email: string, password: string) {
  const users = await col<UserDocument>('users')
  const user = await users.findOne({ email: normalizeEmail(email) })
  if (!user) {
    dummyHash ??= hashPassword('not-a-real-password-1')
    await verifyPassword(password, await dummyHash)
    throw new ApiError(401, 'Incorrect email or password')
  }
  if (!(await verifyPassword(password, user.passwordHash))) {
    throw new ApiError(401, 'Incorrect email or password')
  }
  if (user.status !== 'active') {
    throw new ApiError(403, 'This account has been suspended. Contact support.')
  }
  await users.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } })
  return user
}
