import { authorizeAdmin } from '@/lib/admin-auth'
import { getDb } from '@/lib/db'
import { productStatuses, toProductResponse, type ProductDocument } from '@/lib/products'
import { ensurePublishingIndexes } from '@/lib/publishing-db'
import type { Filter } from 'mongodb'

export const runtime = 'nodejs'

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export async function GET(request: Request) {
  const unauthorized = authorizeAdmin(request)
  if (unauthorized) return unauthorized

  const url = new URL(request.url)
  const status = url.searchParams.get('status') || 'all'
  const source = url.searchParams.get('source') || 'all'
  const search = url.searchParams.get('q')?.trim() || ''
  const requestedLimit = Number(url.searchParams.get('limit') || 100)
  const requestedPage = Number(url.searchParams.get('page') || 1)

  if (
    (status !== 'all' && !productStatuses.includes(status as (typeof productStatuses)[number])) ||
    (source !== 'all' && source !== 'manual' && source !== 'whatsapp') ||
    search.length > 100 ||
    !Number.isInteger(requestedLimit) ||
    requestedLimit < 1 ||
    requestedLimit > 100 ||
    !Number.isInteger(requestedPage) ||
    requestedPage < 1
  ) {
    return Response.json({ error: 'Invalid query parameters' }, { status: 400 })
  }

  const filter: Filter<ProductDocument> = {}
  if (status !== 'all') filter.status = status as ProductDocument['status']
  if (source !== 'all') filter.source = source
  if (search) {
    const expression = new RegExp(escapeRegex(search), 'i')
    filter.$or = [
      { name: expression },
      { description: expression },
      { category: expression },
      { brand: expression },
      { sku: expression },
      { tags: expression },
      { whatsappSender: expression },
    ]
  }

  try {
    await ensurePublishingIndexes()
    const products = (await getDb()).collection<ProductDocument>('products')
    const [items, total] = await Promise.all([
      products
        .find(filter)
        .sort({ updatedAt: -1 })
        .skip((requestedPage - 1) * requestedLimit)
        .limit(requestedLimit)
        .toArray(),
      products.countDocuments(filter),
    ])
    return Response.json({
      products: items.map((product) => toProductResponse(product, true)),
      pagination: {
        page: requestedPage,
        limit: requestedLimit,
        total,
        pages: Math.ceil(total / requestedLimit),
      },
    })
  } catch (error) {
    console.error('Failed to load admin products:', error)
    return Response.json({ error: 'Unable to load products' }, { status: 500 })
  }
}
