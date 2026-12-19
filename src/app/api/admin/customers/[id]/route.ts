import { ObjectId } from 'mongodb'
import { z } from 'zod'
import { ApiError, errorResponse, json, readJson } from '@/lib/api'
import { destroyAllSessions, requireAdmin } from '@/lib/auth'
import { col } from '@/lib/collections'
import type { OrderDocument } from '@/types/order'
import type { UserDocument } from '@/types/user'

export const runtime = 'nodejs'
type Ctx = { params: Promise<{ id: string }> }

async function find(id: string) {
  if (!ObjectId.isValid(id)) throw new ApiError(404, 'Customer not found')
  const user = await (await col<UserDocument>('users')).findOne({ _id: new ObjectId(id) }, { projection: { passwordHash: 0 } })
  if (!user) throw new ApiError(404, 'Customer not found')
  return user
}

export async function GET(request: Request, ctx: Ctx) {
  try {
    await requireAdmin(request)
    const user = await find((await ctx.params).id)
    const orders = await (await col<OrderDocument>('orders')).find({ userId: user._id }).sort({ createdAt: -1 }).limit(50).toArray()
    return json({
      customer: { id: user._id.toHexString(), name: user.name, email: user.email, phone: user.phone, role: user.role, status: user.status, createdAt: user.createdAt.toISOString() },
      orders: orders.map((o) => ({ id: o._id.toHexString(), orderNumber: o.orderNumber, total: o.total, status: o.status, paymentStatus: o.paymentStatus, createdAt: o.createdAt.toISOString() })),
    })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function PATCH(request: Request, ctx: Ctx) {
  try {
    const { user: actingUser, via } = await requireAdmin(request)
    const target = await find((await ctx.params).id)
    const input = await readJson(
      request,
      z.object({ status: z.enum(['active', 'suspended']).optional(), role: z.enum(['CUSTOMER', 'ADMIN']).optional() }),
    )
    if (actingUser && actingUser._id.equals(target._id)) {
      throw new ApiError(400, 'You cannot change your own account here')
    }
    // Granting/removing admin rights is reserved for the owner admin-password session.
    if (input.role && via !== 'admin-session') {
      throw new ApiError(403, 'Only the owner admin session can change roles')
    }
    const set: Partial<UserDocument> = { updatedAt: new Date() }
    if (input.status) set.status = input.status
    if (input.role) set.role = input.role
    await (await col<UserDocument>('users')).updateOne({ _id: target._id }, { $set: set })
    if (input.status === 'suspended' || input.role) await destroyAllSessions(target._id)
    return json({ success: true })
  } catch (error) {
    return errorResponse(error)
  }
}
