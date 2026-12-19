import { col } from '@/lib/collections'
import { transitionOrder } from '@/lib/orders'
import { confirmPayment } from '@/lib/payments'
import { isPaystackConfigured } from '@/lib/paystack'
import type { OrderDocument } from '@/types/order'

/**
 * Cancels unpaid orders whose reservation lapsed, returning their stock.
 * If a payment attempt exists it is re-verified first, because a customer may
 * have paid just before the deadline while the webhook was still in flight.
 */
export async function expireUnpaidOrders(limit = 50) {
  const orders = await col<OrderDocument>('orders')
  const due = await orders
    .find({
      status: { $in: ['PENDING', 'AWAITING_PAYMENT'] },
      paymentStatus: { $ne: 'PAID' },
      reservationExpiresAt: { $lt: new Date() },
    })
    .limit(limit)
    .toArray()
  let cancelled = 0
  let paid = 0
  for (const order of due) {
    if (order.paymentReference && isPaystackConfigured()) {
      try {
        const outcome = await confirmPayment(order.paymentReference)
        if (outcome.state === 'paid') {
          paid += 1
          continue
        }
      } catch (error) {
        console.error('Re-verify during expiry failed:', error)
        continue // leave it for the next run rather than cancel a maybe-paid order
      }
    }
    try {
      await transitionOrder(order._id, 'CANCELLED', 'system', 'Payment window expired')
      cancelled += 1
    } catch (error) {
      console.error('Expiry cancel failed:', error)
    }
  }
  return { checked: due.length, cancelled, paid }
}
