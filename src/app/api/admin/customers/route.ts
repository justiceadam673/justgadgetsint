import type { Filter } from 'mongodb'
import { adminGate } from '@/lib/auth'
import { errorResponse, json } from '@/lib/api'
import { col } from '@/lib/collections'
import { escapeRegex } from '@/lib/admin-data'
import type { OrderDocument } from '@/types/order'
import type { UserDocument } from '@/types/user'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const denied = await adminGate(request)
  if (denied) return denied
  try {
    const url = new URL(request.url)
    const q = (url.searchParams.get('q') || '').trim().slice(0, 100)
    const page = Math.max(1, Number(url.searchParams.get('page') || 1) || 1)
    const limit = 25
    const filter: Filter<UserDocument> = {}
    if (q) {
      const re = new RegExp(escapeRegex(q), 'i')
      filter.$or = [{ name: re }, { email: re }, { phone: re }]
    }
    const users = await col<UserDocument>('users')
    const [items, total] = await Promise.all([
      users.find(filter, { projection: { passwordHash: 0 } }).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).toArray(),
      users.countDocuments(filter),
    ])
    const stats = await (await col<OrderDocument>('orders'))
      .aggregate<{ _id: unknown; orders: number; spent: number }>([
        { $match: { userId: { $in: items.map((u) => u._id) } } },
        { $group: { _id: '$userId', orders: { $sum: 1 }, spent: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'PAID'] }, '$total', 0] } } } },
      ])
      .toArray()
    const byUser = new Map(stats.map((s) => [String(s._id), s]))
    return json({
      customers: items.map((u) => ({
        id: u._id.toHexString(),
        name: u.name,
        email: u.email,
        phone: u.phone,
        role: u.role,
        status: u.status,
        orders: byUser.get(u._id.toHexString())?.orders ?? 0,
        totalSpent: byUser.get(u._id.toHexString())?.spent ?? 0,
        createdAt: u.createdAt.toISOString(),
        lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
      })),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    })
  } catch (error) {
    return errorResponse(error)
  }
}
