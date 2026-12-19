import { randomBytes } from 'node:crypto'
import type { OrderStatus } from '@/types/order'

/** Allowed fulfilment transitions. PAID is only reachable through verified payment. */
export const allowedTransitions: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['AWAITING_PAYMENT', 'CANCELLED'],
  AWAITING_PAYMENT: ['CANCELLED'],
  PAID: ['PROCESSING', 'CANCELLED', 'REFUNDED'],
  PROCESSING: ['READY_FOR_DISPATCH', 'SHIPPED', 'CANCELLED', 'REFUNDED'],
  READY_FOR_DISPATCH: ['PROCESSING', 'SHIPPED', 'CANCELLED', 'REFUNDED'],
  SHIPPED: ['DELIVERED', 'REFUNDED'],
  DELIVERED: ['REFUNDED'],
  CANCELLED: [],
  REFUNDED: [],
}

export function canTransition(from: OrderStatus, to: OrderStatus) {
  return allowedTransitions[from]?.includes(to) ?? false
}

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function generateOrderNumber(now = new Date()) {
  const date = now.toISOString().slice(2, 10).replace(/-/g, '')
  const suffix = Array.from(randomBytes(6), (b) => alphabet[b % alphabet.length]).join('')
  return `JG-${date}-${suffix}`
}
