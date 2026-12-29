import { ApiError, clientIp } from '@/lib/api'
import { AIError, aiJson, type AIFailure } from '@/lib/ai'
import {
  buildSystemPrompt,
  parseChatRequest,
  pickDetailedProducts,
  readReply,
  replySchema,
  type AssistantContext,
} from '@/lib/assistant'
import { answerWithoutAI } from '@/lib/assistant-builtin'
import { getAssistantCatalog } from '@/lib/assistant-catalog'
import { findDevices } from '@/lib/devices'
import { assertSameOrigin, getSessionUser, isAdminRequestContext } from '@/lib/auth'
import { listOrdersForUser } from '@/lib/orders'
import { isPaystackConfigured } from '@/lib/paystack'
import { getPriceList } from '@/lib/price-list-store'
import { rateLimit } from '@/lib/rate-limit'
import { defaultSettings, getSettings } from '@/lib/settings'
import { getSupportWhatsApp, safely } from '@/lib/store-info'
import { sendWhatsAppTemplate } from '@/lib/whatsapp'

export const runtime = 'nodejs'
export const maxDuration = 60

const maxRequestLength = 60_000

type AlertStatus = 'sent' | 'not_configured' | 'failed'

const failureText: Record<AIFailure, string> = {
  not_configured: 'no key set',
  invalid_key: 'the key was rejected',
  needs_card: 'waiting for a card on the Vercel account (the monthly credit is free)',
  no_credit: 'no credit left',
  rate_limited: 'free limit reached for now',
  request_rejected: 'the request was rejected, see the Vercel logs',
  unavailable: 'did not respond',
  bad_response: 'gave an incomplete answer',
}
const providerNames = { vercel: 'Vercel AI', groq: 'Groq', openai: 'OpenAI' }

/** Shown only to a signed-in administrator, so the store owner knows what to fix. */
function ownerNotice(error: unknown) {
  const causes =
    error instanceof AIError
      ? error.failures.map((f) => `${providerNames[f.provider]}: ${failureText[f.reason]}`).join('; ')
      : 'unexpected error, see the Vercel logs'
  return `Only you can see this: the built-in responder answered because no AI service is available. ${causes}.`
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
  const [settings, supportWhatsApp, shopper, priceList] = await Promise.all([
    safely(getSettings, defaultSettings),
    getSupportWhatsApp(),
    loadShopper(),
    safely(getPriceList, null),
  ])

  const chatText = [...parsed.history.slice(-4).map((item) => item.content), parsed.message].join(' ')
  const context: AssistantContext = {
    products,
    detailed: pickDetailedProducts(products, chatText),
    devices: findDevices(chatText).mentions.flatMap((mention) => mention.options.slice(0, 4)).slice(0, 8),
    priceList: priceList?.sections,
    chatText,
    settings,
    supportWhatsApp,
    paymentsReady: isPaystackConfigured(),
    shopper,
    today: new Date().toISOString().slice(0, 10),
  }

  let answer: ReturnType<typeof readReply> = null
  let notice: string | null = null
  try {
    answer = readReply(
      await aiJson({
        messages: [
          { role: 'system', content: buildSystemPrompt(context) },
          ...parsed.history,
          { role: 'user', content: parsed.message },
        ],
        schemaName: 'justgadget_assistant_reply',
        schema: replySchema,
        // Includes the model's hidden reasoning. Free plans count this against their limits.
        maxTokens: 2500,
        timeoutMs: 40_000,
      }),
      products,
    )
  } catch (error) {
    console.error('Assistant used the built-in responder:', error)
    if (await safely(isAdminRequestContext, false)) notice = ownerNotice(error)
  }
  answer ??= readReply(answerWithoutAI(parsed.message, context, parsed.history), products)
  if (!answer) return errorResponse('The assistant is unavailable right now. Please try again shortly.', 502)

  const alertStatus = answer.missingProducts.length
    ? await notifyWhatsApp(answer.missingProducts, parsed.message, parsed.conversationId)
    : null

  return Response.json(
    { ...answer, alertStatus, ...(notice ? { notice } : {}) },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
