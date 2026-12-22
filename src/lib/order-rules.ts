import { randomBytes } from 'node:crypto'
import type { OrderStatus } from '@/types/order'

/**
 * Allowed fulfilment transitions. PAID is only reachable through verified payment,
 * and DELIVERED only through the buyer confirming receipt.
 */
export const allowedTransitions: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['AWAITING_PAYMENT', 'CANCELLED'],
  AWAITING_PAYMENT: ['CANCELLED'],
  PAID: ['SHIPPED', 'CANCELLED', 'REFUNDED'],
  PROCESSING: ['SHIPPED', 'CANCELLED', 'REFUNDED'],
  READY_FOR_DISPATCH: ['SHIPPED', 'CANCELLED', 'REFUNDED'],
  SHIPPED: ['DELIVERED', 'REFUNDED'],
  DELIVERED: ['REFUNDED'],
  CANCELLED: [],
  REFUNDED: [],
}

export function canTransition(from: OrderStatus, to: OrderStatus) {
  return allowedTransitions[from]?.includes(to) ?? false
}

/** The changes the store itself may make. Receipt is the buyer's to confirm. */
export function storeTransitions(from: OrderStatus) {
  return allowedTransitions[from].filter((s) => s === 'SHIPPED' || s === 'CANCELLED' || s === 'REFUNDED')
}

/** Paid orders that have not left the store yet, including ones from before the statuses were simplified. */
export const awaitingShipment: OrderStatus[] = ['PAID', 'PROCESSING', 'READY_FOR_DISPATCH']

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function generateOrderNumber(now = new Date()) {
  const date = now.toISOString().slice(2, 10).replace(/-/g, '')
  const suffix = Array.from(randomBytes(6), (b) => alphabet[b % alphabet.length]).join('')
  return `JG-${date}-${suffix}`
}
