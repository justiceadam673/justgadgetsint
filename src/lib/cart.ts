import { ObjectId } from 'mongodb'
import { cookies } from 'next/headers'
import { col } from '@/lib/collections'
import { ApiError } from '@/lib/api'
import { newToken, getSessionUser } from '@/lib/auth'
import { publishedFilter } from '@/lib/catalog-queries'
import { describeProductPricing } from '@/lib/pricing'
import type { ProductDocument } from '@/lib/products'

const guestCookie = 'justgadget_cart'
const MAX_QTY = 20
const MAX_LINES = 40

interface CartDoc {
  _id: ObjectId
  ownerKey: string
  items: { productId: ObjectId; quantity: number }[]
  updatedAt: Date
}

export interface PricedLine {
  productId: string
  slug: string
  name: string
  image: string
  unitPrice: number
  compareAtPrice: number | null
  quantity: number
  lineTotal: number
  inStock: boolean
  maxQuantity: number | null
  issue?: string
}

async function ownerKey(createGuest: boolean) {
  const user = await getSessionUser()
  if (user) return `u:${user._id.toHexString()}`
  const jar = await cookies()
  let token = jar.get(guestCookie)?.value
  if (!token || !/^[\w-]{20,80}$/.test(token)) {
    if (!createGuest) return null
    token = newToken()
    jar.set(guestCookie, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 86_400,
    })
  }
  return `g:${token}`
}

async function loadCart(key: string | null) {
  if (!key) return null
  return (await col<CartDoc>('carts')).findOne({ ownerKey: key })
}

async function saveCart(key: string, items: CartDoc['items']) {
  const carts = await col<CartDoc>('carts')
  await carts.updateOne(
    { ownerKey: key },
    { $set: { items, updatedAt: new Date() }, $setOnInsert: { _id: new ObjectId(), ownerKey: key } },
    { upsert: true },
  )
}

/** Re-prices cart lines from the database. Browser-supplied prices are never used. */
export async function priceItems(items: { productId: ObjectId; quantity: number }[]) {
  const products = await col<ProductDocument>('products')
  const docs = await products
    .find({ _id: { $in: items.map((i) => i.productId) }, ...publishedFilter })
    .toArray()
  const byId = new Map(docs.map((d) => [d._id.toHexString(), d]))
  const lines: PricedLine[] = []
  for (const item of items) {
    const product = byId.get(item.productId.toHexString())
    if (!product) continue // unpublished/deleted products drop out of the cart
    const pricing = describeProductPricing(product)
    if (pricing.effectivePrice === null) continue
    const max = pricing.stockRemaining
    const quantity = max !== null ? Math.min(item.quantity, Math.max(max, 1)) : item.quantity
    let issue: string | undefined
    if (!pricing.inStock) issue = 'Out of stock'
    else if (max !== null && item.quantity > max) issue = `Only ${max} left`
    lines.push({
      productId: product._id.toHexString(),
      slug: product.slug || product._id.toHexString(),
      name: product.name,
      image: product.image || product.images?.[0] || '',
      unitPrice: pricing.effectivePrice,
      compareAtPrice: pricing.compareAtPrice,
      quantity,
      lineTotal: pricing.effectivePrice * quantity,
      inStock: pricing.inStock,
      maxQuantity: max,
      ...(issue ? { issue } : {}),
    })
  }
  return lines
}

export async function getPricedCart() {
  const key = await ownerKey(false)
  const cart = await loadCart(key)
  const lines = cart ? await priceItems(cart.items) : []
  const purchasable = lines.filter((l) => l.inStock)
  return {
    lines,
    itemCount: lines.reduce((n, l) => n + l.quantity, 0),
    subtotal: purchasable.reduce((n, l) => n + l.lineTotal, 0),
    hasIssues: lines.some((l) => l.issue),
  }
}

export async function addToCart(productId: string, quantity: number) {
  const id = new ObjectId(productId)
  const [line] = await priceItems([{ productId: id, quantity: 1 }])
  if (!line) throw new ApiError(404, 'This product is not available')
  if (!line.inStock) throw new ApiError(409, 'This product is out of stock')
  const key = (await ownerKey(true))!
  const cart = await loadCart(key)
  const items = [...(cart?.items ?? [])]
  const existing = items.find((i) => i.productId.equals(id))
  const nextQty = Math.min((existing?.quantity ?? 0) + quantity, MAX_QTY)
  if (line.maxQuantity !== null && nextQty > line.maxQuantity) {
    throw new ApiError(409, `Only ${line.maxQuantity} available`, 'INSUFFICIENT_STOCK')
  }
  if (existing) existing.quantity = nextQty
  else {
    if (items.length >= MAX_LINES) throw new ApiError(400, 'Your cart is full')
    items.push({ productId: id, quantity: nextQty })
  }
  await saveCart(key, items)
}

export async function setCartQuantity(productId: string, quantity: number) {
  const key = await ownerKey(false)
  const cart = await loadCart(key)
  if (!key || !cart) return
  const id = new ObjectId(productId)
  const items =
    quantity <= 0
      ? cart.items.filter((i) => !i.productId.equals(id))
      : cart.items.map((i) => (i.productId.equals(id) ? { ...i, quantity: Math.min(quantity, MAX_QTY) } : i))
  await saveCart(key, items)
}

export async function clearCart() {
  const key = await ownerKey(false)
  if (key) await (await col<CartDoc>('carts')).deleteOne({ ownerKey: key })
}

/** After sign-in/register: fold the guest cart into the account cart. */
export async function mergeGuestCartIntoUser(userId: ObjectId) {
  const jar = await cookies()
  const token = jar.get(guestCookie)?.value
  if (!token) return
  const carts = await col<CartDoc>('carts')
  const guest = await carts.findOne({ ownerKey: `g:${token}` })
  if (guest?.items.length) {
    const userKey = `u:${userId.toHexString()}`
    const existing = await carts.findOne({ ownerKey: userKey })
    const merged = [...(existing?.items ?? [])]
    for (const item of guest.items) {
      const match = merged.find((m) => m.productId.equals(item.productId))
      if (match) match.quantity = Math.min(match.quantity + item.quantity, MAX_QTY)
      else merged.push(item)
    }
    await saveCart(userKey, merged.slice(0, MAX_LINES))
  }
  if (guest) await carts.deleteOne({ _id: guest._id })
  jar.delete(guestCookie)
}
