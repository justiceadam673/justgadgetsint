import { ApiError, clientIp, errorResponse, json } from '@/lib/api'
import { rateLimit } from '@/lib/rate-limit'
import { confirmPayment } from '@/lib/payments'
import { isPaystackConfigured } from '@/lib/paystack'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ reference: string }> }

/**
 * Safe to expose: the result always comes from asking Paystack, and only a
 * minimal status is returned. Success on the browser never marks an order paid.
 */
export async function GET(request: Request, ctx: Ctx) {
  try {
    await rateLimit('pay-verify', clientIp(request), 40, 600)
    const { reference } = await ctx.params
    if (!/^[\w-]{8,100}$/.test(reference)) throw new ApiError(400, 'Invalid reference')
    if (!isPaystackConfigured()) throw new ApiError(503, 'Online payments are not configured yet')
    const outcome = await confirmPayment(reference)
    if (outcome.state === 'unknown') throw new ApiError(404, 'Payment not found')
    return json(
      { status: outcome.state, orderNumber: 'orderNumber' in outcome ? outcome.orderNumber : undefined },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    return errorResponse(error)
  }
}
