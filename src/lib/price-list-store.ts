import { startingPriceList } from '@/data/price-list'
import { col } from '@/lib/collections'
import type { PriceList } from '@/lib/price-list'

type PriceListDocument = { key: string; value: PriceList; updatedAt: Date }
const key = 'price-list'

/** Throws when the database is down, so old prices are never shown as current ones. */
export async function getPriceList(): Promise<{ sections: PriceList; updatedAt: Date | null }> {
  const saved = await (await col<PriceListDocument>('settings')).findOne({ key })
  return { sections: saved?.value ?? startingPriceList, updatedAt: saved?.updatedAt ?? null }
}

export async function savePriceList(value: PriceList) {
  await (await col<PriceListDocument>('settings')).updateOne({ key }, { $set: { value, updatedAt: new Date() } }, { upsert: true })
}
