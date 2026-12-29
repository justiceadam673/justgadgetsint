import { readBudget } from '@/lib/budget'
import { formatNaira } from '@/lib/catalog'
import { brandWords, deviceWords, findDevices, repeatFamily, variantWords } from '@/lib/devices'
import { correctGadgetNames } from '@/lib/gadget-spelling'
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

function namesModel(words: string[], model: string[], short = false) {
  if (!model.length || (!short && !model.some((word) => /\d/.test(word) || word.length > 3))) return false
  return words.some((_, start) => {
    if (!model.every((word, i) => words[start + i] === word)) return false
    // "iPhone 13 Pro" must not be answered with the price of an iPhone 13.
    const next = words[start + model.length]
    return !variantWords.has(next) && !furtherVariants.has(next)
  })
}

/** Words that mean the same maker. */
const makerGroups = [['samsung', 'galaxy'], ['google', 'pixel'], ['apple', 'iphone'], ['xiaomi', 'redmi', 'poco']]
/** Left out in short names such as "13 pro max", "note 14" or "7a". */
const familyWords = new Set(['iphone', 'redmi', 'pixel'])

/** False for "Oppo A57" when the row is a Samsung A57. */
function sameMaker(asked: string[], { section, item }: PricedRow) {
  const own = new Set(deviceWords(`${section.brand} ${item.name}`))
  for (const group of makerGroups) if (group.some((word) => own.has(word))) group.forEach((word) => own.add(word))
  const makers = asked.filter((word) => brandWords.has(word) && word !== 'nothing')
  return !makers.length || makers.some((word) => own.has(word))
}

const rowModel = ({ item }: PricedRow) => modelWords(item.name.split('(')[0])

function askedWords(message: string, list: PriceList) {
  const all = repeatFamily(deviceWords(correctGadgetNames(message, list)))
  return { all, words: all.filter((word) => !optionalWords.has(word)) }
}

/** Keeps the size, network or price a shopper asked for, unless nothing has it. */
function narrowRows(rows: PricedRow[], message: string) {
  const narrow = (test: (row: PricedRow) => boolean) => {
    const some = rows.filter(test)
    if (some.length) rows = some
  }
  const text = message.toLowerCase()
  const sizes = [
    ...[...text.matchAll(/\b(\d+)\s*(gb|tb)\b/g)].map((match) => `${match[1]}${match[2]}`),
    // "a16 128/6" and "iphone 13 pro 256"
    ...[...text.matchAll(/\b(\d{1,3})\s*[/+]\s*(\d{1,3})\b/g)].flatMap((match) => [`${match[1]}gb`, `${match[2]}gb`]),
    ...[...text.matchAll(/(?<![\d,.])(64|128|256|512)(?![\d,.]*\d)\b/g)].map((match) => `${match[1]}gb`),
  ]
  for (const size of new Set(sizes)) narrow(({ item }) => new RegExp(`\\b${size}\\b`, 'i').test(item.name))
  if (/\b5g\b/.test(text)) narrow(({ item }) => /\b5g\b/i.test(item.name))
  // The website's "Ask" message carries the price, which tells two equal models apart.
  const amounts = [...text.matchAll(/₦\s*(\d[\d,]*)/g)].map((match) => Number(match[1].replace(/,/g, '')))
  if (amounts.length) narrow(({ item }) => item.price !== null && amounts.includes(item.price))
  return rows
}

/** The items for the models named in a message, such as "iPhone 13 128GB" or "13 pro max". */
export function findPricedModels(message: string, list: PriceList): PricedRow[] {
  const { all, words } = askedWords(message, list)
  const models = allRows(list).filter((row) => !isLaptops(row.section) && sameMaker(all, row))

  let rows = models.filter((row) => namesModel(words, rowModel(row)))
  if (!rows.length) {
    rows = models.filter((row) => {
      const model = rowModel(row)
      const short = model.filter((word) => !familyWords.has(word))
      if (short.length === model.length) return false
      // A bare "13" could be anything, so a short name needs a second word or a letter.
      return (short.length > 1 || /^(\d+[a-z]|x[rs]|[a-z]\d+)$/.test(short[0] ?? '')) && namesModel(words, short, true)
    })
  }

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
  return narrowRows(rows, message)
}

/** Other versions of a named model, for when the exact one is not on the list: "iPhone 13 mini" finds the other iPhone 13s. */
export function findCloseModels(message: string, list: PriceList): PricedRow[] {
  const { all, words } = askedWords(message, list)
  const rows = allRows(list).filter((row) => {
    if (isLaptops(row.section) || !sameMaker(all, row)) return false
    const base = rowModel(row).filter((word) => !variantWords.has(word) && !furtherVariants.has(word))
    return base.some((word) => /\d/.test(word)) && words.some((_, start) => base.every((word, i) => words[start + i] === word))
  })
  return narrowRows(rows, message)
}

/** The items of the kinds a message talks about, such as "Samsung phones" or "laptops". */
function rowsOfKind(message: string, list: PriceList) {
  const words = new Set(deviceWords(correctGadgetNames(message, list)).map(singular))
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
export function describePriceRange(message: string, list: PriceList, budget: number | null, where = 'open Price list in the menu') {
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
  return `Our price list has ${rows.length} items for ${kinds.join(', ')}${prices ? `, ${prices}` : ''}. Tell me the model for its price, or ${where} for all of them.`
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

/** One answer for a chat message, or an empty string when the list has nothing to say about it. */
export function answerFromPriceList(message: string, list: PriceList, where: string) {
  if (!list.length) return ''
  const listed = findPricedModels(message, list)
  if (listed.length) return `On our price list:\n${describeRows(listed)}`
  if (/price ?list|list of prices|^\W*prices?\W*$/i.test(message)) {
    return `Our prices:\n${describeWholeList(list)}\n\nSend me a model for its price, or ${where} for every item.`
  }
  const close = findCloseModels(message, list)
  if (close.length) return `That exact model is not on our price list. The closest we have:\n${describeRows(close)}`
  // "iPhone 7" is a model we do not list, not a request for every iPhone.
  const { mentions, unknown } = findDevices(correctGadgetNames(message, list))
  if (mentions.length || unknown.length) return ''
  return describePriceRange(message, list, readBudget(message), where)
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
