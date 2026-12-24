import { AIError, aiJson } from '@/lib/ai'
import {
  addPriceOptions,
  readPriceFromText,
  readPriceOptions,
  readProductFromText,
  readStockFromText,
  type PriceOption,
} from '@/lib/product-text'

export interface ExtractedProductDetails {
  name: string
  description: string
  /** The vendor's price. Profit is added when the listing is saved. */
  price: number | null
  category: string
  condition: string
  brand: string
  sku: string
  tags: string[]
  storage: string
  battery: string
  colour: string
  /** Units in stock, when the message says so. */
  stock?: number
  /** Set when the message gives a price for each storage size. */
  priceOptions?: PriceOption[]
}

function cleanText(value: unknown, maximumLength: number) {
  return typeof value === 'string'
    ? value.trim().slice(0, maximumLength)
    : ''
}

function hasExplicitPrice(text: string) {
  return /\b(?:price|cost)\b|₦|\bNGN\b/i.test(text)
}

export async function extractProductDetails({
  message,
  imageUrls,
  existingProduct,
}: {
  message: string
  imageUrls: string[]
  existingProduct?: Partial<ExtractedProductDetails>
}): Promise<ExtractedProductDetails> {
  const context = existingProduct
    ? `Existing listing details to preserve unless the latest message corrects them: ${JSON.stringify(existingProduct)}`
    : 'There is no existing product listing.'
  const userContent = [
    {
      type: 'text',
      text: [
        'Extract one product listing from the administrator message and images.',
        'Use only facts that are explicitly stated or clearly visible. Do not infer price, condition, model specifications, storage, battery health, or colour.',
        'Return empty strings for unknown text fields and null for price when the message does not explicitly state a price.',
        'Write a concise professional description using supplied facts; do not add unsupported features or guarantees.',
        'Never mention a price in the name, description or tags. The price is private.',
        context,
        `Latest administrator message or image caption: ${message || '(no caption provided)'}`,
      ].join('\n'),
    },
    ...imageUrls.slice(0, 10).map((url) => ({
      type: 'image_url',
      image_url: { url, detail: 'high' },
    })),
  ]

  const extracted = await aiJson({
    messages: [
      {
        role: 'system',
        content:
          'You prepare factual product listings for JUSTGadget in Nigeria. Output only the requested structured JSON. Never invent or estimate a price. Never invent specifications, condition, brand, or stock status.',
      },
      { role: 'user', content: userContent },
    ],
    schemaName: 'justgadget_product_extraction',
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        description: { type: 'string' },
        price: {
          anyOf: [{ type: 'integer' }, { type: 'null' }],
        },
        category: { type: 'string' },
        condition: { type: 'string' },
        brand: { type: 'string' },
        sku: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        storage: { type: 'string' },
        battery: { type: 'string' },
        colour: { type: 'string' },
      },
      required: [
        'name',
        'description',
        'price',
        'category',
        'condition',
        'brand',
        'sku',
        'tags',
        'storage',
        'battery',
        'colour',
      ],
      additionalProperties: false,
    },
    maxTokens: 3000,
    timeoutMs: 18_000,
  }).catch((error: unknown) => {
    if (!(error instanceof AIError)) throw error
    console.warn(`Reading the product listing without AI. ${error.message}`)
    return null
  })
  if (extracted === null) {
    return readProductFromText({ message, hasImages: imageUrls.length > 0, existingProduct })
  }
  if (!extracted || typeof extracted !== 'object') {
    throw new Error('AI product extraction returned an invalid object')
  }

  const result = extracted as Record<string, unknown>
  const tags = Array.isArray(result.tags)
    ? result.tags
        .filter((tag): tag is string => typeof tag === 'string')
        .map((tag) => tag.trim().slice(0, 40))
        .filter(Boolean)
        .slice(0, 20)
    : []
  const priceOptions = readPriceOptions(message)
  const explicitPrice = priceOptions[0]?.price ?? readPriceFromText(message)
  const stock = readStockFromText(message)
  const price = explicitPrice !== null || hasExplicitPrice(message)
    ? explicitPrice
    : existingProduct?.price ?? null

  const details: ExtractedProductDetails = {
    name: cleanText(result.name, 160) || cleanText(existingProduct?.name, 160),
    description:
      cleanText(result.description, 3000) ||
      cleanText(existingProduct?.description, 3000),
    price,
    category:
      cleanText(result.category, 100) ||
      cleanText(existingProduct?.category, 100),
    condition:
      cleanText(result.condition, 80) ||
      cleanText(existingProduct?.condition, 80),
    brand: cleanText(result.brand, 120) || cleanText(existingProduct?.brand, 120),
    sku: cleanText(result.sku, 120) || cleanText(existingProduct?.sku, 120),
    tags: tags.length > 0 ? tags : existingProduct?.tags || [],
    storage:
      cleanText(result.storage, 80) || cleanText(existingProduct?.storage, 80),
    battery:
      cleanText(result.battery, 80) || cleanText(existingProduct?.battery, 80),
    colour:
      cleanText(result.colour, 80) || cleanText(existingProduct?.colour, 80),
    ...(stock === null ? {} : { stock }),
  }
  return addPriceOptions(details, message, existingProduct)
}
