import { z } from 'zod'
import { formatNaira } from '@/lib/catalog'

const text = (label: string, maximum: number) => z.string().trim().max(maximum, `${label} is too long`)

export const priceListSchema = z
  .array(
    z.object({
      /** The filter button this section belongs to. */
      brand: text('A brand', 40).min(1, 'Every section needs a brand'),
      title: text('A section title', 80).min(1, 'Every section needs a title'),
      note: text('A section note', 160),
      items: z
        .array(
          z.object({
            name: text('An item name', 120).min(1, 'Every item needs a name'),
            /** Whole naira. null shows "Ask for price". */
            price: z.number().int('Prices must be whole naira').min(1, 'Prices must be above zero').max(100_000_000, 'That price is too high').nullable(),
            /** True when the price is only where this kind of item starts. */
            andAbove: z.boolean(),
            note: text('An item note', 80),
          }),
        )
        .max(200, 'A section can have up to 200 items'),
    }),
  )
  .max(50, 'The list can have up to 50 sections')

export type PriceList = z.infer<typeof priceListSchema>
export type PriceListSection = PriceList[number]
export type PriceListItem = PriceListSection['items'][number]

export function describePrice(item: PriceListItem) {
  if (item.price === null) return 'Ask for price'
  return `${formatNaira(item.price)}${item.andAbove ? ' and above' : ''}`
}

/** "A05" alone means little in a chat, so the brand goes in front when the name lacks it. */
export function fullItemName(section: Pick<PriceListSection, 'brand' | 'title'>, item: Pick<PriceListItem, 'name'>) {
  if (section.brand === 'Laptops' || item.name.toLowerCase().startsWith(section.brand.toLowerCase())) return item.name
  return `${section.brand} ${item.name}`
}

const words = (value: string) => value.toLowerCase().match(/[a-z0-9+]+/g) ?? []

/** Keeps the items that contain every searched word, and drops sections left empty. */
export function searchPriceList(sections: PriceList, query: string, brand = '') {
  const wanted = words(query)
  return sections
    .filter((section) => !brand || section.brand === brand)
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => {
        const own = words(`${section.brand} ${section.title} ${item.name} ${item.note}`)
        return wanted.every((word) => own.some((part) => part.startsWith(word)))
      }),
    }))
    .filter((section) => section.items.length > 0)
}
