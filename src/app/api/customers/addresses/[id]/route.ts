import { ObjectId } from 'mongodb'
import { ApiError, errorResponse, json, readJson } from '@/lib/api'
import { assertSameOrigin, requireUser } from '@/lib/auth'
import { col } from '@/lib/collections'
import { addressSchema, normalizePhone } from '@/lib/validation'
import type { AddressDocument } from '@/types/user'

export const runtime = 'nodejs'
type Ctx = { params: Promise<{ id: string }> }

async function ownedFilter(id: string) {
  if (!ObjectId.isValid(id)) throw new ApiError(404, 'Address not found')
  const user = await requireUser()
  // userId in the filter is the authorization check: other customers' ids never match.
  return { _id: new ObjectId(id), userId: user._id }
}

export async function PUT(request: Request, ctx: Ctx) {
  try {
    assertSameOrigin(request)
    const filter = await ownedFilter((await ctx.params).id)
    const input = await readJson(request, addressSchema)
    const addresses = await col<AddressDocument>('addresses')
    if (input.isDefault) await addresses.updateMany({ userId: filter.userId }, { $set: { isDefault: false } })
    const updated = await addresses.findOneAndUpdate(
      filter,
      { $set: { ...input, phone: normalizePhone(input.phone), updatedAt: new Date() } },
      { returnDocument: 'after' },
    )
    if (!updated) throw new ApiError(404, 'Address not found')
    return json({ success: true })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function DELETE(request: Request, ctx: Ctx) {
  try {
    assertSameOrigin(request)
    const filter = await ownedFilter((await ctx.params).id)
    const result = await (await col<AddressDocument>('addresses')).deleteOne(filter)
    if (!result.deletedCount) throw new ApiError(404, 'Address not found')
    return json({ success: true })
  } catch (error) {
    return errorResponse(error)
  }
}
