import { errorResponse, json, readJson } from '@/lib/api'
import { assertSameOrigin, requireUser, toPublicUser } from '@/lib/auth'
import { col } from '@/lib/collections'
import { normalizePhone, profileSchema } from '@/lib/validation'
import type { UserDocument } from '@/types/user'

export const runtime = 'nodejs'

export async function GET() {
  try {
    return json({ user: toPublicUser(await requireUser()) })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request)
    const user = await requireUser()
    const input = await readJson(request, profileSchema)
    // Role, email and status are deliberately not updatable here.
    const updated = await (await col<UserDocument>('users')).findOneAndUpdate(
      { _id: user._id },
      { $set: { name: input.name, phone: input.phone ? normalizePhone(input.phone) : '', updatedAt: new Date() } },
      { returnDocument: 'after' },
    )
    return json({ user: toPublicUser(updated!) })
  } catch (error) {
    return errorResponse(error)
  }
}
