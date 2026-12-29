import { ObjectId } from 'mongodb'
import { col } from '@/lib/collections'
import { queryProducts } from '@/lib/catalog-queries'
import { formatNaira } from '@/lib/catalog'
import { createOrder } from '@/lib/orders'
import { initializePayment } from '@/lib/payments'
import { isPaystackConfigured } from '@/lib/paystack'
import { priceItems } from '@/lib/cart'
import { rateLimit } from '@/lib/rate-limit'
import { getPriceList } from '@/lib/price-list-store'
import { answerFromPriceList } from '@/lib/price-list-answers'
import { correctGadgetNames } from '@/lib/gadget-spelling'
import { getSupportWhatsApp, safely } from '@/lib/store-info'
import { getSettings, computeDeliveryFee } from '@/lib/settings'
import { getSiteUrl } from '@/lib/site-url'
import { isDataDeletionRequest, parseIntent, searchTerms } from '@/lib/whatsapp-intents'
import { sendEmail } from '@/lib/email'
import { sendWhatsAppText } from '@/lib/whatsapp'
import { emailSchema, normalizePhone } from '@/lib/validation'
import type { ProductResponse } from '@/lib/products'
import type { WhatsAppQueuedMessage } from '@/lib/whatsapp-events'

type Step = 'browsing' | 'name' | 'email' | 'address' | 'city' | 'state' | 'confirm'

interface CustomerSession {
  _id: string // sender number
  step: Step
  cart: { productId: string; quantity: number }[]
  lastResults: string[] // product ids from the last search, 1-based in chat
  draft: { name?: string; email?: string; address?: string; city?: string; state?: string }
  checkoutId: string
  updatedAt: Date
}


const helpText = [
  'Welcome to JUSTGadget 👋',
  '',
  'Type what you are looking for (e.g. "iPhone 13", "laptop", "earbuds") and I will search our live catalogue.',
  '',
  'Send PRICE LIST for our phone and laptop prices.',
  '',
  'Then:',
  '• ADD 1 – add result #1 to your order',
  '• CART – see your order',
  '• CHECKOUT – enter delivery details',
  '• CANCEL – start over',
].join('\n')

function productUrl(slug: string) {
  const base = getSiteUrl()
  return base ? `${base}/products/${slug}` : `/products/${slug}`
}

function productLine(index: number, p: ProductResponse) {
  const price = p.effectivePrice !== null ? formatNaira(p.effectivePrice) : 'Price on request'
  const stock = !p.inStock ? 'Out of stock' : p.lowStock && p.stockRemaining !== null ? `Only ${p.stockRemaining} left` : 'In stock'
  const specs = [p.storage, p.colour].filter(Boolean).join(' · ')
  return `${index}. ${p.name}${specs ? ` (${specs})` : ''}\n   ${price} — ${stock}\n   ${productUrl(p.slug)}`
}

async function getSession(sender: string): Promise<CustomerSession> {
  const sessions = await col<CustomerSession>('whatsapp_customer_sessions')
  const existing = await sessions.findOne({ _id: sender })
  if (existing) return existing
  const fresh: CustomerSession = {
    _id: sender,
    step: 'browsing',
    cart: [],
    lastResults: [],
    draft: {},
    checkoutId: new ObjectId().toHexString(),
    updatedAt: new Date(),
  }
  await sessions.insertOne(fresh)
  return fresh
}

async function save(session: CustomerSession) {
  session.updatedAt = new Date()
  await (await col<CustomerSession>('whatsapp_customer_sessions')).replaceOne({ _id: session._id }, session)
}

async function cartSummary(session: CustomerSession) {
  const lines = await priceItems(session.cart.map((c) => ({ productId: new ObjectId(c.productId), quantity: c.quantity })))
  const total = lines.filter((l) => l.inStock).reduce((n, l) => n + l.lineTotal, 0)
  return { lines, total }
}

function renderCart(lines: Awaited<ReturnType<typeof cartSummary>>['lines'], total: number) {
  if (!lines.length) return 'Your order is empty. Tell me what you are looking for and I will find it.'
  return [
    'Your order:',
    ...lines.map((l, i) => `${i + 1}. ${l.name} × ${l.quantity} — ${formatNaira(l.lineTotal)}${l.issue ? ` (${l.issue})` : ''}`),
    '',
    `Items total: ${formatNaira(total)} (delivery fee is added at checkout)`,
    '',
    'Reply CHECKOUT to continue, ADD <number> for more, or REMOVE <number>.',
  ].join('\n')
}

/**
 * Handles ONE message from a non-admin WhatsApp sender. This module has no
 * access to product creation, editing, approval or publishing, so a customer can
 * never reach administrative actions by sending any command.
 */
export async function handleCustomerMessage(event: WhatsAppQueuedMessage) {
  const sender = event.sender.replace(/\D/g, '')
  const reply = (text: string) => sendWhatsAppText(sender, text)

  await rateLimit('wa-customer', sender, 60, 600)

  if (event.messageType !== 'text') {
    await reply('Thanks! I can only read text messages here. Tell me which gadget you are looking for, e.g. "iPhone 13".')
    return
  }

  const text = event.text.trim()
  if (isDataDeletionRequest(text)) {
    await reply(await requestDataDeletion(sender))
    return
  }

  const session = await getSession(sender)
  const intent = parseIntent(text)

  // Global commands work from any step.
  if (intent.type === 'cancel') {
    session.step = 'browsing'
    session.cart = []
    session.draft = {}
    session.checkoutId = new ObjectId().toHexString()
    await save(session)
    await reply('Okay, I cleared your order. What would you like to look for?')
    return
  }

  // Collecting delivery details: free text is data, not a command.
  if (['name', 'email', 'address', 'city', 'state'].includes(session.step)) {
    await collectDetail(session, text, reply)
    return
  }

  if (session.step === 'confirm' && intent.type !== 'confirm') {
    await reply('Reply CONFIRM to place this order, or CANCEL to start over.')
    return
  }

  switch (intent.type) {
    case 'help':
      await reply(helpText)
      return
    case 'cart': {
      const { lines, total } = await cartSummary(session)
      await reply(renderCart(lines, total))
      return
    }
    case 'add': {
      const id = session.lastResults[intent.index - 1]
      if (!id) {
        await reply('I could not find that number. Search for a gadget first, then reply ADD 1 (or the number shown).')
        return
      }
      const [line] = await priceItems([{ productId: new ObjectId(id), quantity: intent.quantity }])
      if (!line || !line.inStock) {
        await reply('Sorry, that item is not available right now.')
        return
      }
      const qty = Math.min(intent.quantity, line.maxQuantity ?? intent.quantity)
      const existing = session.cart.find((c) => c.productId === id)
      if (existing) existing.quantity = Math.min(existing.quantity + qty, line.maxQuantity ?? 20)
      else session.cart.push({ productId: id, quantity: qty })
      await save(session)
      const { lines, total } = await cartSummary(session)
      await reply(`Added ${line.name}.\n\n${renderCart(lines, total)}`)
      return
    }
    case 'remove': {
      const { lines } = await cartSummary(session)
      const target = lines[intent.index - 1]
      if (!target) {
        await reply('I could not find that item in your order. Send CART to see it.')
        return
      }
      session.cart = session.cart.filter((c) => c.productId !== target.productId)
      await save(session)
      const next = await cartSummary(session)
      await reply(renderCart(next.lines, next.total))
      return
    }
    case 'checkout': {
      const { lines } = await cartSummary(session)
      if (!lines.length || lines.some((l) => !l.inStock)) {
        await reply(lines.length ? 'An item in your order is no longer in stock. Send CART to review it.' : 'Your order is empty. Tell me what you are looking for first.')
        return
      }
      if (!isPaystackConfigured()) {
        await reply('Online payment is not available yet. Please try again later or visit the website.')
        return
      }
      session.step = 'name'
      await save(session)
      await reply("Great! What's your full name for the delivery?")
      return
    }
    case 'confirm': {
      if (session.step !== 'confirm') {
        await reply('There is nothing to confirm yet. Send CHECKOUT to start.')
        return
      }
      await placeOrder(session, sender, reply)
      return
    }
    case 'search': {
      const list = (await safely(getPriceList, null))?.sections ?? []
      const site = getSiteUrl()
      // The whole message is read here, because the website's "Ask" messages are longer than a search.
      const priced = answerFromPriceList(text, list, site ? `see ${site}/price-list` : 'visit our website')
      const support = priced ? await getSupportWhatsApp() : ''
      const priceText = priced
        ? `${priced}\n\nPrices can change. ${support ? `To confirm or order, message our team: https://wa.me/${support}` : 'Please confirm with our team before you pay.'}`
        : ''
      const terms = searchTerms(correctGadgetNames(intent.query, list))
      if (!terms && !priced) {
        await reply(helpText)
        return
      }
      const { products } = terms ? await queryProducts({ q: terms, limit: 5, sort: 'popular' }) : { products: [] }
      if (!products.length && priced) {
        // Price list items cannot be added by number, so an old search must not answer "ADD 1".
        session.lastResults = []
        await save(session)
        await reply(priceText)
        return
      }
      if (!products.length) {
        // Try each word on its own before giving up.
        const words = terms.split(' ').filter((w) => w.length > 2)
        let fallback: ProductResponse[] = []
        for (const word of words) {
          const result = await queryProducts({ q: word, limit: 5 })
          if (result.products.length) {
            fallback = result.products
            break
          }
        }
        if (!fallback.length) {
          await reply(`I could not find "${intent.query}" in stock listings. Try another name, or visit ${getSiteUrl() || 'our website'} to browse everything.`)
          return
        }
        session.lastResults = fallback.map((p) => p.id)
        await save(session)
        await reply(`Closest matches:\n\n${fallback.map((p, i) => productLine(i + 1, p)).join('\n\n')}\n\nReply ADD <number> to order.`)
        return
      }
      session.lastResults = products.map((p) => p.id)
      await save(session)
      await reply(`Here is what we have:\n\n${products.map((p, i) => productLine(i + 1, p)).join('\n\n')}\n\nReply ADD <number> to order.${priceText ? `\n\n${priceText}` : ''}`)
      return
    }
  }
}

/** Passes the request to the store owner, who deletes the data by hand. Returns the reply for the customer. */
async function requestDataDeletion(sender: string) {
  const { supportEmail } = await getSettings()
  const result = supportEmail
    ? await sendEmail({
        to: supportEmail,
        subject: 'A customer asked you to delete their data',
        text: `The WhatsApp number +${sender} asked JUSTGadget to delete their data. Delete what the store holds about this number, then reply to them on WhatsApp.\n\nWhat to delete: ${getSiteUrl()}/data-deletion`,
      })
    : { sent: false as const }
  if (result.sent) return 'We have received your request to delete your data. We will message you here when it is done.'
  console.error('A data deletion request from WhatsApp could not be passed to the store owner by email')
  return supportEmail
    ? `To delete your data, please email ${supportEmail} and include this WhatsApp number.`
    : `To delete your data, please see ${getSiteUrl()}/data-deletion`
}

async function collectDetail(session: CustomerSession, text: string, reply: (t: string) => Promise<void>) {
  const value = text.trim().slice(0, 200)
  if (value.length < 2) {
    await reply('Please send a valid answer, or CANCEL to start over.')
    return
  }
  switch (session.step) {
    case 'name':
      session.draft.name = value
      session.step = 'email'
      await save(session)
      await reply('Thanks. What email address should we send your receipt to?')
      return
    case 'email': {
      const parsed = emailSchema.safeParse(value)
      if (!parsed.success) {
        await reply('That does not look like a valid email. Please send it again (e.g. name@example.com).')
        return
      }
      session.draft.email = parsed.data
      session.step = 'address'
      await save(session)
      await reply('What is the delivery street address?')
      return
    }
    case 'address':
      session.draft.address = value
      session.step = 'city'
      await save(session)
      await reply('Which city?')
      return
    case 'city':
      session.draft.city = value
      session.step = 'state'
      await save(session)
      await reply('Which state?')
      return
    case 'state': {
      session.draft.state = value
      const { lines, total } = await cartSummary(session)
      const settings = await getSettings()
      const fee = computeDeliveryFee(settings, value, total)
      session.step = 'confirm'
      await save(session)
      await reply(
        [
          'Please check your order:',
          ...lines.map((l) => `• ${l.name} × ${l.quantity} — ${formatNaira(l.lineTotal)}`),
          '',
          `Items: ${formatNaira(total)}`,
          `Delivery: ${fee === 0 ? 'Free / to be confirmed' : formatNaira(fee)}`,
          `Total: ${formatNaira(total + fee)}`,
          '',
          `Deliver to: ${session.draft.name}, ${session.draft.address}, ${session.draft.city}, ${value}`,
          '',
          'Reply CONFIRM to get your secure payment link, or CANCEL to start over.',
        ].join('\n'),
      )
      return
    }
  }
}

async function placeOrder(session: CustomerSession, sender: string, reply: (t: string) => Promise<void>) {
  const d = session.draft
  if (!d.name || !d.email || !d.address || !d.city || !d.state) {
    session.step = 'name'
    await save(session)
    await reply("Let's re-enter your details. What's your full name?")
    return
  }
  try {
    // Same order service as website checkout; the idempotency key makes a repeated CONFIRM return the same order.
    const { order, reused } = await createOrder({
      channel: 'WHATSAPP',
      customer: { name: d.name, email: d.email, phone: normalizePhone(sender) },
      delivery: { address: d.address, city: d.city, state: d.state, instructions: '' },
      items: session.cart,
      idempotencyKey: `wa-${sender}-${session.checkoutId}`,
      whatsappNumber: sender,
    })
    const payment = await initializePayment(order, getSiteUrl() || 'https://localhost')
    await reply(
      [
        `Order ${order.orderNumber} created${reused ? ' (already placed)' : ''}.`,
        `Total: ${formatNaira(order.total)}`,
        '',
        'Pay securely with Paystack:',
        payment.authorizationUrl,
        '',
        "We'll message you here once payment is confirmed.",
      ].join('\n'),
    )
    session.step = 'browsing'
    session.cart = []
    session.draft = {}
    session.checkoutId = new ObjectId().toHexString()
    await save(session)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Something went wrong'
    console.error('WhatsApp order placement failed:', error)
    session.step = 'browsing'
    await save(session)
    await reply(`Sorry, I could not place that order: ${message}\n\nSend CART to review your items.`)
  }
}
