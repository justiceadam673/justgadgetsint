import { MongoServerError, ObjectId, type Filter } from 'mongodb'
import { col } from '@/lib/collections'
import { ApiError } from '@/lib/api'
import { hashToken, newToken } from '@/lib/auth'
import { priceItems } from '@/lib/cart'
import { computeTotals } from '@/lib/pricing'
import { computeDeliveryFee, getSettings } from '@/lib/settings'
import {
  commitReservedStock,
  releaseReservedStock,
  reserveStock,
  restoreCommittedStock,
} from '@/lib/inventory'
import { notifyInBackground, type OrderEvent } from '@/lib/notifications'
import { revalidateCatalog } from '@/lib/cache'
import type { ProductDocument } from '@/lib/products'
import type {
  DeliveryInfo,
  OrderChannel,
  OrderDocument,
  OrderItem,
  OrderStatus,
} from '@/types/order'

export { allowedTransitions, canTransition, generateOrderNumber } from '@/lib/order-rules'
import { canTransition, generateOrderNumber } from '@/lib/order-rules'

export interface CreateOrderInput {
  channel: OrderChannel
  userId?: ObjectId
  customer: { name: string; email: string; phone: string }
  delivery: Omit<DeliveryInfo, 'recipientName' | 'phone'> &
    Partial<Pick<DeliveryInfo, 'recipientName' | 'phone'>>
  items: { productId: string; quantity: number }[]
  idempotencyKey: string
  whatsappNumber?: string
}

/**
 * The one place orders are created. Website checkout and WhatsApp ordering both
 * call this, so pricing, stock reservation and idempotency behave identically.
 */
export async function createOrder(input: CreateOrderInput) {
  const orders = await col<OrderDocument>('orders')

  const existing = await orders.findOne({ idempotencyKey: input.idempotencyKey })
  if (existing) return { order: existing, accessToken: null, reused: true }

  if (!input.items.length) throw new ApiError(400, 'Your cart is empty')
  const requested = input.items.map((i) => ({
    productId: new ObjectId(i.productId),
    quantity: i.quantity,
  }))
  const lines = await priceItems(requested)
  if (lines.length !== requested.length) {
    throw new ApiError(409, 'Some items in your cart are no longer available', 'ITEMS_UNAVAILABLE')
  }
  for (const line of lines) {
    if (!line.inStock) throw new ApiError(409, `"${line.name}" is out of stock`, 'OUT_OF_STOCK')
  }

  const products = await col<ProductDocument>('products')
  const docs = await products.find({ _id: { $in: requested.map((r) => r.productId) } }).toArray()
  const docById = new Map(docs.map((d) => [d._id.toHexString(), d]))

  const items: OrderItem[] = lines.map((line) => {
    const requestedQty = requested.find((r) => r.productId.toHexString() === line.productId)!.quantity
    const doc = docById.get(line.productId)!
    if (line.maxQuantity !== null && requestedQty > line.maxQuantity) {
      throw new ApiError(409, `Only ${line.maxQuantity} of "${line.name}" available`, 'INSUFFICIENT_STOCK')
    }
    return {
      productId: new ObjectId(line.productId),
      slug: line.slug,
      name: line.name,
      sku: doc.sku || '',
      image: line.image,
      unitPrice: line.unitPrice,
      quantity: requestedQty,
      lineTotal: line.unitPrice * requestedQty,
      tracked: doc.trackInventory === true,
    }
  })

  const settings = await getSettings()
  const subtotalOnly = computeTotals(items, 0)
  const deliveryFee = computeDeliveryFee(settings, input.delivery.state, subtotalOnly.subtotal)
  const totals = computeTotals(items, deliveryFee, 0)

  const now = new Date()
  const accessToken = newToken()
  const order: OrderDocument = {
    _id: new ObjectId(),
    orderNumber: generateOrderNumber(now),
    ...(input.userId ? { userId: input.userId } : {}),
    channel: input.channel,
    customer: input.customer,
    items,
    ...totals,
    currency: 'NGN',
    paymentMethod: 'PAYSTACK',
    paymentStatus: 'UNPAID',
    status: 'PENDING',
    delivery: {
      recipientName: input.delivery.recipientName || input.customer.name,
      phone: input.delivery.phone || input.customer.phone,
      address: input.delivery.address,
      city: input.delivery.city,
      state: input.delivery.state,
      instructions: input.delivery.instructions,
    },
    idempotencyKey: input.idempotencyKey,
    stockState: 'NONE',
    internalNotes: [],
    statusHistory: [{ status: 'PENDING', at: now, by: input.channel.toLowerCase() }],
    ...(input.whatsappNumber ? { whatsappNumber: input.whatsappNumber } : {}),
    accessToken: hashToken(accessToken),
    createdAt: now,
    updatedAt: now,
  }

  try {
    await orders.insertOne(order)
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      const raced = await orders.findOne({ idempotencyKey: input.idempotencyKey })
      if (raced) return { order: raced, accessToken: null, reused: true }
    }
    throw error
  }

  // Reserve stock after the order exists so a crash leaves a visible, expirable order.
  try {
    await reserveStock(order._id, items.map((i) => ({ ...i, name: i.name })))
  } catch (error) {
    await orders.deleteOne({ _id: order._id })
    throw error
  }
  const reservationExpiresAt = new Date(now.getTime() + settings.reservationMinutes * 60_000)
  await orders.updateOne(
    { _id: order._id },
    { $set: { stockState: items.some((i) => i.tracked) ? 'RESERVED' : 'NONE', reservationExpiresAt } },
  )
  order.stockState = items.some((i) => i.tracked) ? 'RESERVED' : 'NONE'
  order.reservationExpiresAt = reservationExpiresAt
  revalidateCatalog()
  notifyInBackground(order, 'ORDER_CREATED')
  return { order, accessToken, reused: false }
}

const eventForStatus: Partial<Record<OrderStatus, OrderEvent>> = {
  SHIPPED: 'SHIPPED',
  DELIVERED: 'DELIVERED',
  CANCELLED: 'CANCELLED',
  REFUNDED: 'REFUNDED',
}

/**
 * Atomically moves an order to a new status. The update is conditional on the
 * current status, so two admins (or an admin and a webhook) cannot both win.
 */
export async function transitionOrder(
  orderId: ObjectId,
  to: OrderStatus,
  actor: string,
  note?: string,
) {
  const orders = await col<OrderDocument>('orders')
  const current = await orders.findOne({ _id: orderId })
  if (!current) throw new ApiError(404, 'Order not found')
  if (!canTransition(current.status, to)) {
    throw new ApiError(409, `Cannot change an order from ${current.status} to ${to}`)
  }
  if (to === 'REFUNDED' && current.paymentStatus !== 'PAID') {
    throw new ApiError(409, 'Only paid orders can be refunded')
  }
  if (to === 'CANCELLED' && current.paymentStatus === 'PAID' && ['SHIPPED', 'DELIVERED'].includes(current.status)) {
    throw new ApiError(409, 'Dispatched orders cannot be cancelled; use a refund instead')
  }

  const now = new Date()
  const extra: Partial<OrderDocument> =
    to === 'CANCELLED' ? { cancelledAt: now }
    : to === 'REFUNDED' ? { refundedAt: now }
    : to === 'SHIPPED' && !current.userId ? { receiptToken: newToken() }
    : {}
  const updated = await orders.findOneAndUpdate(
    { _id: orderId, status: current.status } as Filter<OrderDocument>,
    {
      $set: {
        status: to,
        updatedAt: now,
        ...extra,
        ...(to === 'REFUNDED' ? { paymentStatus: 'REFUNDED' as const } : {}),
      },
      $push: { statusHistory: { status: to, at: now, by: actor, ...(note ? { note } : {}) } },
    },
    { returnDocument: 'after' },
  )
  if (!updated) throw new ApiError(409, 'The order changed while you were updating it. Reload and retry.')

  if (to === 'CANCELLED' || to === 'REFUNDED') {
    await releaseReservedStock(orderId, `Order ${to.toLowerCase()}`)
    const fresh = (await orders.findOne({ _id: orderId }))!
    const { restored } = await restoreCommittedStock(fresh, current.status)
    if (!restored && fresh.stockState === 'COMMITTED') {
      await orders.updateOne(
        { _id: orderId },
        { $push: { internalNotes: { at: now, by: 'system', note: 'Goods already dispatched: stock was not auto-restored. Adjust inventory manually after inspecting returns.' } } },
      )
    }
    revalidateCatalog()
  }
  const event = eventForStatus[to]
  if (event) notifyInBackground(updated, event)
  return updated
}

export async function addInternalNote(orderId: ObjectId, by: string, note: string) {
  const result = await (await col<OrderDocument>('orders')).findOneAndUpdate(
    { _id: orderId },
    { $push: { internalNotes: { at: new Date(), by, note } }, $set: { updatedAt: new Date() } },
    { returnDocument: 'after' },
  )
  if (!result) throw new ApiError(404, 'Order not found')
  return result
}

/** Customers only ever reach their own orders: userId is part of every query. */
export async function getOrderForUser(orderId: string, userId: ObjectId) {
  if (!ObjectId.isValid(orderId)) return null
  return (await col<OrderDocument>('orders')).findOne({ _id: new ObjectId(orderId), userId })
}

/** Buyers without an account reach their shipped order through the secret link they were sent. */
export async function getOrderByReceiptToken(token: string) {
  if (token.length < 20 || token.length > 100) return null
  return (await col<OrderDocument>('orders')).findOne({ receiptToken: token })
}

/** The buyer says the goods arrived. Confirming twice is harmless. */
export async function confirmReceived(order: OrderDocument, actor: string) {
  if (order.status === 'DELIVERED') return order
  if (order.status !== 'SHIPPED') {
    throw new ApiError(409, 'You can confirm this order once it has been shipped')
  }
  return transitionOrder(order._id, 'DELIVERED', actor)
}

/** When the store and the buyer each gave their confirmation, if they have. */
export function orderConfirmations(order: Pick<OrderDocument, 'statusHistory'>) {
  const at = (status: OrderStatus) => order.statusHistory.findLast((h) => h.status === status)?.at.toISOString() ?? null
  return { shippedAt: at('SHIPPED'), receivedAt: at('DELIVERED') }
}

export async function listOrdersForUser(userId: ObjectId, limit = 50) {
  return (await col<OrderDocument>('orders'))
    .find({ userId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray()
}

export async function getOrderByAccessToken(orderNumber: string, token: string) {
  return (await col<OrderDocument>('orders')).findOne({
    orderNumber,
    accessToken: hashToken(token),
  })
}

export function customerOrderView(order: OrderDocument) {
  return {
    id: order._id.toHexString(),
    orderNumber: order.orderNumber,
    status: order.status,
    paymentStatus: order.paymentStatus,
    channel: order.channel,
    items: order.items.map((i) => ({
      productId: i.productId.toHexString(),
      slug: i.slug,
      name: i.name,
      image: i.image,
      unitPrice: i.unitPrice,
      quantity: i.quantity,
      lineTotal: i.lineTotal,
    })),
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    discount: order.discount,
    total: order.total,
    delivery: order.delivery,
    customer: order.customer,
    ...orderConfirmations(order),
    createdAt: order.createdAt.toISOString(),
    paidAt: order.paidAt?.toISOString() ?? null,
  }
}

export { commitReservedStock }
