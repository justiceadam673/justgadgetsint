import { clientIp, errorResponse, json, readJson, ApiError } from '@/lib/api'
import { assertSameOrigin, getSessionUser } from '@/lib/auth'
import { clearCart, getPricedCart } from '@/lib/cart'
import { createOrder, customerOrderView } from '@/lib/orders'
import { rateLimit } from '@/lib/rate-limit'
import { normalizePhone, checkoutSchema } from '@/lib/validation'
import { getSettings, computeDeliveryFee } from '@/lib/settings'

export const runtime = 'nodejs'

/** Delivery fee preview so the checkout page never invents or hard-codes charges. */
export async function GET(request: Request) {
  try {
    const state = new URL(request.url).searchParams.get('state') || ''
    const [cart, settings] = await Promise.all([getPricedCart(), getSettings()])
    return json({
      subtotal: cart.subtotal,
      deliveryFee: computeDeliveryFee(settings, state, cart.subtotal),
    })
  } catch (error) {
    return errorResponse(error)
  }
}

/**
 * Creates the order from the SERVER-SIDE cart. The request carries contact and
 * delivery details only; products, quantities and prices are never accepted
 * from the browser.
 */
export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    await rateLimit('checkout', clientIp(request), 20, 600)
    const input = await readJson(request, checkoutSchema)
    const user = await getSessionUser()

    const cart = await getPricedCart()
    if (!cart.lines.length) throw new ApiError(400, 'Your cart is empty')
    if (cart.hasIssues) {
      throw new ApiError(409, 'Some items in your cart changed. Please review your cart.', 'CART_CHANGED')
    }

    const { order, accessToken, reused } = await createOrder({
      channel: 'WEBSITE',
      userId: user?._id,
      customer: {
        name: input.customer.name,
        email: input.customer.email,
        phone: normalizePhone(input.customer.phone),
      },
      delivery: input.delivery,
      items: cart.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
      idempotencyKey: input.idempotencyKey,
    })

    // Cart is cleared only once an order really exists.
    if (!reused) await clearCart()
    return json({ order: customerOrderView(order), accessToken }, reused ? 200 : 201)
  } catch (error) {
    return errorResponse(error)
  }
}
