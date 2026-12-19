import { adminGate } from '@/lib/auth'
import { errorResponse, json } from '@/lib/api'
import { getOverview } from '@/lib/admin-data'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const denied = await adminGate(request)
  if (denied) return denied
  try {
    return json(await getOverview(), { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
