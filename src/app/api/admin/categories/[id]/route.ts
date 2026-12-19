import { ObjectId } from 'mongodb'
import { ApiError, errorResponse, json, readJson } from '@/lib/api'
import { adminGate } from '@/lib/auth'
import { col } from '@/lib/collections'
import { revalidateCatalog } from '@/lib/cache'
import { slugifyProductName, type ProductDocument } from '@/lib/products'
import { categorySchema } from '@/lib/validation'
import type { CategoryDocument } from '@/types/product'

export const runtime = 'nodejs'
type Ctx = { params: Promise<{ id: string }> }

export async function PUT(request: Request, ctx: Ctx) {
  const denied = await adminGate(request)
  if (denied) return denied
  try {
    const { id } = await ctx.params
    if (!ObjectId.isValid(id)) throw new ApiError(404, 'Category not found')
    const input = await readJson(request, categorySchema)
    const categories = await col<CategoryDocument>('categories')
    const existing = await categories.findOne({ _id: new ObjectId(id) })
    if (!existing) throw new ApiError(404, 'Category not found')
    await categories.updateOne({ _id: existing._id }, { $set: { ...input, slug: slugifyProductName(input.name), updatedAt: new Date() } })
    // Renaming keeps products attached to the category.
    if (existing.name !== input.name) {
      await (await col<ProductDocument>('products')).updateMany({ category: existing.name }, { $set: { category: input.name } })
    }
    revalidateCatalog()
    return json({ success: true })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function DELETE(request: Request, ctx: Ctx) {
  const denied = await adminGate(request)
  if (denied) return denied
  try {
    const { id } = await ctx.params
    if (!ObjectId.isValid(id)) throw new ApiError(404, 'Category not found')
    const categories = await col<CategoryDocument>('categories')
    const existing = await categories.findOne({ _id: new ObjectId(id) })
    if (!existing) throw new ApiError(404, 'Category not found')
    const used = await (await col<ProductDocument>('products')).countDocuments({ category: existing.name })
    if (used > 0) throw new ApiError(409, `${used} product(s) still use this category. Move them first, or deactivate it instead.`)
    await categories.deleteOne({ _id: existing._id })
    revalidateCatalog()
    return json({ success: true })
  } catch (error) {
    return errorResponse(error)
  }
}
