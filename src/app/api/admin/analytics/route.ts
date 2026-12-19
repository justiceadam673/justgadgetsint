import { adminGate } from '@/lib/auth'
import { errorResponse, json } from '@/lib/api'
import { getAnalytics } from '@/lib/admin-data'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const denied = await adminGate(request)
  if (denied) return denied
  try {
    const days = Number(new URL(request.url).searchParams.get('days') || 30)
    if (![7, 30, 90, 365].includes(days)) return json({ error: 'days must be 7, 30, 90 or 365' }, 400)
    return json(await getAnalytics(days), { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
