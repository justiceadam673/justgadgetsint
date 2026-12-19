import { z } from 'zod'
import { ObjectId } from 'mongodb'
import { errorResponse, json, readJson } from '@/lib/api'
import { assertSameOrigin, requireUser } from '@/lib/auth'
import { col } from '@/lib/collections'
import { publishedFilter } from '@/lib/catalog-queries'
import { toProductResponse, type ProductDocument } from '@/lib/products'
import { objectIdString } from '@/lib/validation'

export const runtime = 'nodejs'

interface Wishlist {
  userId: ObjectId
  productIds: ObjectId[]
  updatedAt: Date
}

export async function GET() {
  try {
    const user = await requireUser()
    const list = await (await col<Wishlist>('wishlists')).findOne({ userId: user._id })
    const ids = list?.productIds ?? []
    const products = ids.length
      ? await (await col<ProductDocument>('products')).find({ _id: { $in: ids }, ...publishedFilter }).toArray()
      : []
    return json({
      productIds: ids.map((i) => i.toHexString()),
      products: products.map((p) => toProductResponse(p)),
    })
  } catch (error) {
    return errorResponse(error)
  }
}

const body = z.object({ productId: objectIdString })

export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    const user = await requireUser()
    const { productId } = await readJson(request, body)
    await (await col<Wishlist>('wishlists')).updateOne(
      { userId: user._id },
      { $addToSet: { productIds: new ObjectId(productId) }, $set: { updatedAt: new Date() } },
      { upsert: true },
    )
    return json({ success: true })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function DELETE(request: Request) {
  try {
    assertSameOrigin(request)
    const user = await requireUser()
    const { productId } = await readJson(request, body)
    await (await col<Wishlist>('wishlists')).updateOne(
      { userId: user._id },
      { $pull: { productIds: new ObjectId(productId) }, $set: { updatedAt: new Date() } },
    )
    return json({ success: true })
  } catch (error) {
    return errorResponse(error)
  }
}
