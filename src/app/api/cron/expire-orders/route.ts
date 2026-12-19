import { createHash, timingSafeEqual } from 'node:crypto'
import { expireUnpaidOrders } from '@/lib/order-expiry'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const expected = process.env.CRON_SECRET
  const provided = request.headers.get('authorization')?.replace(/^Bearer /, '') || ''
  const digest = (v: string) => createHash('sha256').update(v).digest()
  if (!expected || !timingSafeEqual(digest(expected), digest(provided))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return Response.json(await expireUnpaidOrders())
}
