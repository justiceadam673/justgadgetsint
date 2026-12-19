import { ObjectId } from 'mongodb'
import { col } from '@/lib/collections'
import { sendWhatsAppText } from '@/lib/whatsapp'
import { getSiteUrl } from '@/lib/site-url'
import { formatNaira } from '@/lib/catalog'
import type { OrderDocument } from '@/types/order'

export type SendResult = { sent: true } | { sent: false; skipped?: boolean; error?: string }

/** Email via Resend's HTTP API. Returns sent:false (never throws) when unconfigured or failing. */
export async function sendEmail(input: {
  to: string
  subject: string
  text: string
}): Promise<SendResult> {
  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.EMAIL_FROM
  if (!apiKey || !from) return { sent: false, skipped: true, error: 'Email provider not configured' }
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [input.to], subject: input.subject, text: input.text }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) {
      return { sent: false, error: `Email provider returned ${response.status}` }
    }
    return { sent: true }
  } catch (error) {
    return { sent: false, error: error instanceof Error ? error.message : 'Email failed' }
  }
}

export type OrderEvent =
  | 'ORDER_CREATED'
  | 'PAYMENT_CONFIRMED'
  | 'PROCESSING'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REFUNDED'

function orderMessage(order: OrderDocument, event: OrderEvent) {
  const link = getSiteUrl() ? `${getSiteUrl()}/account/orders/${order._id.toHexString()}` : ''
  const head = `JUSTGadget order ${order.orderNumber}`
  const total = formatNaira(order.total)
  const tail = link ? `\nTrack it: ${link}` : ''
  switch (event) {
    case 'ORDER_CREATED':
      return { subject: `${head} received`, text: `Hi ${order.customer.name}, we received your order (${total}). It is awaiting payment.${tail}` }
    case 'PAYMENT_CONFIRMED':
      return { subject: `Payment confirmed for ${head}`, text: `Hi ${order.customer.name}, we confirmed your payment of ${total}. We are preparing your order.${tail}` }
    case 'PROCESSING':
      return { subject: `${head} is being processed`, text: `Hi ${order.customer.name}, your order is now being processed.${tail}` }
    case 'SHIPPED':
      return { subject: `${head} is on its way`, text: `Hi ${order.customer.name}, your order has been dispatched.${tail}` }
    case 'DELIVERED':
      return { subject: `${head} delivered`, text: `Hi ${order.customer.name}, your order was marked delivered. Thank you for shopping with JUSTGadget.${tail}` }
    case 'CANCELLED':
      return { subject: `${head} cancelled`, text: `Hi ${order.customer.name}, your order has been cancelled. Contact us if this is unexpected.${tail}` }
    case 'REFUNDED':
      return { subject: `${head} refunded`, text: `Hi ${order.customer.name}, your order has been marked refunded.${tail}` }
  }
}

async function record(
  order: OrderDocument,
  event: OrderEvent,
  channel: 'EMAIL' | 'WHATSAPP',
  recipient: string,
  result: SendResult,
) {
  const notifications = await col('notifications')
  const status = result.sent ? 'SENT' : result.skipped ? 'SKIPPED' : 'FAILED'
  try {
    await notifications.insertOne({
      _id: new ObjectId(),
      orderId: order._id,
      event,
      channel,
      recipient,
      status,
      error: result.sent ? undefined : result.error,
      dedupeKey: `${order._id.toHexString()}:${event}:${channel}`,
      createdAt: new Date(),
    })
  } catch (error) {
    // Duplicate dedupeKey = this notification was already recorded; never double-send.
    if ((error as { code?: number }).code !== 11000) console.error('Notification log failed:', error)
    return false
  }
  return true
}

/**
 * Sends the customer notification for an order event over email and WhatsApp.
 * Each (order, event, channel) is sent at most once, and the stored status
 * reflects what the provider actually reported.
 */
export async function notifyOrderEvent(order: OrderDocument, event: OrderEvent) {
  const message = orderMessage(order, event)
  const notifications = await col('notifications')
  const dedupe = (channel: string) => `${order._id.toHexString()}:${event}:${channel}`

  const send = async (channel: 'EMAIL' | 'WHATSAPP', recipient: string, run: () => Promise<SendResult>) => {
    if (!recipient) return
    if (await notifications.findOne({ dedupeKey: dedupe(channel), status: 'SENT' })) return
    await notifications.deleteOne({ dedupeKey: dedupe(channel), status: { $ne: 'SENT' } })
    const result = await run()
    await record(order, event, channel, recipient, result)
  }

  await send('EMAIL', order.customer.email, () => sendEmail({ to: order.customer.email, ...message }))
  const waTarget = order.whatsappNumber || order.customer.phone
  if (waTarget && process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID) {
    await send('WHATSAPP', waTarget, async () => {
      try {
        // Free-form text only succeeds inside Meta's 24-hour customer-service window;
        // outside it the API error is recorded as FAILED rather than reported as sent.
        await sendWhatsAppText(waTarget, message.text)
        return { sent: true }
      } catch (error) {
        return { sent: false, error: error instanceof Error ? error.message.slice(0, 200) : 'WhatsApp failed' }
      }
    })
  }
}

/** Fire-and-forget wrapper: notification trouble must never break order processing. */
export function notifyInBackground(order: OrderDocument, event: OrderEvent) {
  void notifyOrderEvent(order, event).catch((error) =>
    console.error(`Notification ${event} failed for ${order.orderNumber}:`, error),
  )
}
