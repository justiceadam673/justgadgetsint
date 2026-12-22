import type { ExtractedProductDetails } from '@/lib/product-extraction'

/** Reads "Price: 85,000", "₦85k", "NGN 85000" or "N85,000". Returns null when no price is stated. */
export function readPriceFromText(text: string) {
  const amount = String.raw`(\d[\d,]*(?:\.\d{1,2})?)\s*(k|m)?(?![\w])`
  const match =
    text.match(new RegExp(String.raw`\b(?:price|cost)\s*(?::|=|is)?\s*(?:₦|NGN|N)?\s*${amount}`, 'i')) ||
    text.match(new RegExp(String.raw`(?:₦|\bNGN)\s*${amount}`, 'i')) ||
    text.match(/\bN(\d{1,3}(?:,\d{3})+|\d{4,}|\d+(?:\.\d{1,2})?(?=\s*[km]\b))\s*(k|m)?(?!\w)/i)
  return match ? toAmount(match[1], match[2]) : null
}

function toAmount(digits: string, suffix = '') {
  const unit = { k: 1_000, m: 1_000_000 }[suffix.toLowerCase()] ?? 1
  const amount = Math.round(Number(digits.replace(/,/g, '')) * unit * 100) / 100
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null
}

type TextField = Exclude<keyof ExtractedProductDetails, 'price' | 'tags'>

const labels: [RegExp, TextField | 'price' | 'tags'][] = [
  [/^(?:product name|product|name|item|title)$/, 'name'],
  [/^(?:price|cost|amount)$/, 'price'],
  [/^(?:category|type)$/, 'category'],
  [/^condition$/, 'condition'],
  [/^brand$/, 'brand'],
  [/^sku$/, 'sku'],
  [/^storage$/, 'storage'],
  [/^battery(?: health)?$/, 'battery'],
  [/^colou?r$/, 'colour'],
  [/^(?:description|details|desc)$/, 'description'],
  [/^tags?$/, 'tags'],
]

const maximumLengths: Record<TextField, number> = {
  name: 160,
  description: 3000,
  category: 100,
  condition: 80,
  brand: 120,
  sku: 120,
  storage: 80,
  battery: 80,
  colour: 80,
}

/** Checked in order, so "headphones" is not read as a phone. */
const categories: [RegExp, string][] = [
  [/\b(?:charger|case|cable|power ?bank|adapter|accessor(?:y|ies)|screen protector)s?\b/i, 'Accessories'],
  [/\b(?:earbuds?|airpods?|earphones?|headphones?|headsets?|speakers?)\b/i, 'Audio'],
  [/\b(?:smart ?watch(?:es)?|apple watch|galaxy watch)\b/i, 'Smartwatch'],
  [/\b(?:tablets?|ipads?|galaxy tab)\b/i, 'Tablet'],
  [/\b(?:laptops?|macbooks?|notebooks?|chromebooks?|thinkpads?|elitebooks?|latitude)\b/i, 'Laptop'],
  [/\b(?:phones?|iphones?|smartphones?|galaxy|pixel|redmi|infinix|tecno|itel)\b/i, 'Phone'],
]

const conditions =
  /\b(?:brand new|(?:uk|us|nigerian|foreign|fairly|neatly) used|open box|refurbished)\b/i
const colours =
  /^(?:(?:space|midnight|sierra|pacific|alpine|deep|rose|jet|phantom|natural|light|dark) )?(?:black|white|silver|gr[ae]y|gold|blue|green|red|purple|pink|yellow|orange|titanium|graphite|midnight|starlight|cream|brown)$/i

const barePrice = /^(\d[\d,]*(?:\.\d{1,2})?)\s*(k|m)?$/i

function readBarePrice(segment: string) {
  const match = segment.match(barePrice)
  const amount = match ? toAmount(match[1], match[2]) : null
  return amount !== null && amount >= 1_000 ? amount : null
}

function isPriceOnly(segment: string) {
  return /^(?:(?:price|cost)\b\s*(?::|=|is)?\s*)?(?:₦|NGN|N)?\s*\d[\d,]*(?:\.\d{1,2})?\s*[km]?$/i.test(segment)
}

/**
 * Reads a listing without AI, from labelled lines ("Category: Phone") or a
 * short list ("iPhone 13 128GB, ₦350,000, UK used"). It only keeps what the
 * message says, and the administrator still approves the result.
 */
export function readProductFromText({
  message,
  hasImages,
  existingProduct,
}: {
  message: string
  hasImages: boolean
  existingProduct?: Partial<ExtractedProductDetails>
}): ExtractedProductDetails {
  const found: Partial<Record<TextField, string>> = {}
  let price = readPriceFromText(message)
  let tags: string[] = []
  const loose: string[] = []

  for (const line of message.split(/\n|;/)) {
    // Commas separate details, except inside a number such as 85,000.
    const parts = /^\s*(?:description|details|desc|tags?)\s*[:=]/i.test(line)
      ? [line]
      : line.split(/,(?!\d{3}(?!\d))/)
    for (const part of parts) {
      const segment = part.replace(/^[\s•*-]+/, '').trim()
      if (!segment) continue
      const labelled = segment.match(/^([a-z ]{2,20}?)\s*[:=]\s*(.+)$/i)
      const field = labelled
        ? labels.find(([label]) => label.test(labelled[1].trim().toLowerCase()))?.[1]
        : undefined
      if (!labelled || !field) {
        loose.push(segment)
        continue
      }
      const value = labelled[2].trim()
      if (field === 'price') price ??= readBarePrice(value)
      else if (field === 'tags') {
        tags = value.split(',').map((tag) => tag.trim().slice(0, 40)).filter(Boolean).slice(0, 20)
      } else found[field] = value.slice(0, maximumLengths[field])
    }
  }

  const isLabelled = Object.keys(found).length > 0 || tags.length > 0
  const plain: string[] = []
  for (const segment of loose) {
    if (isPriceOnly(segment)) {
      price ??= readBarePrice(segment)
    } else if (colours.test(segment)) {
      found.colour ??= segment
    } else if (segment.replace(conditions, '').trim() === '' || /^(?:new|used)$/i.test(segment)) {
      found.condition ??= segment
    } else {
      plain.push(segment)
    }
  }

  const missingName = !existingProduct?.name?.trim()
  const missingCategory = !existingProduct?.category?.trim()
  if (missingName && !found.name) {
    // Without a photo, price or label this is probably just a chat message.
    const looksLikeListing =
      hasImages || price !== null || isLabelled || categories.some(([word]) => word.test(message))
    if (looksLikeListing && plain[0]) found.name = plain.shift()?.slice(0, maximumLengths.name)
  }
  if (missingCategory && !found.category) {
    const text = [found.name || existingProduct?.name || '', ...plain].join(' ')
    const known = categories.find(([word]) => word.test(text))?.[1]
    // Answering "please send the product category" with only the category.
    const answer = existingProduct && !missingName && plain.length === 1 && plain[0].length <= 40
      ? plain[0]
      : ''
    found.category = known || answer
  }
  if (!existingProduct?.condition) found.condition ??= message.match(conditions)?.[0]
  if (!existingProduct?.storage) {
    found.storage ??= message.match(/\b(?:\d{2,4} ?GB|\d ?TB)(?: (?:SSD|HDD))?\b(?! ?RAM)/i)?.[0]
  }

  const keep = (field: TextField) => found[field] || existingProduct?.[field] || ''
  return {
    name: keep('name'),
    description: keep('description'),
    price: price ?? existingProduct?.price ?? null,
    category: keep('category'),
    condition: keep('condition'),
    brand: keep('brand'),
    sku: keep('sku'),
    tags: tags.length > 0 ? tags : existingProduct?.tags || [],
    storage: keep('storage'),
    battery: keep('battery'),
    colour: keep('colour'),
  }
}
