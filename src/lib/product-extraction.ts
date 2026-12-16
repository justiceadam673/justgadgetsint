export interface ExtractedProductDetails {
  name: string
  description: string
  price: number | null
  category: string
  condition: string
  brand: string
  sku: string
  tags: string[]
  storage: string
  battery: string
  colour: string
}

function readPriceFromText(text: string) {
  const labeledPrice = text.match(
    /(?:price|cost)\s*(?::|=|is)?\s*(?:₦|NGN)?\s*([\d][\d,]*(?:\.\d{1,2})?)/i,
  )
  const nairaPrice = text.match(/(?:₦|NGN)\s*([\d][\d,]*(?:\.\d{1,2})?)/i)
  const match = labeledPrice || nairaPrice
  if (!match) return null

  const amount = Number(match[1].replace(/,/g, ''))
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null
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
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) throw new Error('Missing OPENAI_API_KEY')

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
        context,
        `Latest administrator message or image caption: ${message || '(no caption provided)'}`,
      ].join('\n'),
    },
    ...imageUrls.slice(0, 10).map((url) => ({
      type: 'image_url',
      image_url: { url, detail: 'high' },
    })),
  ]

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content:
            'You prepare factual product listings for JUSTGadget in Nigeria. Output only the requested structured JSON. Never invent or estimate a price. Never invent specifications, condition, brand, or stock status.',
        },
        { role: 'user', content: userContent },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: {
          name: 'justgadget_product_extraction',
          strict: true,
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
        },
      },
      max_tokens: 700,
      temperature: 0.1,
    }),
    signal: AbortSignal.timeout(18_000),
  })

  if (!response.ok) {
    console.error(`OpenAI product extraction failed with status ${response.status}`)
    throw new Error('AI product extraction failed')
  }

  const data: unknown = await response.json()
  const content =
    data &&
    typeof data === 'object' &&
    'choices' in data &&
    Array.isArray(data.choices) &&
    data.choices[0] &&
    typeof data.choices[0] === 'object' &&
    'message' in data.choices[0] &&
    data.choices[0].message &&
    typeof data.choices[0].message === 'object' &&
    'content' in data.choices[0].message
      ? data.choices[0].message.content
      : null

  if (typeof content !== 'string') {
    throw new Error('AI product extraction returned no structured content')
  }

  let extracted: unknown
  try {
    extracted = JSON.parse(content)
  } catch {
    throw new Error('AI product extraction returned invalid JSON')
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
  const explicitPrice = readPriceFromText(message)
  const price = hasExplicitPrice(message)
    ? explicitPrice
    : existingProduct?.price ?? null

  return {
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
  }
}
