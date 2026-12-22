import { ObjectId } from 'mongodb'
import { z } from 'zod'
import { ApiError, errorResponse, json, readJson } from '@/lib/api'
import { requireAdmin } from '@/lib/auth'
import { col } from '@/lib/collections'
import { addInternalNote, orderConfirmations, transitionOrder } from '@/lib/orders'
import { confirmPayment } from '@/lib/payments'
import { isPaystackConfigured } from '@/lib/paystack'
import { orderStatuses, type OrderDocument, type PaymentDocument } from '@/types/order'

export const runtime = 'nodejs'
type Ctx = { params: Promise<{ id: string }> }

function adminView(order: OrderDocument, payments: PaymentDocument[]) {
  return {
    id: order._id.toHexString(),
    orderNumber: order.orderNumber,
    userId: order.userId?.toHexString() ?? null,
    channel: order.channel,
    customer: order.customer,
    items: order.items.map((i) => ({ ...i, productId: i.productId.toHexString() })),
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    discount: order.discount,
    total: order.total,
    paymentStatus: order.paymentStatus,
    paymentReference: order.paymentReference ?? null,
    status: order.status,
    stockState: order.stockState,
    delivery: order.delivery,
    ...orderConfirmations(order),
    receiptToken: order.receiptToken ?? null,
    internalNotes: order.internalNotes.map((n) => ({ ...n, at: n.at.toISOString() })),
    statusHistory: order.statusHistory.map((h) => ({ ...h, at: h.at.toISOString() })),
    payments: payments.map((p) => ({
      reference: p.reference,
      amount: p.amount,
      status: p.status,
      channel: p.channel ?? null,
      gatewayResponse: p.gatewayResponse ?? null,
      paidAt: p.paidAt?.toISOString() ?? null,
      createdAt: p.createdAt.toISOString(),
    })),
    paidAt: order.paidAt?.toISOString() ?? null,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  }
}

async function load(id: string) {
  if (!ObjectId.isValid(id)) throw new ApiError(404, 'Order not found')
  const order = await (await col<OrderDocument>('orders')).findOne({ _id: new ObjectId(id) })
  if (!order) throw new ApiError(404, 'Order not found')
  const payments = await (await col<PaymentDocument>('payments')).find({ orderId: order._id }).sort({ createdAt: -1 }).toArray()
  return { order, payments }
}

export async function GET(request: Request, ctx: Ctx) {
  try {
    await requireAdmin(request)
    const { order, payments } = await load((await ctx.params).id)
    return json({ order: adminView(order, payments) })
  } catch (error) {
    return errorResponse(error)
  }
}

const body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('status'), status: z.enum(orderStatuses), note: z.string().max(500).optional() }),
  z.object({ action: z.literal('note'), note: z.string().trim().min(1).max(1000) }),
  z.object({ action: z.literal('reverify') }),
])

export async function PATCH(request: Request, ctx: Ctx) {
  try {
    const { user } = await requireAdmin(request)
    const actor = user ? `admin:${user.email}` : 'admin'
    const { id } = await ctx.params
    const input = await readJson(request, body)
    const { order } = await load(id)
    if (input.action === 'note') {
      await addInternalNote(order._id, actor, input.note)
    } else if (input.action === 'status') {
      if (input.status === 'PAID' || input.status === 'AWAITING_PAYMENT' || input.status === 'PENDING') {
        throw new ApiError(400, 'Payment states are set by verified Paystack payments, not manually')
      }
      if (input.status === 'DELIVERED') {
        throw new ApiError(400, 'Only the buyer can confirm that an order was received')
      }
      await transitionOrder(order._id, input.status, actor, input.note)
    } else {
      if (!isPaystackConfigured()) throw new ApiError(503, 'Paystack is not configured')
      if (!order.paymentReference) throw new ApiError(409, 'This order has no payment attempt to verify')
      await confirmPayment(order.paymentReference)
    }
    const fresh = await load(id)
    return json({ order: adminView(fresh.order, fresh.payments) })
  } catch (error) {
    return errorResponse(error)
  }
}
