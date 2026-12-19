import { col } from '@/lib/collections'

export interface StoreSettings {
  storeName: string
  supportWhatsApp: string
  supportEmail: string
  /** Flat delivery fee in NGN. Zero until the administrator configures it. */
  defaultDeliveryFee: number
  /** Optional per-state overrides, e.g. { "Lagos": 3000 } */
  stateDeliveryFees: Record<string, number>
  /** Orders at or above this subtotal ship free. null = never. */
  freeDeliveryThreshold: number | null
  reservationMinutes: number
}

export const defaultSettings: StoreSettings = {
  storeName: 'JUSTGadget',
  supportWhatsApp: '',
  supportEmail: '',
  defaultDeliveryFee: 0,
  stateDeliveryFees: {},
  freeDeliveryThreshold: null,
  reservationMinutes: 30,
}

export async function getSettings(): Promise<StoreSettings> {
  const doc = await (await col<{ key: string; value: Partial<StoreSettings> }>('settings')).findOne({ key: 'store' })
  return { ...defaultSettings, ...(doc?.value ?? {}) }
}

export async function saveSettings(value: Partial<StoreSettings>) {
  await (await col<{ key: string; value: Partial<StoreSettings>; updatedAt: Date }>('settings')).updateOne(
    { key: 'store' },
    { $set: { value: { ...(await getSettings()), ...value }, updatedAt: new Date() } },
    { upsert: true },
  )
}

export function computeDeliveryFee(settings: StoreSettings, state: string, subtotal: number) {
  if (settings.freeDeliveryThreshold !== null && subtotal >= settings.freeDeliveryThreshold) return 0
  const match = Object.entries(settings.stateDeliveryFees).find(
    ([name]) => name.trim().toLowerCase() === state.trim().toLowerCase(),
  )
  return match ? match[1] : settings.defaultDeliveryFee
}
