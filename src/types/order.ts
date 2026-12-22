import type { ObjectId } from 'mongodb'

/**
 * SHIPPED is set by the store, DELIVERED only by the buyer confirming receipt (shown as "received").
 * PROCESSING and READY_FOR_DISPATCH are no longer set; older orders may still hold them.
 */
export const orderStatuses = [
  'PENDING',
  'AWAITING_PAYMENT',
  'PAID',
  'PROCESSING',
  'READY_FOR_DISPATCH',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
  'REFUNDED',
] as const
export type OrderStatus = (typeof orderStatuses)[number]

export const paymentStatuses = [
  'UNPAID',
  'PENDING',
  'PAID',
  'FAILED',
  'ABANDONED',
  'REFUNDED',
] as const
export type PaymentStatus = (typeof paymentStatuses)[number]

export type OrderChannel = 'WEBSITE' | 'WHATSAPP'

export interface OrderItem {
  productId: ObjectId
  slug: string
  name: string
  sku: string
  image: string
  unitPrice: number // NGN at time of purchase
  quantity: number
  lineTotal: number
  tracked: boolean // whether stock was reserved for this line
}

export interface DeliveryInfo {
  recipientName: string
  phone: string
  address: string
  city: string
  state: string
  instructions: string
}

export interface OrderDocument {
  _id: ObjectId
  orderNumber: string
  userId?: ObjectId
  channel: OrderChannel
  customer: { name: string; email: string; phone: string }
  items: OrderItem[]
  subtotal: number
  deliveryFee: number
  discount: number
  total: number
  currency: 'NGN'
  paymentMethod: 'PAYSTACK'
  paymentStatus: PaymentStatus
  paymentReference?: string
  status: OrderStatus
  delivery: DeliveryInfo
  idempotencyKey?: string
  stockState: 'NONE' | 'RESERVED' | 'COMMITTED' | 'RELEASED'
  soldCounted?: boolean
  reservationExpiresAt?: Date
  internalNotes: { at: Date; by: string; note: string }[]
  statusHistory: { status: OrderStatus; at: Date; by: string; note?: string }[]
  whatsappNumber?: string
  accessToken: string // hashed; lets guests view their order after payment
  receiptToken?: string // set on shipping for buyers without an account; lets them confirm receipt by link
  paidAt?: Date
  cancelledAt?: Date
  refundedAt?: Date
  createdAt: Date
  updatedAt: Date
}

export interface PaymentDocument {
  _id: ObjectId
  orderId: ObjectId
  reference: string
  provider: 'PAYSTACK'
  amount: number // NGN
  currency: 'NGN'
  status: PaymentStatus
  authorizationUrl?: string
  accessCode?: string
  gatewayResponse?: string
  channel?: string
  paidAt?: Date
  createdAt: Date
  updatedAt: Date
}
