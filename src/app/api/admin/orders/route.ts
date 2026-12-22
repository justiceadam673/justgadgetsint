import type { Filter } from 'mongodb'
import { adminGate } from '@/lib/auth'
import { errorResponse, json } from '@/lib/api'
import { col } from '@/lib/collections'
import { escapeRegex } from '@/lib/admin-data'
import { awaitingShipment } from '@/lib/order-rules'
import { orderStatuses, paymentStatuses, type OrderDocument } from '@/types/order'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const denied = await adminGate(request)
  if (denied) return denied
  try {
    const url = new URL(request.url)
    const status = url.searchParams.get('status') || ''
    const payment = url.searchParams.get('payment') || ''
    const q = (url.searchParams.get('q') || '').trim().slice(0, 100)
    const page = Math.max(1, Number(url.searchParams.get('page') || 1) || 1)
    const limit = 25
    const filter: Filter<OrderDocument> = {}
    if (status === 'PAID') filter.status = { $in: awaitingShipment }
    else if (status && (orderStatuses as readonly string[]).includes(status)) filter.status = status as OrderDocument['status']
    if (payment && (paymentStatuses as readonly string[]).includes(payment)) filter.paymentStatus = payment as OrderDocument['paymentStatus']
    if (q) {
      const re = new RegExp(escapeRegex(q), 'i')
      filter.$or = [
        { orderNumber: re },
        { 'customer.name': re },
        { 'customer.email': re },
        { 'customer.phone': re },
        { paymentReference: re },
      ]
    }
    const orders = await col<OrderDocument>('orders')
    const [items, total] = await Promise.all([
      orders.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).toArray(),
      orders.countDocuments(filter),
    ])
    return json({
      orders: items.map((o) => ({
        id: o._id.toHexString(),
        orderNumber: o.orderNumber,
        customer: o.customer,
        total: o.total,
        status: o.status,
        paymentStatus: o.paymentStatus,
        paymentReference: o.paymentReference ?? null,
        channel: o.channel,
        itemCount: o.items.reduce((n, i) => n + i.quantity, 0),
        createdAt: o.createdAt.toISOString(),
      })),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    })
  } catch (error) {
    return errorResponse(error)
  }
}
