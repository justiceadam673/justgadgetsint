import { ObjectId } from 'mongodb'
import { z } from 'zod'
import { ApiError, errorResponse, json, readJson } from '@/lib/api'
import { requireAdmin, adminGate } from '@/lib/auth'
import { col } from '@/lib/collections'
import { adjustStock } from '@/lib/inventory'
import { revalidateCatalog } from '@/lib/cache'
import type { ProductDocument } from '@/lib/products'
import { objectIdString } from '@/lib/validation'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const denied = await adminGate(request)
  if (denied) return denied
  try {
    const url = new URL(request.url)
    const onlyLow = url.searchParams.get('low') === '1'
    const filter = onlyLow
      ? { trackInventory: true, $expr: { $lte: ['$stockQuantity', { $ifNull: ['$lowStockThreshold', 3] }] } }
      : {}
    const products = await (await col<ProductDocument>('products'))
      .find(filter as never, { projection: { name: 1, sku: 1, status: 1, trackInventory: 1, stockQuantity: 1, lowStockThreshold: 1, availability: 1, soldCount: 1 } })
      .sort({ name: 1 })
      .limit(300)
      .toArray()
    return json({
      products: products.map((p) => ({
        id: p._id.toHexString(),
        name: p.name,
        sku: p.sku || '',
        status: p.status,
        trackInventory: p.trackInventory === true,
        stockQuantity: p.stockQuantity ?? 0,
        lowStockThreshold: p.lowStockThreshold ?? 3,
        availability: p.availability ?? 'in_stock',
        soldCount: p.soldCount ?? 0,
      })),
    })
  } catch (error) {
    return errorResponse(error)
  }
}

const schema = z.object({
  productId: objectIdString,
  set: z.number().int().min(0).max(1_000_000).optional(),
  delta: z.number().int().min(-1_000_000).max(1_000_000).optional(),
  trackInventory: z.boolean().optional(),
  lowStockThreshold: z.number().int().min(0).max(10_000).optional(),
  reason: z.string().trim().max(200).default('Manual adjustment'),
})

export async function POST(request: Request) {
  try {
    const { user } = await requireAdmin(request)
    const input = await readJson(request, schema)
    const productId = new ObjectId(input.productId)
    const products = await col<ProductDocument>('products')
    if (input.trackInventory !== undefined || input.lowStockThreshold !== undefined) {
      await products.updateOne(
        { _id: productId },
        { $set: {
            ...(input.trackInventory !== undefined ? { trackInventory: input.trackInventory } : {}),
            ...(input.lowStockThreshold !== undefined ? { lowStockThreshold: input.lowStockThreshold } : {}),
            updatedAt: new Date(),
        } },
      )
    }
    let stock: number | undefined
    if (input.set !== undefined || input.delta !== undefined) {
      stock = await adjustStock(productId, { set: input.set, delta: input.delta }, user ? `admin:${user.email}` : 'admin', input.reason)
    }
    if (input.set === undefined && input.delta === undefined && input.trackInventory === undefined && input.lowStockThreshold === undefined) {
      throw new ApiError(400, 'Nothing to update')
    }
    revalidateCatalog()
    return json({ success: true, stockQuantity: stock })
  } catch (error) {
    return errorResponse(error)
  }
}
