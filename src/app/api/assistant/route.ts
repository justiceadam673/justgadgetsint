import { getAssistantCatalog } from '@/lib/assistant-catalog'
import { sendWhatsAppTemplate } from '@/lib/whatsapp'

export const runtime = 'nodejs'

const maxMessageLength = 1500
const maxHistoryMessages = 10
const maxRequestLength = 20_000

type ChatMessage = {
  role: 'user' | 'assistant'
  content: string
}

type AssistantReply = {
  reply: string
  missingProducts: string[]
}

type AlertStatus = 'sent' | 'not_configured' | 'failed'

function errorResponse(message: string, status: number) {
  return Response.json(
    { error: message },
    { status, headers: { 'Cache-Control': 'no-store' } },
  )
}

function parseChatRequest(
  value: unknown,
):
  | { message: string; history: ChatMessage[]; conversationId: string }
  | { error: string } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { error: 'Request body must be a JSON object' }
  }

  const body = value as Record<string, unknown>
  if (
    typeof body.message !== 'string' ||
    body.message.trim().length === 0 ||
    body.message.trim().length > maxMessageLength
  ) {
    return { error: `message must be between 1 and ${maxMessageLength} characters` }
  }

  if (
    typeof body.conversationId !== 'string' ||
    !/^[a-zA-Z0-9_-]{1,80}$/.test(body.conversationId)
  ) {
    return { error: 'conversationId must be a valid conversation reference' }
  }

  if (body.history !== undefined && !Array.isArray(body.history)) {
    return { error: 'history must be an array' }
  }

  const history: ChatMessage[] = []
  for (const item of (body.history ?? []) as unknown[]) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { error: 'history contains an invalid message' }
    }

    const record = item as Record<string, unknown>
    if (
      (record.role !== 'user' && record.role !== 'assistant') ||
      typeof record.content !== 'string' ||
      record.content.trim().length === 0 ||
      record.content.length > maxMessageLength
    ) {
      return { error: 'history contains an invalid message' }
    }
    history.push({ role: record.role, content: record.content.trim() })
  }

  return {
    message: body.message.trim(),
    history: history.slice(-maxHistoryMessages),
    conversationId: body.conversationId,
  }
}

function isKnownCatalogItem(
  requestedProduct: string,
  catalog: Awaited<ReturnType<typeof getAssistantCatalog>>,
) {
  const normalize = (value: string) =>
    value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  const requested = normalize(requestedProduct)

  return catalog.some((product) =>
    [
      product.name,
      `${product.name} ${product.storage}`,
      `${product.name} ${product.storage} ${product.colour}`,
    ].some((knownName) => normalize(knownName) === requested),
  )
}

async function notifyWhatsApp(
  products: string[],
  customerMessage: string,
  conversationId: string,
): Promise<AlertStatus> {
  const alertTo = process.env.WHATSAPP_ALERT_TO
  if (!alertTo) {
    console.warn('WhatsApp product alerts are not configured: WHATSAPP_ALERT_TO')
    return 'not_configured'
  }
  const templateName =
    process.env.WHATSAPP_ALERT_TEMPLATE || 'product_request_alert'
  const templateLanguage =
    process.env.WHATSAPP_ALERT_TEMPLATE_LANGUAGE || 'en_US'
  const recipient = alertTo.replace(/\D/g, '')

  if (!/^\d{8,15}$/.test(recipient)) {
    console.error('WhatsApp product alert settings are invalid')
    return 'failed'
  }

  return sendWhatsAppTemplate(recipient, templateName, templateLanguage, [
    products.join(', '),
    customerMessage,
    conversationId,
  ])
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get('content-length') || 0)
  if (contentLength > maxRequestLength) {
    return errorResponse('Request body is too large', 413)
  }

  if (!request.headers.get('content-type')?.includes('application/json')) {
    return errorResponse('Content-Type must be application/json', 415)
  }

  let body: unknown
  try {
    const rawBody = await request.text()
    if (rawBody.length > maxRequestLength) {
      return errorResponse('Request body is too large', 413)
    }
    body = JSON.parse(rawBody)
  } catch {
    return errorResponse('Request body must be valid JSON', 400)
  }

  const parsed = parseChatRequest(body)
  if ('error' in parsed) {
    return errorResponse(parsed.error, 400)
  }

  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    return errorResponse('The assistant is not configured yet', 503)
  }

  let catalog: Awaited<ReturnType<typeof getAssistantCatalog>>
  try {
    catalog = await getAssistantCatalog()
  } catch (error) {
    console.error('Failed to load the assistant product catalog:', error)
    return errorResponse('Unable to load current product information', 503)
  }

  const systemPrompt = [
    'You are the JUSTGadget shopping assistant for a Nigerian gadget store.',
    'Answer product questions using only the live catalog and store facts below. Never invent stock, prices, specifications, delivery promises, warranties, or policies.',
    'Prices are in Nigerian naira. If a detail is not listed, say you do not have confirmed information and offer to help the customer check.',
    'Store facts: JUSTGadget focuses on tested devices, clear grading, battery health information, IMEI verification, local pickup support, and after-sales support in Nigeria.',
    'For a specifically requested product or variant that is not in the catalog, warmly explain that it is not currently listed, reinforce that JUSTGadget can still help the customer find a suitable option or check what is available, and ask what matters most to them. Do not promise that the store can source it.',
    'Return missingProducts only for a product or variant the customer is explicitly asking about in their latest message and that is not in the catalog. Return an empty array for listed items, general questions, or unrelated requests. Do not repeat a product already listed in the catalog.',
    'Keep replies friendly, useful, and concise. Do not claim that a request was sent to the team; the application will confirm that separately.',
    `Current product catalog: ${JSON.stringify(catalog)}`,
  ].join('\n')

  let providerResponse: Response
  try {
    providerResponse = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          ...parsed.history,
          { role: 'user', content: parsed.message },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: 'justgadget_assistant_reply',
            strict: true,
            schema: {
              type: 'object',
              properties: {
                reply: { type: 'string' },
                missingProducts: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              required: ['reply', 'missingProducts'],
              additionalProperties: false,
            },
          },
        },
        max_tokens: 450,
        temperature: 0.3,
      }),
      signal: AbortSignal.timeout(25_000),
    })
  } catch (error) {
    console.error('OpenAI assistant request failed:', error)
    return errorResponse('The assistant is temporarily unavailable', 502)
  }

  if (!providerResponse.ok) {
    console.error(
      `OpenAI assistant request failed with status ${providerResponse.status}`,
    )
    return errorResponse('The assistant is temporarily unavailable', 502)
  }

  let providerData: unknown
  try {
    providerData = await providerResponse.json()
  } catch {
    console.error('OpenAI assistant returned invalid JSON')
    return errorResponse('The assistant returned an invalid response', 502)
  }

  const content =
    providerData &&
    typeof providerData === 'object' &&
    'choices' in providerData &&
    Array.isArray(providerData.choices) &&
    providerData.choices[0] &&
    typeof providerData.choices[0] === 'object' &&
    'message' in providerData.choices[0] &&
    providerData.choices[0].message &&
    typeof providerData.choices[0].message === 'object' &&
    'content' in providerData.choices[0].message
      ? providerData.choices[0].message.content
      : null

  if (typeof content !== 'string') {
    console.error('OpenAI assistant response did not contain message content')
    return errorResponse('The assistant returned an invalid response', 502)
  }

  let assistantReply: AssistantReply
  try {
    const value: unknown = JSON.parse(content)
    if (
      !value ||
      typeof value !== 'object' ||
      !('reply' in value) ||
      typeof value.reply !== 'string' ||
      !value.reply.trim() ||
      !('missingProducts' in value) ||
      !Array.isArray(value.missingProducts) ||
      value.missingProducts.some(
        (product) =>
          typeof product !== 'string' ||
          product.trim().length === 0 ||
          product.length > 120,
      )
    ) {
      throw new Error('Assistant response failed validation')
    }

    assistantReply = {
      reply: value.reply.trim().slice(0, 2500),
      missingProducts: [
        ...new Set(
          value.missingProducts
            .map((product) => product.trim())
            .filter(
              (product) =>
                !isKnownCatalogItem(product, catalog),
            ),
        ),
      ].slice(0, 5),
    }
  } catch (error) {
    console.error('Failed to parse assistant response:', error)
    return errorResponse('The assistant returned an invalid response', 502)
  }

  const alertStatus =
    assistantReply.missingProducts.length > 0
      ? await notifyWhatsApp(
          assistantReply.missingProducts,
          parsed.message,
          parsed.conversationId,
        )
      : null

  return Response.json(
    {
      reply: assistantReply.reply,
      missingProducts: assistantReply.missingProducts,
      alertStatus,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
