import { ObjectId, type Filter, type Sort } from 'mongodb'
import { col } from '@/lib/collections'
import { toProductResponse, type ProductDocument, type ProductResponse } from '@/lib/products'
import type { CategoryDocument } from '@/types/product'

export const publishedFilter: Filter<ProductDocument> = {
  status: 'published',
  price: { $gt: 0 },
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export type ProductSort = 'newest' | 'oldest' | 'price-asc' | 'price-desc' | 'popular' | 'discount'

export interface ProductQuery {
  q?: string
  category?: string
  inStock?: boolean
  onSale?: boolean
  minPrice?: number
  maxPrice?: number
  brand?: string
  sort?: ProductSort
  page?: number
  limit?: number
}

export async function queryProducts(query: ProductQuery) {
  const products = await col<ProductDocument>('products')
  const filter: Filter<ProductDocument> = { ...publishedFilter }
  const and: Filter<ProductDocument>[] = []
  if (query.category) filter.category = query.category
  if (query.brand) filter.brand = query.brand
  if (query.onSale) and.push({ isOnSale: true, discountPrice: { $gt: 0 } })
  if (query.inStock) {
    and.push({
      availability: { $nin: ['out_of_stock', 'discontinued'] },
      $or: [{ trackInventory: { $ne: true } }, { stockQuantity: { $gt: 0 } }],
    })
  }
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    filter.price = {
      $gt: Math.max(0, query.minPrice ?? 0),
      ...(query.maxPrice !== undefined ? { $lte: query.maxPrice } : {}),
    }
  }
  if (query.q) {
    const expression = new RegExp(escapeRegex(query.q.slice(0, 100)), 'i')
    and.push({
      $or: [
        { name: expression },
        { description: expression },
        { brand: expression },
        { model: expression },
        { storage: expression },
        { colour: expression },
        { category: expression },
        { tags: expression },
      ],
    })
  }
  if (and.length) filter.$and = and

  const sortBy: Sort =
    query.sort === 'oldest'
      ? { createdAt: 1 }
      : query.sort === 'price-asc'
        ? { price: 1, createdAt: -1 }
        : query.sort === 'price-desc'
          ? { price: -1, createdAt: -1 }
          : query.sort === 'popular'
            ? { soldCount: -1, createdAt: -1 }
            : { createdAt: -1 }

  const limit = Math.min(Math.max(query.limit ?? 12, 1), 100)
  const page = Math.max(query.page ?? 1, 1)
  const [items, total] = await Promise.all([
    products.find(filter).sort(sortBy).skip((page - 1) * limit).limit(limit).toArray(),
    products.countDocuments(filter),
  ])
  return {
    products: items.map((p) => toProductResponse(p)),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  }
}

/** Featured rule: admin-flagged products first, newest first; fall back to newest publishes. */
export async function getFeaturedProducts(limit = 4) {
  const products = await col<ProductDocument>('products')
  const featured = await products
    .find({ ...publishedFilter, isFeatured: true })
    .sort({ publishedAt: -1, createdAt: -1 })
    .limit(limit)
    .toArray()
  if (featured.length >= limit) return featured.map((p) => toProductResponse(p))
  const ids = featured.map((p) => p._id)
  const fill = await products
    .find({ ...publishedFilter, _id: { $nin: ids } })
    .sort({ soldCount: -1, createdAt: -1 })
    .limit(limit - featured.length)
    .toArray()
  return [...featured, ...fill].map((p) => toProductResponse(p))
}

/** New arrivals: most recently published in the last 30 days, else just the latest. */
export async function getNewArrivals(limit = 4) {
  const products = await col<ProductDocument>('products')
  const items = await products
    .find(publishedFilter)
    .sort({ publishedAt: -1, createdAt: -1 })
    .limit(limit)
    .toArray()
  return items.map((p) => toProductResponse(p))
}

/** Best sellers: only products that have actually sold; no fabricated rankings. */
export async function getBestSellers(limit = 4) {
  const products = await col<ProductDocument>('products')
  const items = await products
    .find({ ...publishedFilter, soldCount: { $gt: 0 } })
    .sort({ soldCount: -1 })
    .limit(limit)
    .toArray()
  return items.map((p) => toProductResponse(p))
}

export async function getDealProducts(limit = 8) {
  const products = await col<ProductDocument>('products')
  const items = await products
    .find({ ...publishedFilter, isOnSale: true, discountPrice: { $gt: 0 } })
    .sort({ updatedAt: -1 })
    .limit(limit)
    .toArray()
  return items.map((p) => toProductResponse(p))
}

export async function getProductBySlug(slugOrId: string): Promise<ProductResponse | null> {
  const products = await col<ProductDocument>('products')
  const product = ObjectId.isValid(slugOrId)
    ? await products.findOne({ _id: new ObjectId(slugOrId), ...publishedFilter })
    : await products.findOne({ slug: slugOrId, ...publishedFilter })
  return product ? toProductResponse(product) : null
}

export async function getRelatedProducts(product: ProductResponse, limit = 4) {
  const products = await col<ProductDocument>('products')
  const items = await products
    .find({
      ...publishedFilter,
      _id: { $ne: new ObjectId(product.id) },
      category: product.category,
    })
    .sort({ soldCount: -1, createdAt: -1 })
    .limit(limit)
    .toArray()
  return items.map((p) => toProductResponse(p))
}

/** Categories = admin-managed collection merged with categories found on published products. */
export async function getCategories() {
  const [managed, used] = await Promise.all([
    col<CategoryDocument>('categories').then((c) =>
      c.find({ active: true }).sort({ sortOrder: 1, name: 1 }).toArray(),
    ),
    col<ProductDocument>('products').then((p) => p.distinct('category', publishedFilter)),
  ])
  const counts = await col<ProductDocument>('products').then((p) =>
    p
      .aggregate<{ _id: string; count: number }>([
        { $match: publishedFilter },
        { $group: { _id: '$category', count: { $sum: 1 } } },
      ])
      .toArray(),
  )
  const countMap = new Map(counts.map((c) => [c._id, c.count]))
  const names = new Map<string, { name: string; slug: string; description: string }>()
  for (const c of managed) names.set(c.name, { name: c.name, slug: c.slug, description: c.description })
  for (const name of used) {
    if (typeof name === 'string' && name && !names.has(name)) {
      names.set(name, { name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), description: '' })
    }
  }
  return [...names.values()].map((c) => ({ ...c, count: countMap.get(c.name) || 0 }))
}
