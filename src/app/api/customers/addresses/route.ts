import { ObjectId } from 'mongodb'
import { ApiError, errorResponse, json, readJson } from '@/lib/api'
import { assertSameOrigin, requireUser } from '@/lib/auth'
import { col } from '@/lib/collections'
import { addressSchema, normalizePhone } from '@/lib/validation'
import type { AddressDocument } from '@/types/user'

export const runtime = 'nodejs'

const view = (a: AddressDocument) => ({
  id: a._id.toHexString(),
  label: a.label,
  recipientName: a.recipientName,
  phone: a.phone,
  line1: a.line1,
  city: a.city,
  state: a.state,
  instructions: a.instructions,
  isDefault: a.isDefault,
})

export async function GET() {
  try {
    const user = await requireUser()
    const addresses = await (await col<AddressDocument>('addresses'))
      .find({ userId: user._id })
      .sort({ isDefault: -1, createdAt: -1 })
      .toArray()
    return json({ addresses: addresses.map(view) })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    const user = await requireUser()
    const input = await readJson(request, addressSchema)
    const addresses = await col<AddressDocument>('addresses')
    if ((await addresses.countDocuments({ userId: user._id })) >= 10) {
      throw new ApiError(400, 'You can save up to 10 addresses')
    }
    const now = new Date()
    const isDefault = input.isDefault || (await addresses.countDocuments({ userId: user._id })) === 0
    if (isDefault) await addresses.updateMany({ userId: user._id }, { $set: { isDefault: false } })
    const doc: AddressDocument = {
      _id: new ObjectId(),
      userId: user._id,
      ...input,
      phone: normalizePhone(input.phone),
      isDefault,
      createdAt: now,
      updatedAt: now,
    }
    await addresses.insertOne(doc)
    return json({ address: view(doc) }, 201)
  } catch (error) {
    return errorResponse(error)
  }
}
