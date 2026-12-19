import { z } from 'zod'
import { ApiError, errorResponse, json, readJson } from '@/lib/api'
import { assertSameOrigin, getSessionUser } from '@/lib/auth'
import { customerOrderView, getOrderForUser, getOrderByAccessToken, transitionOrder } from '@/lib/orders'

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

/** Customers may cancel only their own order, and only before payment. */
export async function POST(request: Request, ctx: Ctx) {
  try {
    assertSameOrigin(request)
    const { id } = await ctx.params
    await readJson(request, z.object({ action: z.literal('cancel') }))
    const user = await getSessionUser()
    if (!user) throw new ApiError(401, 'Please sign in')
    const order = await getOrderForUser(id, user._id)
    if (!order) throw new ApiError(404, 'Order not found')
    if (order.paymentStatus === 'PAID' || !['PENDING', 'AWAITING_PAYMENT'].includes(order.status)) {
      throw new ApiError(409, 'This order can no longer be cancelled online. Please contact support.')
    }
    const updated = await transitionOrder(order._id, 'CANCELLED', `customer:${user.email}`)
    return json({ order: customerOrderView(updated) })
  } catch (error) {
    return errorResponse(error)
  }
}
