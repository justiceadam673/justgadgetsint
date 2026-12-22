import { formatNaira } from '@/lib/catalog'
import type { AssistantContext } from '@/lib/assistant'
import type { ProductResponse } from '@/lib/products'

/**
 * The store's own responder. It uses no AI service, so store questions are
 * always answered. It reads live data and says so when it cannot help.
 */
const fillerWords = new Set(
  'a an and any are at available below budget buy can cheap cheapest cost do does find for gadget gadgets get give good have help hello hey hi how i in is it item items like listed looking me much my need of on one or please price prices product products sell selling show some something stock tell than that the there thing things this to under up want what whats which with you your choose naira ngn'.split(
    ' ',
  ),
)

function terms(value: string) {
  return (value.toLowerCase().match(/[a-z0-9]+/g) ?? []).map((word) =>
    word.length > 3 ? word.replace(/s$/, '') : word,
  )
}

/** Reads "under 300k", "₦300,000" or "1.2m" as an amount in naira. */
export function readBudget(message: string) {
  const match = message
    .toLowerCase()
    .match(/(₦|ngn|naira|under|below|budget(?: of| is)?|less than|up to|max(?:imum)?)?\s*₦?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|m|million|thousand)?\b/)
  if (!match || (!match[1] && !match[3])) return null
  const unit = match[3]?.startsWith('m') ? 1_000_000 : match[3] ? 1_000 : 1
  const amount = Number(match[2].replace(/,/g, '')) * unit
  return amount >= 1_000 ? amount : null
}

function searchProducts(products: ProductResponse[], message: string) {
  const budget = readBudget(message)
  const wanted = terms(message.replace(/₦?\s*\d[\d,.]*\s*(k|m|million|thousand)\b/gi, ' ')).filter(
    (word) => !fillerWords.has(word) && !(budget && /^\d{4,}$/.test(word)),
  )
  const scored = products
    .filter((p) => !budget || (p.effectivePrice !== null && p.effectivePrice <= budget))
    .map((product) => {
      const own = new Set(
        terms(
          [product.name, product.brand, product.model, product.category, product.storage, product.colour, ...product.tags].join(' '),
        ),
      )
      return { product, score: wanted.filter((word) => own.has(word)).length }
    })
  const best = Math.max(0, ...scored.map(({ score }) => score))
  const found = scored
    .filter(({ score }) => (wanted.length ? score > 0 && score === best : true))
    .sort((a, b) => Number(b.product.inStock) - Number(a.product.inStock))
    .slice(0, 4)
    .map(({ product }) => product)
  const exact = best === wanted.length
  return { found, budget, named: wanted.length > 0, exact }
}

const orderStatusText: Record<string, string> = {
  PENDING: 'waiting for payment',
  AWAITING_PAYMENT: 'waiting for payment',
  READY_FOR_DISPATCH: 'packed and ready to ship',
}

export function answerWithoutAI(message: string, context: AssistantContext) {
  const { products, settings, shopper, supportWhatsApp } = context
  const text = message.toLowerCase()
  const contact = supportWhatsApp
    ? `our team on WhatsApp at +${supportWhatsApp}`
    : settings.supportEmail
      ? `our team at ${settings.supportEmail}`
      : 'our team through the Support page'
  const say = (reply: string, items: ProductResponse[] = []) => ({
    reply,
    productSlugs: items.map((product) => product.slug),
    missingProducts: [],
  })

  if (/\bmy (last |recent )?(order|package|parcel|purchase)|order status|where.{0,20}order|\bjg-\d/.test(text)) {
    if (!shopper) return say(`Please sign in to see your orders, or contact ${contact} with your order number.`)
    if (!shopper.orders) return say('I could not load your orders just now. Please open My orders in your account.')
    if (!shopper.orders.length) return say('You have no orders yet.')
    return say(
      `Here are your latest orders:\n${shopper.orders
        .slice(0, 3)
        .map((order) => {
          const status = orderStatusText[order.status] ?? order.status.toLowerCase().replaceAll('_', ' ')
          return `- ${order.orderNumber}: ${status}, ${formatNaira(order.total)}`
        })
        .join('\n')}`,
    )
  }
  if (/^\W*(hi|hello|hey|good (morning|afternoon|evening))\b\W*$/.test(text)) {
    return say('Hello! Tell me which gadget you want, your budget, or ask about delivery or your orders.')
  }
  if (/^\W*(thanks|thank you|ok|okay)\b/.test(text)) return say('You are welcome! Anything else you want to check?')
  if (/warrant|return|refund|exchange|swap/.test(text)) {
    return say(`I don't have those terms confirmed. Please ask ${contact}.`)
  }
  if (/battery (health|life|condition)|check.{0,20}battery/.test(text) && /how|check|good|what/.test(text)) {
    return say(
      'To check battery health:\n- iPhone: open Settings, then Battery, then Battery Health. 85% or more is good for a used phone; below 80% usually means it needs a new battery.\n- Android: look under Settings, then Battery. Some models only show it in the maker’s own app, such as Samsung Members.\nWe show battery health on our listings where it applies.',
    )
  }
  if (/\bimei\b|stolen|blocked phone|(check|inspect|test).{0,25}(used|second)/.test(text)) {
    return say(
      'Before buying any used phone:\n- Dial *#06# and make sure the IMEI matches the one in Settings.\n- Check that it is signed out of the old owner’s iCloud or Google account.\n- Test the screen, cameras, speakers, charging and calls.\nWe check the IMEI of the phones we sell.',
    )
  }
  if (/deliver|shipping|ship to|pay\b|payment|checkout|how.{0,25}(order|buy|purchase)/.test(text)) {
    const states = Object.entries(settings.stateDeliveryFees)
    const named = states.find(([state]) => text.includes(state.toLowerCase()))
    const fee = named
      ? `Delivery to ${named[0]} is ${formatNaira(named[1])}.`
      : settings.defaultDeliveryFee
        ? `Standard delivery is ${formatNaira(settings.defaultDeliveryFee)}${states.length ? '; some states differ' : ''}.`
        : 'The delivery fee is shown at checkout before you pay.'
    return say(
      [
        'Open a product, add it to your cart, then go to checkout and enter your delivery details.',
        fee,
        settings.freeDeliveryThreshold !== null
          ? `Orders from ${formatNaira(settings.freeDeliveryThreshold)} are delivered free.`
          : '',
        context.paymentsReady
          ? 'You pay securely online through Paystack.'
          : `Online payment is not switched on yet, so please contact ${contact} to buy.`,
      ]
        .filter(Boolean)
        .join('\n'),
    )
  }
  if (/contact|whatsapp|call you|phone number|email|speak|human|agent/.test(text)) {
    return say(`You can reach ${contact}.`)
  }

  const asksForAdvice =
    /\b(why|explain|compare|difference|versus|vs|better|fix|repair|won'?t|not \w+ing|problem|broken|cracked|slow|mean|worth)\b|\bhow (do|does|can|to|long|good)\b|\bwhat (is|are) (a|an|the)\b/.test(text)
  if (!asksForAdvice) {
    const { found, budget, named, exact } = searchProducts(products, message)
    if (found.length) {
      const within = budget ? ` within ${formatNaira(budget)}` : ''
      if (!named) return say(`Here are some of our gadgets${within}:`, found)
      if (exact) return say(`Here is what we have${within}:`, found)
      return say(`I could not find an exact match. The closest we have${within}:`, found)
    }
    return say(
      products.length
        ? `I could not find a match in our store right now. Ask ${contact} and they can check for you.`
        : `Nothing is listed in the store just yet. Ask ${contact} what is available.`,
    )
  }
  return say(
    `I can't answer that one right now, but ${contact} can help. I can still check products, prices, delivery and your orders.`,
  )
}
