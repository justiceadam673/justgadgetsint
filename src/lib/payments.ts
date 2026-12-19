import { randomBytes } from 'node:crypto'
import { ObjectId } from 'mongodb'
import { col } from '@/lib/collections'
import { ApiError } from '@/lib/api'
import { toKobo } from '@/lib/pricing'
import {
  initializeTransaction,
  verifyTransaction,
  type PaystackTransaction,
} from '@/lib/paystack'
import { commitReservedStock, reserveStock } from '@/lib/inventory'
import { notifyInBackground } from '@/lib/notifications'
import { revalidateCatalog } from '@/lib/cache'
import { getSiteUrl } from '@/lib/site-url'
import type { OrderDocument, PaymentDocument } from '@/types/order'

const REUSE_WINDOW_MS = 25 * 60_000

export function paymentCallbackUrl(origin: string) {
  return `${getSiteUrl() || origin}/payment/success`
}

function newReference(orderNumber: string) {
  return `${orderNumber}-${randomBytes(4).toString('hex')}`
}

/**
 * Starts (or safely resumes) a Paystack checkout for an order. The amount comes
 * from the stored order total, never from the request, and an unexpired pending
 * checkout is reused so double-clicks cannot create parallel payments.
 */
export async function initializePayment(order: OrderDocument, origin: string) {
  if (order.paymentStatus === 'PAID') throw new ApiError(409, 'This order has already been paid')
  if (!['PENDING', 'AWAITING_PAYMENT'].includes(order.status)) {
    throw new ApiError(409, `This order is ${order.status.toLowerCase()} and cannot be paid`)
  }
  if (order.total <= 0) throw new ApiError(400, 'Order total is invalid')

  const payments = await col<PaymentDocument>('payments')
  const orders = await col<OrderDocument>('orders')

  const pending = await payments.findOne({
    orderId: order._id,
    status: 'PENDING',
    amount: order.total,
    createdAt: { $gt: new Date(Date.now() - REUSE_WINDOW_MS) },
    authorizationUrl: { $exists: true },
  })
  if (pending?.authorizationUrl) {
    return { authorizationUrl: pending.authorizationUrl, reference: pending.reference }
  }

  // Order stock may have been released by expiry; re-reserve before taking money.
  if (order.stockState === 'RELEASED') {
    await reserveStock(order._id, order.items.map((i) => ({ ...i, name: i.name })))
    await orders.updateOne({ _id: order._id }, { $set: { stockState: 'RESERVED', reservationExpiresAt: new Date(Date.now() + 30 * 60_000) } })
  }

  const reference = newReference(order.orderNumber)
  const now = new Date()
  await payments.insertOne({
    _id: new ObjectId(),
    orderId: order._id,
    reference,
    provider: 'PAYSTACK',
    amount: order.total,
    currency: 'NGN',
    status: 'PENDING',
    createdAt: now,
    updatedAt: now,
  })

  try {
    const init = await initializeTransaction({
      email: order.customer.email,
      amountKobo: toKobo(order.total),
      reference,
      callbackUrl: paymentCallbackUrl(origin),
      metadata: { orderId: order._id.toHexString(), orderNumber: order.orderNumber },
    })
    await payments.updateOne(
      { reference },
      { $set: { authorizationUrl: init.authorization_url, accessCode: init.access_code, updatedAt: new Date() } },
    )
    await orders.updateOne(
      { _id: order._id, paymentStatus: { $ne: 'PAID' } },
      {
        $set: {
          status: 'AWAITING_PAYMENT',
          paymentStatus: 'PENDING',
          paymentReference: reference,
          updatedAt: new Date(),
        },
        $push: { statusHistory: { status: 'AWAITING_PAYMENT', at: new Date(), by: 'system' } },
      },
    )
    return { authorizationUrl: init.authorization_url, reference }
  } catch (error) {
    await payments.updateOne({ reference }, { $set: { status: 'FAILED', gatewayResponse: 'initialization failed', updatedAt: new Date() } })
    console.error('Paystack initialization failed:', error)
    throw new ApiError(502, 'Could not start payment. Please try again.')
  }
}

export type ConfirmOutcome =
  | { state: 'paid'; orderNumber: string; orderId: string; alreadyProcessed: boolean }
  | { state: 'failed' | 'abandoned' | 'pending'; orderNumber?: string; orderId?: string }
  | { state: 'mismatch'; orderNumber?: string }
  | { state: 'unknown' }

/** Pure decision used by tests: does this Paystack transaction pay this order in full? */
export function transactionMatchesOrder(
  tx: Pick<PaystackTransaction, 'status' | 'amount' | 'currency' | 'reference'>,
  payment: Pick<PaymentDocument, 'reference' | 'amount'>,
) {
  return (
    tx.status === 'success' &&
    tx.reference === payment.reference &&
    tx.currency === 'NGN' &&
    tx.amount === toKobo(payment.amount)
  )
}

/**
 * Confirms a payment by asking Paystack directly (never trusting a redirect or
 * webhook body). Safe to call any number of times, concurrently, from the
 * callback page, the webhook and the admin re-verify button.
 */
export async function confirmPayment(reference: string): Promise<ConfirmOutcome> {
  const payments = await col<PaymentDocument>('payments')
  const orders = await col<OrderDocument>('orders')
  const payment = await payments.findOne({ reference })
  if (!payment) return { state: 'unknown' }
  const order = await orders.findOne({ _id: payment.orderId })
  if (!order) return { state: 'unknown' }
  const ref = { orderNumber: order.orderNumber, orderId: order._id.toHexString() }

  if (payment.status === 'PAID') return { state: 'paid', ...ref, alreadyProcessed: true }

  const tx = await verifyTransaction(reference)

  if (tx.status !== 'success') {
    const next = tx.status === 'abandoned' ? 'ABANDONED' : tx.status === 'failed' ? 'FAILED' : 'PENDING'
    await payments.updateOne(
      { reference, status: { $ne: 'PAID' } },
      { $set: { status: next, gatewayResponse: tx.gateway_response, updatedAt: new Date() } },
    )
    if (next !== 'PENDING') {
      await orders.updateOne(
        { _id: order._id, paymentReference: reference, paymentStatus: { $ne: 'PAID' } },
        { $set: { paymentStatus: next, updatedAt: new Date() } },
      )
    }
    return { state: next === 'FAILED' ? 'failed' : next === 'ABANDONED' ? 'abandoned' : 'pending', ...ref }
  }

  if (!transactionMatchesOrder(tx, payment)) {
    await recordEvent(`mismatch:${reference}`, 'amount_mismatch', { tx: { amount: tx.amount, currency: tx.currency, status: tx.status } })
    await orders.updateOne(
      { _id: order._id },
      { $push: { internalNotes: { at: new Date(), by: 'system', note: `Paystack reported ${tx.amount / 100} ${tx.currency} for ${reference}; expected ${payment.amount} NGN. Order NOT fulfilled. Review in Paystack.` } } },
    )
    return { state: 'mismatch', orderNumber: order.orderNumber }
  }

  // First caller to flip the payment to PAID wins; everyone else sees it processed.
  const claimed = await payments.findOneAndUpdate(
    { reference, status: { $ne: 'PAID' } },
    {
      $set: {
        status: 'PAID',
        gatewayResponse: tx.gateway_response,
        channel: tx.channel,
        paidAt: tx.paid_at ? new Date(tx.paid_at) : new Date(),
        updatedAt: new Date(),
      },
    },
    { returnDocument: 'after' },
  )
  if (!claimed) return { state: 'paid', ...ref, alreadyProcessed: true }

  const now = new Date()
  // Another reference already paid this order => this is a duplicate charge to refund.
  if (order.paymentStatus === 'PAID' && order.paymentReference !== reference) {
    await orders.updateOne(
      { _id: order._id },
      { $push: { internalNotes: { at: now, by: 'system', note: `DUPLICATE PAYMENT: ${reference} (₦${payment.amount}) paid after ${order.paymentReference}. Refund in Paystack.` } } },
    )
    return { state: 'paid', ...ref, alreadyProcessed: true }
  }

  // Order was cancelled/expired before the money arrived: try to take the stock back.
  let restoredFromCancel = false
  if (order.status === 'CANCELLED') {
    try {
      await reserveStock(order._id, order.items.map((i) => ({ ...i, name: i.name })))
      restoredFromCancel = true
    } catch {
      await orders.updateOne(
        { _id: order._id },
        {
          $set: { paymentStatus: 'PAID', paymentReference: reference, paidAt: now, updatedAt: now },
          $push: { internalNotes: { at: now, by: 'system', note: `Payment ${reference} received AFTER cancellation and stock is gone. REFUND REQUIRED.` } },
        },
      )
      return { state: 'paid', ...ref, alreadyProcessed: false }
    }
  }

  const paidOrder = await orders.findOneAndUpdate(
    { _id: order._id, paymentStatus: { $ne: 'PAID' } },
    {
      $set: {
        status: 'PAID',
        paymentStatus: 'PAID',
        paymentReference: reference,
        paidAt: now,
        updatedAt: now,
        ...(restoredFromCancel ? { stockState: 'RESERVED' as const } : {}),
      },
      $unset: { reservationExpiresAt: '' },
      $push: { statusHistory: { status: 'PAID', at: now, by: 'paystack' } },
    },
    { returnDocument: 'after' },
  )
  if (!paidOrder) return { state: 'paid', ...ref, alreadyProcessed: true }

  await commitReservedStock(order._id)
  revalidateCatalog()
  notifyInBackground(paidOrder, 'PAYMENT_CONFIRMED')
  return { state: 'paid', ...ref, alreadyProcessed: false }
}

export async function recordEvent(eventKey: string, type: string, payload: unknown) {
  try {
    await (await col('payment_events')).insertOne({
      _id: new ObjectId(),
      eventKey,
      type,
      payload,
      processed: false,
      createdAt: new Date(),
    })
    return true
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return false
    throw error
  }
}

/** Handles a signature-verified Paystack webhook. Idempotent per event. */
export async function handlePaystackEvent(event: { event?: string; data?: { id?: number; reference?: string } }) {
  const type = event.event || 'unknown'
  const reference = event.data?.reference
  const key = `${type}:${event.data?.id ?? reference ?? 'noid'}`
  const events = await col<{ eventKey: string; processed: boolean }>('payment_events')

  const fresh = await recordEvent(key, type, { reference })
  if (!fresh) {
    const prior = await events.findOne({ eventKey: key })
    if (prior?.processed) return { duplicate: true }
  }
  if (type === 'charge.success' && reference) {
    await confirmPayment(reference)
  }
  await events.updateOne({ eventKey: key }, { $set: { processed: true } })
  return { duplicate: false }
}
