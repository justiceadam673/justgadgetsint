import { ApiError, clientIp } from '@/lib/api'
import {
  buildSystemPrompt,
  parseChatRequest,
  pickDetailedProducts,
  readReply,
  replySchema,
} from '@/lib/assistant'
import { getAssistantCatalog } from '@/lib/assistant-catalog'
import { assertSameOrigin, getSessionUser, isAdminRequestContext } from '@/lib/auth'
import { OpenAIError, openAIJson, type OpenAIFailure } from '@/lib/openai'
import { listOrdersForUser } from '@/lib/orders'
import { isPaystackConfigured } from '@/lib/paystack'
import { rateLimit } from '@/lib/rate-limit'
import { defaultSettings, getSettings } from '@/lib/settings'
import { getSupportWhatsApp, safely } from '@/lib/store-info'
import { sendWhatsAppTemplate } from '@/lib/whatsapp'

export const runtime = 'nodejs'
export const maxDuration = 60

const maxRequestLength = 60_000

type AlertStatus = 'sent' | 'not_configured' | 'failed'

/** Shown only to a signed-in administrator, so the store owner knows what to fix. */
const ownerHints: Record<OpenAIFailure, string> = {
  not_configured: 'OPENAI_API_KEY is not set in Vercel.',
  invalid_key: 'OpenAI rejected the API key. Create a new key and update OPENAI_API_KEY in Vercel.',
  no_credit: 'The OpenAI account has no credit left. Add credit under Billing on platform.openai.com.',
  rate_limited: 'OpenAI is limiting how often this account can send requests. Try again in a minute.',
  request_rejected: 'OpenAI rejected the request for every model tried. Check OPENAI_MODEL and the Vercel logs.',
  unavailable: 'OpenAI did not respond in time. Try again shortly.',
  bad_response: 'OpenAI returned an incomplete answer. Try again.',
}

function errorResponse(message: string, status: number) {
  return Response.json(
    { error: message },
    { status, headers: { 'Cache-Control': 'no-store' } },
  )
}

async function loadShopper() {
  const user = await safely(getSessionUser, null)
  if (!user) return null
  return {
    firstName: user.name.trim().split(/\s+/)[0] || 'there',
    orders: await safely(() => listOrdersForUser(user._id, 10), null),
  }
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
  if ('error' in parsed) return errorResponse(parsed.error, 400)

  try {
    assertSameOrigin(request)
    // Every message costs money, so one visitor cannot run up the bill.
    await rateLimit('assistant', clientIp(request), 40, 600)
  } catch (error) {
    if (error instanceof ApiError) return errorResponse(error.message, error.status)
    console.error('Assistant could not reach the database:', error)
    return errorResponse('Unable to load current product information', 503)
  }

  let products: Awaited<ReturnType<typeof getAssistantCatalog>>
  try {
    products = await getAssistantCatalog()
  } catch (error) {
    console.error('Failed to load the assistant product catalog:', error)
    return errorResponse('Unable to load current product information', 503)
  }
  const [settings, supportWhatsApp, shopper] = await Promise.all([
    safely(getSettings, defaultSettings),
    getSupportWhatsApp(),
    loadShopper(),
  ])

  const chatText = [...parsed.history.slice(-4).map((item) => item.content), parsed.message].join(' ')
  const systemPrompt = buildSystemPrompt({
    products,
    detailed: pickDetailedProducts(products, chatText),
    settings,
    supportWhatsApp,
    paymentsReady: isPaystackConfigured(),
    shopper,
    today: new Date().toISOString().slice(0, 10),
  })

  let answer: ReturnType<typeof readReply>
  try {
    answer = readReply(
      await openAIJson({
        messages: [
          { role: 'system', content: systemPrompt },
          ...parsed.history,
          { role: 'user', content: parsed.message },
        ],
        schemaName: 'justgadget_assistant_reply',
        schema: replySchema,
        // Includes the model's hidden reasoning, so leave room beyond the visible reply.
        maxTokens: 4000,
        timeoutMs: 45_000,
      }),
      products,
    )
    if (!answer) throw new OpenAIError('bad_response', 'The assistant reply was empty')
  } catch (error) {
    console.error('Assistant reply failed:', error)
    const reason = error instanceof OpenAIError ? error.reason : 'unavailable'
    if (await safely(isAdminRequestContext, false)) {
      return errorResponse(`Only you can see this: ${ownerHints[reason]}`, 502)
    }
    return errorResponse(
      supportWhatsApp
        ? `The assistant is unavailable right now. You can reach us on WhatsApp at +${supportWhatsApp}.`
        : 'The assistant is unavailable right now. Please try again shortly.',
      502,
    )
  }

  const alertStatus = answer.missingProducts.length
    ? await notifyWhatsApp(answer.missingProducts, parsed.message, parsed.conversationId)
    : null

  return Response.json(
    { ...answer, alertStatus },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
