import { errorResponse, json, ApiError } from '@/lib/api'
import { getSessionUser } from '@/lib/auth'
import { customerOrderView, listOrdersForUser } from '@/lib/orders'

export const runtime = 'nodejs'

export async function GET() {
  try {
    const user = await getSessionUser()
    if (!user) throw new ApiError(401, 'Please sign in to view your orders')
    const orders = await listOrdersForUser(user._id)
    return json({ orders: orders.map(customerOrderView) }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
