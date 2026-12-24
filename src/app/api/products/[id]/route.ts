import { revalidateCatalog } from '@/lib/cache'
import { adminGate } from '@/lib/auth'
import { getDb } from '@/lib/db'
import {
  createProductSlug,
  isProductPublishable,
  parseProductInput,
  toProductResponse,
  type ProductDocument,
} from '@/lib/products'
import { priceWithProfit } from '@/lib/pricing'
import { readVendorPriceOptions, withPriceList, withoutPriceList } from '@/lib/product-text'
import { ensurePublishingIndexes } from '@/lib/publishing-db'
import { ObjectId } from 'mongodb'

export const runtime = 'nodejs'

type RouteContext = { params: Promise<{ id: string }> }

async function findProduct(id: string) {
  await ensurePublishingIndexes()
  const collection = (await getDb()).collection<ProductDocument>('products')
  const product = ObjectId.isValid(id)
    ? await collection.findOne({ _id: new ObjectId(id) })
    : await collection.findOne({ slug: id })
  return product ? { collection, product } : { collection, product: null }
}

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params
  try {
    const result = await findProduct(id)
    if (
      !result?.product ||
      result.product.status !== 'published' ||
      !isProductPublishable(result.product)
    ) {
      return Response.json({ error: 'Product not found' }, { status: 404 })
    }
    return Response.json({ product: toProductResponse(result.product) })
  } catch (error) {
    console.error('Failed to load product:', error)
    return Response.json({ error: 'Unable to load product' }, { status: 500 })
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const unauthorized = await adminGate(request)
  if (unauthorized) return unauthorized

  const { id } = await context.params
  if (!ObjectId.isValid(id)) {
    return Response.json({ error: 'Invalid product ID' }, { status: 400 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Request body must be valid JSON' }, { status: 400 })
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return Response.json({ error: 'Request body must be a JSON object' }, { status: 400 })
  }

  const changes = body as Record<string, unknown>
  if ('status' in changes || 'source' in changes) {
    return Response.json(
      { error: 'Use the dedicated publishing endpoints to change product status' },
      { status: 400 },
    )
  }

  try {
    const result = await findProduct(id)
    if (!result?.product) {
      return Response.json({ error: 'Product not found' }, { status: 404 })
    }

    const parsed = parseProductInput({
      ...result.product,
      ...changes,
      status: result.product.status || 'draft',
      source: result.product.source || 'manual',
    })
    if ('error' in parsed) {
      return Response.json({ error: parsed.error }, { status: 400 })
    }

    // The description lists a price for each storage size: keep it in step.
    const { vendorPrice, profitPercent, description } = parsed.data
    let vendorPriceOptions = readVendorPriceOptions(result.product)
    if (withoutPriceList(description) === description.trim()) {
      vendorPriceOptions = []
    } else if (
      typeof vendorPrice === 'number' &&
      vendorPriceOptions.length > 1 &&
      (vendorPrice !== result.product.vendorPrice ||
        profitPercent !== (result.product.profitPercent ?? null))
    ) {
      vendorPriceOptions = vendorPriceOptions.map((option, index) =>
        index === 0 ? { ...option, price: vendorPrice } : option,
      )
      parsed.data.description = withPriceList(
        description,
        vendorPriceOptions,
        priceWithProfit(vendorPrice, profitPercent).percent,
      )
    }

    const updatedAt = new Date()
    const slug = createProductSlug(parsed.data.name, result.product._id)
    await result.collection.updateOne(
      { _id: result.product._id },
      { $set: { ...parsed.data, ...(typeof vendorPrice === 'number' ? { vendorPriceOptions } : {}), slug, updatedAt } },
    )

    revalidateCatalog(slug)
    return Response.json({
      product: toProductResponse({
        ...parsed.data,
        slug,
        _id: result.product._id,
        createdAt: result.product.createdAt,
        updatedAt,
      }),
    })
  } catch (error) {
    console.error('Failed to update product:', error)
    return Response.json({ error: 'Unable to update product' }, { status: 500 })
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const unauthorized = await adminGate(request)
  if (unauthorized) return unauthorized

  const { id } = await context.params
  if (!ObjectId.isValid(id)) {
    return Response.json({ error: 'Invalid product ID' }, { status: 400 })
  }

  try {
    const result = await findProduct(id)
    if (!result?.product) {
      return Response.json({ error: 'Product not found' }, { status: 404 })
    }

    await result.collection.deleteOne({ _id: result.product._id })
    revalidateCatalog(result.product.slug)
    return Response.json({ success: true })
  } catch (error) {
    console.error('Failed to delete product:', error)
    return Response.json({ error: 'Unable to delete product' }, { status: 500 })
  }
}
