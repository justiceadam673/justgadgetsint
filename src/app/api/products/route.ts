import { authorizeAdmin } from '@/lib/admin-auth'
import { getDb } from '@/lib/db'
import {
  createProductSlug,
  parseProductInput,
  toProductResponse,
  type ProductDocument,
} from '@/lib/products'
import { ensurePublishingIndexes } from '@/lib/publishing-db'
import { ObjectId, type Filter, type Sort } from 'mongodb'

export const runtime = 'nodejs'

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export async function GET(request: Request) {
  const url = new URL(request.url)
  const search = url.searchParams.get('q')?.trim()
  const category = url.searchParams.get('category')?.trim()
  const sort = url.searchParams.get('sort') || 'newest'
  const requestedLimit = Number(url.searchParams.get('limit') || 20)
  const requestedPage = Number(url.searchParams.get('page') || 1)

  if (
    !Number.isInteger(requestedLimit) ||
    requestedLimit < 1 ||
    requestedLimit > 100 ||
    !Number.isInteger(requestedPage) ||
    requestedPage < 1 ||
    requestedPage > 10_000 ||
    (search && search.length > 100) ||
    (category && category.length > 100) ||
    !['newest', 'oldest', 'price-asc', 'price-desc'].includes(sort)
  ) {
    return Response.json({ error: 'Invalid query parameters' }, { status: 400 })
  }

  const filter: Filter<ProductDocument> = {
    status: 'published',
    price: { $gt: 0 },
  }
  if (category) filter.category = category
  if (search) {
    const expression = new RegExp(escapeRegex(search), 'i')
    filter.$or = [
      { name: expression },
      { description: expression },
      { brand: expression },
      { storage: expression },
      { colour: expression },
      { category: expression },
      { tags: expression },
    ]
  }

  const sortBy: Sort =
    sort === 'oldest'
      ? { createdAt: 1 as const }
      : sort === 'price-asc'
        ? { price: 1 as const, createdAt: -1 as const }
        : sort === 'price-desc'
          ? { price: -1 as const, createdAt: -1 as const }
          : { createdAt: -1 as const }

  try {
    await ensurePublishingIndexes()
    const collection = (await getDb()).collection<ProductDocument>('products')
    const [products, total] = await Promise.all([
      collection
        .find(filter)
        .sort(sortBy)
        .skip((requestedPage - 1) * requestedLimit)
        .limit(requestedLimit)
        .toArray(),
      collection.countDocuments(filter),
    ])
    const categories = await collection.distinct('category', {
      status: 'published',
      price: { $gt: 0 },
    })

    return Response.json({
      products: products.map((product) => toProductResponse(product)),
      categories: categories.filter(
        (category): category is string =>
          typeof category === 'string' && category.length > 0,
      ).sort((left, right) => left.localeCompare(right)),
      pagination: {
        page: requestedPage,
        limit: requestedLimit,
        total,
        pages: Math.ceil(total / requestedLimit),
      },
    })
  } catch (error) {
    console.error('Failed to list products:', error)
    return Response.json({ error: 'Unable to load products' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const unauthorized = authorizeAdmin(request)
  if (unauthorized) return unauthorized

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Request body must be valid JSON' }, { status: 400 })
  }

  const parsed = parseProductInput(body)
  if ('error' in parsed) {
    return Response.json({ error: parsed.error }, { status: 400 })
  }

  try {
    await ensurePublishingIndexes()
    const now = new Date()
    const id = new ObjectId()
    const product: ProductDocument = {
      ...parsed.data,
      _id: id,
      slug: createProductSlug(parsed.data.name, id),
      status: 'draft',
      source: 'manual',
      createdAt: now,
      updatedAt: now,
    }

    await (await getDb())
      .collection<ProductDocument>('products')
      .insertOne(product)

    return Response.json(
      { product: toProductResponse(product) },
      { status: 201 },
    )
  } catch (error) {
    console.error('Failed to create product:', error)
    return Response.json({ error: 'Unable to create product' }, { status: 500 })
  }
}
