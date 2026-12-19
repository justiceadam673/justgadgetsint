import { ObjectId } from 'mongodb'
import { ApiError, errorResponse, json, readJson } from '@/lib/api'
import { adminGate } from '@/lib/auth'
import { col } from '@/lib/collections'
import { revalidateCatalog } from '@/lib/cache'
import { slugifyProductName } from '@/lib/products'
import { categorySchema } from '@/lib/validation'
import type { CategoryDocument } from '@/types/product'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const denied = await adminGate(request)
  if (denied) return denied
  try {
    const categories = await (await col<CategoryDocument>('categories')).find({}).sort({ sortOrder: 1, name: 1 }).toArray()
    return json({ categories: categories.map((c) => ({ id: c._id.toHexString(), name: c.name, slug: c.slug, description: c.description, sortOrder: c.sortOrder, active: c.active })) })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST(request: Request) {
  const denied = await adminGate(request)
  if (denied) return denied
  try {
    const input = await readJson(request, categorySchema)
    const now = new Date()
    try {
      await (await col<CategoryDocument>('categories')).insertOne({ _id: new ObjectId(), ...input, slug: slugifyProductName(input.name), createdAt: now, updatedAt: now })
    } catch (error) {
      if ((error as { code?: number }).code === 11000) throw new ApiError(409, 'A category with that name already exists')
      throw error
    }
    revalidateCatalog()
    return json({ success: true }, 201)
  } catch (error) {
    return errorResponse(error)
  }
}
