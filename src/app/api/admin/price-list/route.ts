import { errorResponse, json, readJson } from '@/lib/api'
import { adminGate } from '@/lib/auth'
import { priceListSchema } from '@/lib/price-list'
import { getPriceList, savePriceList } from '@/lib/price-list-store'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const denied = await adminGate(request)
  if (denied) return denied
  try {
    return json(await getPriceList())
  } catch (error) {
    return errorResponse(error)
  }
}

export async function PUT(request: Request) {
  const denied = await adminGate(request)
  if (denied) return denied
  try {
    await savePriceList(await readJson(request, priceListSchema))
    return json(await getPriceList())
  } catch (error) {
    return errorResponse(error)
  }
}
