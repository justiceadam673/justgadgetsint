import { z } from 'zod'
import { clientIp, errorResponse, json, readJson } from '@/lib/api'
import { assertSameOrigin } from '@/lib/auth'
import { addToCart, clearCart, getPricedCart, setCartQuantity } from '@/lib/cart'
import { rateLimit } from '@/lib/rate-limit'
import { cartItemSchema, objectIdString } from '@/lib/validation'

export const runtime = 'nodejs'
const noStore = { headers: { 'Cache-Control': 'no-store' } }

export async function GET() {
  try {
    return json(await getPricedCart(), noStore)
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    await rateLimit('cart', clientIp(request), 120, 600)
    const item = await readJson(request, cartItemSchema)
    await addToCart(item.productId, item.quantity)
    return json(await getPricedCart(), noStore)
  } catch (error) {
    return errorResponse(error)
  }
}

export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request)
    await rateLimit('cart', clientIp(request), 120, 600)
    const { productId, quantity } = await readJson(
      request,
      z.object({ productId: objectIdString, quantity: z.number().int().min(0).max(20) }),
    )
    await setCartQuantity(productId, quantity)
    return json(await getPricedCart(), noStore)
  } catch (error) {
    return errorResponse(error)
  }
}

export async function DELETE(request: Request) {
  try {
    assertSameOrigin(request)
    await clearCart()
    return json(await getPricedCart(), noStore)
  } catch (error) {
    return errorResponse(error)
  }
}
