import { ObjectId } from 'mongodb'
import { ApiError, errorResponse, json, readJson } from '@/lib/api'
import { assertSameOrigin, requireUser } from '@/lib/auth'
import { col } from '@/lib/collections'
import type { ProductDocument } from '@/lib/products'
import { reviewSchema } from '@/lib/validation'
import type { ReviewDocument } from '@/types/product'
import type { OrderDocument } from '@/types/order'

export const runtime = 'nodejs'
type Ctx = { params: Promise<{ id: string }> }

export async function GET(_request: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params
    if (!ObjectId.isValid(id)) throw new ApiError(404, 'Product not found')
    const reviews = await (await col<ReviewDocument>('reviews'))
      .find({ productId: new ObjectId(id), status: 'published' })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray()
    return json({
      reviews: reviews.map((r) => ({
        id: r._id.toHexString(),
        authorName: r.authorName,
        rating: r.rating,
        title: r.title,
        body: r.body,
        verifiedPurchase: r.verifiedPurchase,
        createdAt: r.createdAt.toISOString(),
      })),
    })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST(request: Request, ctx: Ctx) {
  try {
    assertSameOrigin(request)
    const user = await requireUser()
    const { id } = await ctx.params
    if (!ObjectId.isValid(id)) throw new ApiError(404, 'Product not found')
    const productId = new ObjectId(id)
    const input = await readJson(request, reviewSchema)
    const products = await col<ProductDocument>('products')
    if (!(await products.findOne({ _id: productId, status: 'published' }))) {
      throw new ApiError(404, 'Product not found')
    }
    const verifiedPurchase = Boolean(
      await (await col<OrderDocument>('orders')).findOne({
        userId: user._id,
        paymentStatus: 'PAID',
        'items.productId': productId,
      }),
    )
    const reviews = await col<ReviewDocument>('reviews')
    try {
      await reviews.insertOne({
        _id: new ObjectId(),
        productId,
        userId: user._id,
        authorName: user.name.split(' ')[0] || 'Customer',
        rating: input.rating,
        title: input.title,
        body: input.body,
        verifiedPurchase,
        status: 'published',
        createdAt: new Date(),
      })
    } catch (error) {
      if ((error as { code?: number }).code === 11000) {
        throw new ApiError(409, 'You have already reviewed this product')
      }
      throw error
    }
    const [agg] = await reviews
      .aggregate<{ avg: number; n: number }>([
        { $match: { productId, status: 'published' } },
        { $group: { _id: null, avg: { $avg: '$rating' }, n: { $sum: 1 } } },
      ])
      .toArray()
    await products.updateOne(
      { _id: productId },
      { $set: { ratingAverage: Math.round((agg?.avg ?? 0) * 10) / 10, ratingCount: agg?.n ?? 0 } },
    )
    return json({ success: true }, 201)
  } catch (error) {
    return errorResponse(error)
  }
}
