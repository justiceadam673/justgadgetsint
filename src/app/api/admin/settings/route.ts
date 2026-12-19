import { z } from 'zod'
import { errorResponse, json, readJson } from '@/lib/api'
import { adminGate } from '@/lib/auth'
import { getSettings, saveSettings } from '@/lib/settings'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const denied = await adminGate(request)
  if (denied) return denied
  try {
    return json({ settings: await getSettings() })
  } catch (error) {
    return errorResponse(error)
  }
}

const schema = z.object({
  storeName: z.string().trim().min(1).max(80),
  supportWhatsApp: z.string().trim().max(30),
  supportEmail: z.string().trim().max(120),
  defaultDeliveryFee: z.number().int().min(0).max(1_000_000),
  stateDeliveryFees: z.record(z.string().max(60), z.number().int().min(0).max(1_000_000)),
  freeDeliveryThreshold: z.number().int().min(0).nullable(),
  reservationMinutes: z.number().int().min(5).max(240),
})

export async function PUT(request: Request) {
  const denied = await adminGate(request)
  if (denied) return denied
  try {
    await saveSettings(await readJson(request, schema))
    return json({ settings: await getSettings() })
  } catch (error) {
    return errorResponse(error)
  }
}
