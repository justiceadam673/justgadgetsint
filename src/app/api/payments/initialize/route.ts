import { z } from 'zod'
import { ApiError, clientIp, errorResponse, json, readJson } from '@/lib/api'
import { assertSameOrigin, getSessionUser, hashToken } from '@/lib/auth'
import { col } from '@/lib/collections'
import { isPaystackConfigured } from '@/lib/paystack'
import { initializePayment } from '@/lib/payments'
import { rateLimit } from '@/lib/rate-limit'
import { objectIdString } from '@/lib/validation'
import type { OrderDocument } from '@/types/order'
import { ObjectId } from 'mongodb'

export const runtime = 'nodejs'

const schema = z.object({
  orderId: objectIdString,
  /** Guests prove ownership with the token returned at checkout. */
  accessToken: z.string().max(100).optional(),
})

export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    await rateLimit('pay-init', clientIp(request), 20, 600)
    if (!isPaystackConfigured()) throw new ApiError(503, 'Online payments are not configured yet')
    const { orderId, accessToken } = await readJson(request, schema)
    const user = await getSessionUser()
    const orders = await col<OrderDocument>('orders')
    const order = await orders.findOne({ _id: new ObjectId(orderId) })
    const owns =
      order &&
      ((user && order.userId?.equals(user._id)) ||
        (accessToken && order.accessToken === hashToken(accessToken)))
    if (!order || !owns) throw new ApiError(404, 'Order not found')
    const result = await initializePayment(order, new URL(request.url).origin)
    return json(result)
  } catch (error) {
    return errorResponse(error)
  }
}
