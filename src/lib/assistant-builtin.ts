import { formatNaira } from '@/lib/catalog'
import type { AssistantContext, ChatMessage } from '@/lib/assistant'
import { answerAboutDevices } from '@/lib/device-answers'
import { findDevices } from '@/lib/devices'
import { buyingAdvice, deviceTypeIn, findGuide } from '@/lib/gadget-guides'
import { describePriceRange, describeRows, describeWholeList, findPricedModels } from '@/lib/price-list-answers'
import type { ProductResponse } from '@/lib/products'

/**
 * The store's own responder. It uses no AI service, so store questions are
 * always answered. It reads live data and the device library, and says so when
 * it cannot help.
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

export function answerWithoutAI(message: string, context: AssistantContext, history: ChatMessage[] = []) {
  const { products, settings, shopper, supportWhatsApp, priceList = [] } = context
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
  const named = findDevices(message)
  const namesDevice = named.mentions.length > 0 || named.unknown.length > 0
  const batteryQuestion = namesDevice ? /battery (health|condition)/ : /battery (health|life|condition)|check.{0,20}battery/
  if (batteryQuestion.test(text) && /how|check|good|what/.test(text)) {
    return say(
      'To check battery health:\n- iPhone: open Settings, then Battery, then Battery Health. 85% or more is good for a used phone; below 80% usually means it needs a new battery.\n- Android: look under Settings, then Battery. Some models only show it in the maker’s own app, such as Samsung Members.\nWe show battery health on our listings where it applies.',
    )
  }
  if (/\bimei\b|stolen|blocked phone|(check|inspect|test).{0,25}(used|second)/.test(text)) {
    return say(
      'Before buying any used phone:\n- Dial *#06# and make sure the IMEI matches the one in Settings.\n- Check that it is signed out of the old owner’s iCloud or Google account.\n- Test the screen, cameras, speakers, charging and calls.\nWe check the IMEI of the phones we sell.',
    )
  }
  // "How much is it?" refers to the model named earlier in the chat.
  const asksPrice = /how much|\bprices?\b|\bcost/.test(text)
  const pointsBack = asksPrice && text.length < 80 && /\b(it|its|that|this|they|them|one)\b/.test(text)
  let listed = findPricedModels(message, priceList)
  if (!listed.length && pointsBack) {
    for (const item of history.filter(({ role }) => role === 'user').reverse()) {
      listed = findPricedModels(item.content, priceList)
      if (listed.length) break
    }
  }
  const confirm = `Prices can change, so please confirm with ${contact} before you pay.`
  const priceReply = () => {
    const { found, exact } = searchProducts(products, message)
    const own = exact ? found : []
    return say(`${own.length ? 'We have this in the shop, shown below. ' : ''}On our price list:\n${describeRows(listed)}\n\n${confirm}`, own)
  }
  if (asksPrice && listed.length && !/deliver|shipping|ship to/.test(text)) return priceReply()
  if (priceList.length && /price ?list|list of prices/.test(text)) {
    return say(`Open Price list in the menu to see every item. In short:\n${describeWholeList(priceList)}\n\nTell me a model and I will give you its price. ${confirm}`)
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
  if (/contact|\bwhatsapp (number|line|you)|call you|phone number|email (address|you)|speak (to|with)|human|agent/.test(text)) {
    return say(`You can reach ${contact}.`)
  }

  // A listed product is a better answer than library specs when the shopper wants to buy.
  const wantsToBuy = /how much|price|\bcost|do you (have|sell)|in stock|available|\bbuy\b/.test(text)
  if (wantsToBuy && listed.length) return priceReply()
  if (namesDevice && (wantsToBuy || !named.mentions.length)) {
    const { found, exact } = searchProducts(products, message)
    if (found.length && exact) return say('Here is what we have:', found)
  }
  const aboutDevice = answerAboutDevices(message, history, context)
  if (aboutDevice && !named.mentions.length && !aboutDevice.items.length && listed.length) return priceReply()
  if (aboutDevice) {
    const help = !named.mentions.length && !aboutDevice.items.length && named.unknown.length ? ` You can ask ${contact}, or tell me your budget and I can suggest something else.` : ''
    return say(aboutDevice.reply + help, aboutDevice.items)
  }

  const advice = buyingAdvice(message)
  if (advice) {
    const budget = readBudget(message)
    const fits = products
      .filter((p) => p.inStock && deviceTypeIn(`${p.category} ${p.name}`.toLowerCase()) === advice.type)
      .filter((p) => !budget || (p.effectivePrice !== null && p.effectivePrice <= budget))
      .slice(0, 4)
    const kind = advice.type === 'phone' ? 'phones' : 'laptops'
    const within = budget ? ` within ${formatNaira(budget)}` : ''
    const range = describePriceRange(message, priceList, budget)
    return say(
      [
        `${advice.title}:\n${advice.advice.map((line) => `- ${line}`).join('\n')}`,
        `Models worth looking at: ${advice.examples.join(', ')}. Ask me about any of them.`,
        fits.length || range
          ? [fits.length ? `The ${kind} we have in stock${within} are below. Compare them with the points above.` : '', range].filter(Boolean).join('\n\n')
          : `We have no ${kind} in stock${within} right now. Ask ${contact} what is coming.`,
      ].join('\n\n'),
      fits,
    )
  }

  const asksForAdvice =
    /\b(why|explain|compare|difference|versus|vs|better|fix|repair|won'?t|not \w+ing|problem|broken|cracked|slow|mean|worth)\b|\bhow (do|does|can|to|long|good)\b|\bwhat (is|are) (a|an|the)\b/.test(text)
  const guide = asksForAdvice || /\bwhat\b|\bhow\b|\bis\b|\benough\b|\bneed\b|\bor\b|\bmy\b/.test(text) ? findGuide(message) : null
  if (guide) return say(guide)
  if (!asksForAdvice) {
    const { found, budget, named: asksForKind, exact } = searchProducts(products, message)
    const range = namesDevice ? '' : describePriceRange(message, priceList, budget)
    const withRange = (reply: string) => (range ? `${reply}\n\n${range}` : reply)
    if (found.length && (exact || !range)) {
      const within = budget ? ` within ${formatNaira(budget)}` : ''
      if (!asksForKind) return say(withRange(`Here are some of our gadgets${within}:`), found)
      if (exact) return say(withRange(`Here is what we have${within}:`), found)
      return say(`I could not find an exact match. The closest we have${within}:`, found)
    }
    if (range) return say(`${range}\n\n${confirm}`)
    return say(
      products.length
        ? `I could not find a match in our store right now. Ask ${contact} and they can check for you.`
        : `Nothing is listed in the store just yet. Ask ${contact} what is available.`,
    )
  }
  return say(
    `I can't answer that one right now, but ${contact} can help. I can tell you about a phone or laptop if you name the model, and check products, prices, delivery and your orders.`,
  )
}
