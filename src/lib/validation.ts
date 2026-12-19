import { z } from 'zod'

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address')
  .max(254)

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password is too long')
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), {
    message: 'Password must contain a letter and a number',
  })

/** Accepts local (0803…) or international (+234803…) Nigerian-style numbers. */
export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[\d\s-]{7,20}$/, 'Enter a valid phone number')

export function normalizePhone(value: string) {
  const digits = value.replace(/\D/g, '')
  if (digits.startsWith('234')) return digits
  if (digits.startsWith('0')) return `234${digits.slice(1)}`
  return digits
}

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(100),
  email: emailSchema,
  password: passwordSchema,
  phone: phoneSchema.optional().or(z.literal('')),
})

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
})

export const profileSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: phoneSchema.or(z.literal('')),
})

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: passwordSchema,
})

export const addressSchema = z.object({
  label: z.string().trim().max(40).default('Home'),
  recipientName: z.string().trim().min(2).max(100),
  phone: phoneSchema,
  line1: z.string().trim().min(5, 'Enter the delivery address').max(300),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  instructions: z.string().trim().max(500).default(''),
  isDefault: z.boolean().default(false),
})

export const objectIdString = z
  .string()
  .regex(/^[a-f\d]{24}$/i, 'Invalid id')

export const cartItemSchema = z.object({
  productId: objectIdString,
  quantity: z.number().int().min(1).max(20),
})

export const checkoutSchema = z.object({
  customer: z.object({
    name: z.string().trim().min(2).max(100),
    email: emailSchema,
    phone: phoneSchema,
  }),
  delivery: z.object({
    address: z.string().trim().min(5).max(300),
    city: z.string().trim().min(2).max(100),
    state: z.string().trim().min(2).max(100),
    instructions: z.string().trim().max(500).default(''),
  }),
  /** Client-generated key so a double click / retry returns the same order. */
  idempotencyKey: z.string().trim().min(16).max(100),
})

export const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(100).default(''),
  body: z.string().trim().min(5, 'Write a few words').max(2000),
})

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(300).default(''),
  sortOrder: z.number().int().min(0).max(1000).default(100),
  active: z.boolean().default(true),
})
