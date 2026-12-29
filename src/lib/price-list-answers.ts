import { formatNaira } from '@/lib/catalog'
import { deviceWords, repeatFamily, variantWords } from '@/lib/devices'
import { describePrice, fullItemName, type PriceList, type PriceListItem, type PriceListSection } from '@/lib/price-list'

/** Finds price list items for the assistant. Only selling prices exist in the list. */
export interface PricedRow {
  section: PriceListSection
  item: PriceListItem
}

const maximumRows = 12
/** Makers and network words that shoppers leave out or add freely. */
const optionalWords = new Set('samsung galaxy tecno infinix google xiaomi z 5g 4g'.split(' '))
const furtherVariants = new Set('slim hd'.split(' '))
const plainLaptopWords = new Set('laptop laptops touch range dedicated with'.split(' '))

const isLaptops = (section: PriceListSection) => /laptop/i.test(section.brand)
const modelWords = (value: string) => deviceWords(value).filter((word) => !optionalWords.has(word))
const singular = (word: string) => (word.length > 3 ? word.replace(/s$/, '') : word)
const allRows = (list: PriceList): PricedRow[] => list.flatMap((section) => section.items.map((item) => ({ section, item })))

function namesModel(words: string[], model: string[]) {
  if (!model.length || !model.some((word) => /\d/.test(word) || word.length > 3)) return false
  return words.some((_, start) => {
    if (!model.every((word, i) => words[start + i] === word)) return false
    // "iPhone 13 Pro" must not be answered with the price of an iPhone 13.
    const next = words[start + model.length]
    return !variantWords.has(next) && !furtherVariants.has(next)
  })
}

/** The items for the models named in a message, such as "iPhone 13 128GB". */
export function findPricedModels(message: string, list: PriceList): PricedRow[] {
  const all = repeatFamily(deviceWords(message))
  const words = all.filter((word) => !optionalWords.has(word))
  const makers = new Set(list.filter((section) => !isLaptops(section)).map((section) => section.brand.toLowerCase().split(' ')[0]))
  const namedMakers = all.filter((word) => makers.has(word) || otherMakers.has(word))

  let rows = allRows(list).filter(({ section, item }) => {
    if (isLaptops(section)) return false
    // "Oppo A57" is not a Samsung A57.
    if (namedMakers.length && !namedMakers.includes(section.brand.toLowerCase().split(' ')[0]) && !namedMakers.includes(deviceWords(item.name)[0])) return false
    return namesModel(words, modelWords(item.name.split('(')[0]))
  })

  if (!rows.length) {
    const scored = allRows(list)
      .filter(({ section }) => isLaptops(section))
      .map((row) => {
        const own = deviceWords(row.item.name).filter((word) => (word.length > 4 && !plainLaptopWords.has(word)) || /^i\d$/.test(word))
        return { row, score: own.filter((word) => all.some((asked) => singular(asked) === singular(word))).length }
      })
    const best = Math.max(0, ...scored.map(({ score }) => score))
    rows = best ? scored.filter(({ score }) => score === best).map(({ row }) => row) : []
  }

  const sizes = [...message.matchAll(/\b(\d+)\s*(gb|tb)\b/gi)].map((match) => `${match[1]}${match[2]}`.toLowerCase())
  const narrow = (test: (row: PricedRow) => boolean) => {
    const some = rows.filter(test)
    if (some.length) rows = some
  }
  for (const size of sizes) narrow(({ item }) => new RegExp(`\\b${size}\\b`, 'i').test(item.name))
  if (all.includes('5g')) narrow(({ item }) => /\b5g\b/i.test(item.name))
  return rows
}

const otherMakers = new Set('apple oppo vivo itel nokia realme oneplus huawei honor motorola sony gionee umidigi blackview poco nothing'.split(' '))

/** The items of the kinds a message talks about, such as "Samsung phones" or "laptops". */
function rowsOfKind(message: string, list: PriceList) {
  const words = new Set(deviceWords(message).map(singular))
  const has = (...options: string[]) => options.some((word) => words.has(word))
  const byBrand = list.filter((section) => section.brand.toLowerCase().split(' ').some((word) => has(singular(word))))
  if (byBrand.length) return { named: true, rows: allRows(byBrand) }
  if (has('tablet', 'tab')) return { named: true, rows: allRows(list.filter((section) => /tablet/i.test(section.title))) }
  if (has('phone', 'smartphone', 'android')) {
    return {
      named: true,
      rows: allRows(list.filter((section) => !isLaptops(section) && !/tablet/i.test(section.title) && !(words.has('android') && section.brand === 'iPhone'))),
    }
  }
  return { named: false, rows: allRows(list) }
}

function range(rows: PricedRow[]) {
  const prices = rows.map(({ item }) => item.price).filter((price) => price !== null)
  if (!prices.length) return ''
  const low = Math.min(...prices)
  const high = Math.max(...prices)
  return low === high ? formatNaira(low) : `${formatNaira(low)} to ${formatNaira(high)}`
}

/** Items under the section they belong to, because the same model can be new in one and used in another. */
export function describeRows(rows: PricedRow[]) {
  const shown = rows.slice(0, maximumRows)
  const sections = [...new Set(shown.map(({ section }) => section))]
  const text = sections
    .map((section) => {
      const lines = shown
        .filter((row) => row.section === section)
        .map(({ item }) => `- ${fullItemName(section, item)}: ${describePrice(item)}${item.note ? ` (${item.note})` : ''}`)
      return [`${[section.title, section.note].filter(Boolean).join(', ')}:`, ...lines].join('\n')
    })
    .join('\n')
  return rows.length > shown.length ? `${text}\nand ${rows.length - shown.length} more on the Price list page.` : text
}

/** What the list offers for a kind of gadget or a budget, or an empty string when the message names neither. */
export function describePriceRange(message: string, list: PriceList, budget: number | null) {
  const { named, rows } = rowsOfKind(message, list)
  if (budget) {
    const fits = rows
      .filter(({ item }) => item.price !== null && item.price <= budget)
      .sort((a, b) => b.item.price! - a.item.price!)
      .slice(0, 6)
    return fits.length ? `On our price list within ${formatNaira(budget)}:\n${describeRows(fits)}` : ''
  }
  if (!named || !rows.length) return ''
  if (rows.length <= maximumRows) return `On our price list:\n${describeRows(rows)}`
  const prices = range(rows)
  const kinds = [...new Set(rows.map(({ section }) => section.brand))]
  return `Our price list has ${rows.length} items for ${kinds.join(', ')}${prices ? `, ${prices}` : ''}. Tell me the model for its price, or open Price list in the menu to see them all.`
}

export function describeWholeList(list: PriceList) {
  const brands = [...new Set(list.map((section) => section.brand))]
  return brands
    .map((brand) => {
      const prices = range(allRows(list.filter((section) => section.brand === brand)))
      return `- ${brand}: ${prices || 'ask for price'}`
    })
    .join('\n')
}

/** The part of the list an AI model needs for this chat. The whole list would use up free limits. */
export function priceListFacts(list: PriceList, chatText: string) {
  return {
    sections: list.map((section) => ({
      title: section.title,
      note: section.note || undefined,
      items: section.items.length,
      prices: range(allRows([section])) || undefined,
    })),
    itemsNamedInThisChat: findPricedModels(chatText, list)
      .slice(0, 30)
      .map(({ section, item }) => ({
        section: section.title,
        condition: section.note || undefined,
        name: fullItemName(section, item),
        price: describePrice(item),
        note: item.note || undefined,
      })),
  }
}
