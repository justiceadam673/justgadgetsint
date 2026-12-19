import type { ObjectId } from 'mongodb'

export type UserRole = 'CUSTOMER' | 'ADMIN'
export type UserStatus = 'active' | 'suspended'

export interface UserDocument {
  _id: ObjectId
  email: string
  name: string
  phone: string
  passwordHash: string
  role: UserRole
  status: UserStatus
  createdAt: Date
  updatedAt: Date
  lastLoginAt?: Date
}

export interface PublicUser {
  id: string
  email: string
  name: string
  phone: string
  role: UserRole
  status: UserStatus
}

export interface AddressDocument {
  _id: ObjectId
  userId: ObjectId
  label: string
  recipientName: string
  phone: string
  line1: string
  city: string
  state: string
  instructions: string
  isDefault: boolean
  createdAt: Date
  updatedAt: Date
}
