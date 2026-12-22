import { z } from 'zod'
import { ApiError, clientIp, errorResponse, json, readJson } from '@/lib/api'
import { assertSameOrigin, getSessionUser } from '@/lib/auth'
import { confirmReceived, customerOrderView, getOrderForUser, getOrderByAccessToken, getOrderByReceiptToken, transitionOrder } from '@/lib/orders'
import { rateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'
type Ctx = { params: Promise<{ id: string }> }

export async function GET(request: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params
    const user = await getSessionUser()
    let order = user ? await getOrderForUser(id, user._id) : null
    const token = new URL(request.url).searchParams.get('token')
    // Guests: order number + secret access token issued at checkout.
    if (!order && token) order = await getOrderByAccessToken(id, token)
    if (!order) throw new ApiError(404, 'Order not found')
    return json({ order: customerOrderView(order) }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}

const body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('cancel') }),
  z.object({ action: z.literal('received'), token: z.string().max(100).optional() }),
])

/** Customers may cancel their own order before payment, and confirm receipt once it has shipped. */
export async function POST(request: Request, ctx: Ctx) {
  try {
    assertSameOrigin(request)
    const { id } = await ctx.params
    const input = await readJson(request, body)
    if (input.action === 'received' && input.token) {
      await rateLimit('order-received', clientIp(request), 20, 600)
      const shipped = await getOrderByReceiptToken(input.token)
      if (!shipped || shipped._id.toHexString() !== id) throw new ApiError(404, 'Order not found')
      await confirmReceived(shipped, 'buyer (by link)')
      return json({ ok: true })
    }
    const user = await getSessionUser()
    if (!user) throw new ApiError(401, 'Please sign in')
    const order = await getOrderForUser(id, user._id)
    if (!order) throw new ApiError(404, 'Order not found')
    if (input.action === 'received') {
      const received = await confirmReceived(order, `customer:${user.email}`)
      return json({ order: customerOrderView(received) })
    }
    if (order.paymentStatus === 'PAID' || !['PENDING', 'AWAITING_PAYMENT'].includes(order.status)) {
      throw new ApiError(409, 'This order can no longer be cancelled online. Please contact support.')
    }
    const updated = await transitionOrder(order._id, 'CANCELLED', `customer:${user.email}`)
    return json({ order: customerOrderView(updated) })
  } catch (error) {
    return errorResponse(error)
  }
}
