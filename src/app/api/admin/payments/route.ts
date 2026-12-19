import type { Filter } from 'mongodb'
import { adminGate } from '@/lib/auth'
import { errorResponse, json } from '@/lib/api'
import { col } from '@/lib/collections'
import { paymentStatuses, type OrderDocument, type PaymentDocument } from '@/types/order'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const denied = await adminGate(request)
  if (denied) return denied
  try {
    const url = new URL(request.url)
    const status = url.searchParams.get('status') || ''
    const page = Math.max(1, Number(url.searchParams.get('page') || 1) || 1)
    const limit = 25
    const filter: Filter<PaymentDocument> = {}
    if (status && (paymentStatuses as readonly string[]).includes(status)) filter.status = status as PaymentDocument['status']
    const payments = await col<PaymentDocument>('payments')
    const [items, total] = await Promise.all([
      payments.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).toArray(),
      payments.countDocuments(filter),
    ])
    const orders = await (await col<OrderDocument>('orders')).find({ _id: { $in: items.map((p) => p.orderId) } }, { projection: { orderNumber: 1, customer: 1 } }).toArray()
    const byId = new Map(orders.map((o) => [o._id.toHexString(), o]))
    return json({
      payments: items.map((p) => ({
        id: p._id.toHexString(),
        reference: p.reference,
        orderId: p.orderId.toHexString(),
        orderNumber: byId.get(p.orderId.toHexString())?.orderNumber ?? '',
        customer: byId.get(p.orderId.toHexString())?.customer.name ?? '',
        amount: p.amount,
        status: p.status,
        channel: p.channel ?? null,
        gatewayResponse: p.gatewayResponse ?? null,
        paidAt: p.paidAt?.toISOString() ?? null,
        createdAt: p.createdAt.toISOString(),
      })),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    })
  } catch (error) {
    return errorResponse(error)
  }
}
