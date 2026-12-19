import { ObjectId } from 'mongodb'
import { col } from '@/lib/collections'
import { ApiError } from '@/lib/api'
import type { ProductDocument } from '@/lib/products'
import type { OrderDocument } from '@/types/order'

interface InventoryTransaction {
  _id: ObjectId
  key: string
  productId: ObjectId
  orderId?: ObjectId
  type: 'RESERVE' | 'RELEASE' | 'COMMIT' | 'RESTOCK' | 'ADJUST'
  delta: number
  reason: string
  by: string
  createdAt: Date
}

async function log(entry: Omit<InventoryTransaction, '_id' | 'createdAt'>) {
  try {
    await (await col<InventoryTransaction>('inventory_transactions')).insertOne({
      ...entry,
      _id: new ObjectId(),
      createdAt: new Date(),
    })
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) console.error('Inventory log failed:', error)
  }
}

/**
 * Atomically reserves stock for every tracked line. Each decrement is a single
 * conditional update ({stock >= qty}), so concurrent buyers can never push stock
 * below zero. If any line fails, the earlier lines are rolled back.
 */
export async function reserveStock(
  orderId: ObjectId,
  items: { productId: ObjectId; quantity: number; tracked: boolean; name: string }[],
) {
  const products = await col<ProductDocument>('products')
  const reserved: typeof items = []
  for (const item of items) {
    if (!item.tracked) continue
    const result = await products.updateOne(
      { _id: item.productId, trackInventory: true, stockQuantity: { $gte: item.quantity } },
      { $inc: { stockQuantity: -item.quantity }, $set: { updatedAt: new Date() } },
    )
    if (result.modifiedCount !== 1) {
      for (const done of reserved) {
        await products.updateOne({ _id: done.productId }, { $inc: { stockQuantity: done.quantity } })
      }
      throw new ApiError(409, `Sorry, "${item.name}" no longer has enough stock`, 'OUT_OF_STOCK')
    }
    reserved.push(item)
  }
  for (const item of reserved) {
    await log({
      key: `${orderId.toHexString()}:${item.productId.toHexString()}:RESERVE`,
      productId: item.productId,
      orderId,
      type: 'RESERVE',
      delta: -item.quantity,
      reason: 'Order placed',
      by: 'system',
    })
  }
}

async function returnStock(order: OrderDocument, type: 'RELEASE' | 'RESTOCK', reason: string) {
  const products = await col<ProductDocument>('products')
  for (const item of order.items) {
    if (!item.tracked) continue
    await products.updateOne(
      { _id: item.productId },
      { $inc: { stockQuantity: item.quantity }, $set: { updatedAt: new Date() } },
    )
    await log({
      key: `${order._id.toHexString()}:${item.productId.toHexString()}:${type}`,
      productId: item.productId,
      orderId: order._id,
      type,
      delta: item.quantity,
      reason,
      by: 'system',
    })
  }
}

/** Unpaid order cancelled/expired: put reserved stock back. Guarded so it runs once. */
export async function releaseReservedStock(orderId: ObjectId, reason: string) {
  const orders = await col<OrderDocument>('orders')
  const order = await orders.findOneAndUpdate(
    { _id: orderId, stockState: 'RESERVED' },
    { $set: { stockState: 'RELEASED', updatedAt: new Date() } },
    { returnDocument: 'before' },
  )
  if (!order) return false
  await returnStock(order, 'RELEASE', reason)
  return true
}

/** Payment verified: reservation becomes a sale and soldCount rises (once). */
export async function commitReservedStock(orderId: ObjectId) {
  const orders = await col<OrderDocument>('orders')
  const order = await orders.findOneAndUpdate(
    { _id: orderId, stockState: { $in: ['RESERVED', 'NONE'] }, soldCounted: { $ne: true } },
    { $set: { stockState: 'COMMITTED', soldCounted: true, updatedAt: new Date() } },
    { returnDocument: 'after' },
  )
  if (!order) return false
  const products = await col<ProductDocument>('products')
  for (const item of order.items) {
    await products.updateOne({ _id: item.productId }, { $inc: { soldCount: item.quantity } })
    if (item.tracked) {
      await log({
        key: `${order._id.toHexString()}:${item.productId.toHexString()}:COMMIT`,
        productId: item.productId,
        orderId: order._id,
        type: 'COMMIT',
        delta: 0,
        reason: 'Payment confirmed',
        by: 'system',
      })
    }
  }
  return true
}

/**
 * Cancel/refund of a paid order. Stock is restored only if the goods have not
 * left the building (PAID / PROCESSING / READY_FOR_DISPATCH). Shipped or delivered
 * orders are not auto-restocked; an admin adjusts stock after inspecting returns.
 */
export async function restoreCommittedStock(order: OrderDocument, priorStatus: OrderDocument['status']) {
  if (order.stockState !== 'COMMITTED') return { restored: false }
  if (!['PAID', 'PROCESSING', 'READY_FOR_DISPATCH'].includes(priorStatus)) {
    return { restored: false }
  }
  const orders = await col<OrderDocument>('orders')
  const claimed = await orders.findOneAndUpdate(
    { _id: order._id, stockState: 'COMMITTED' },
    { $set: { stockState: 'RELEASED', updatedAt: new Date() } },
    { returnDocument: 'before' },
  )
  if (!claimed) return { restored: false }
  await returnStock(order, 'RESTOCK', `Order ${order.status.toLowerCase()} before dispatch`)
  const products = await col<ProductDocument>('products')
  for (const item of order.items) {
    await products.updateOne({ _id: item.productId }, { $inc: { soldCount: -item.quantity } })
  }
  return { restored: true }
}

/** Admin manual stock change. Never allows negative stock. */
export async function adjustStock(
  productId: ObjectId,
  input: { delta?: number; set?: number },
  by: string,
  reason: string,
) {
  const products = await col<ProductDocument>('products')
  const product = await products.findOne({ _id: productId })
  if (!product) throw new ApiError(404, 'Product not found')
  const current = product.stockQuantity ?? 0
  const target = input.set !== undefined ? input.set : current + (input.delta ?? 0)
  if (!Number.isInteger(target) || target < 0) {
    throw new ApiError(400, 'Stock cannot be negative')
  }
  const result = await products.updateOne(
    {
      _id: productId,
      stockQuantity: product.stockQuantity === undefined ? { $exists: false } : product.stockQuantity,
    },
    { $set: { stockQuantity: target, updatedAt: new Date() } },
  )
  if (result.modifiedCount !== 1) {
    throw new ApiError(409, 'Stock changed while you were editing. Reload and try again.')
  }
  await log({
    key: `${productId.toHexString()}:ADJUST:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
    productId,
    type: 'ADJUST',
    delta: target - current,
    reason,
    by,
  })
  return target
}
