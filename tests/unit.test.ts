import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import {
  computeTotals,
  describeProductPricing,
  getEffectivePrice,
  needsVendorPrice,
  priceWithProfit,
  toKobo,
} from '../src/lib/pricing'
import { startingPriceList } from '../src/data/price-list'
import { describePrice, fullItemName, priceListSchema, searchPriceList } from '../src/lib/price-list'
import { hashPassword, verifyPassword } from '../src/lib/password'
import { allowedTransitions, canTransition, generateOrderNumber, storeTransitions } from '../src/lib/order-rules'
import { isDataDeletionRequest, parseIntent, searchTerms } from '../src/lib/whatsapp-intents'
import {
  readPriceFromText,
  readPriceOptions,
  readProductFromText,
  readProfit,
  readStockFromText,
  readVendorPriceOptions,
  withPriceList,
  withoutPrices,
} from '../src/lib/product-text'
import { PhotoStorageSettingsError, readCloudName, uploadProductImage } from '../src/lib/cloudinary'
import { isSeparateListing, readPhotosCommand } from '../src/lib/product-photos'
import { jsonLdHtml, productDescription, storeJsonLd } from '../src/lib/seo'
import { verifyPaystackSignature } from '../src/lib/paystack'
import {
  checkoutSchema,
  normalizePhone,
  passwordSchema,
  registerSchema,
} from '../src/lib/validation'
import { ObjectId } from 'mongodb'
import {
  parseProductInput,
  toProductResponse,
  type ProductDocument,
  type ProductResponse,
} from '../src/lib/products'
import {
  buildSystemPrompt,
  parseChatRequest,
  pickDetailedProducts,
  readReply,
  type AssistantContext,
} from '../src/lib/assistant'
import { AIError, aiJson, clearPausedProviders, type AIMessage } from '../src/lib/ai'
import { answerWithoutAI } from '../src/lib/assistant-builtin'
import { readBudget } from '../src/lib/budget'
import { answerFromPriceList, findPricedModels } from '../src/lib/price-list-answers'
import { devices, findDevices, intelGenerations, spec, specNumber } from '../src/lib/devices'
import { suggestedModels } from '../src/lib/gadget-guides'
import { defaultSettings } from '../src/lib/settings'
import type { OrderDocument } from '../src/types/order'
import { orderStatuses } from '../src/types/order'

test('effective price uses discount only when sale is on and lower', () => {
  assert.equal(getEffectivePrice({ price: 100_000 }), 100_000)
  assert.equal(getEffectivePrice({ price: 100_000, isOnSale: true, discountPrice: 80_000 }), 80_000)
  assert.equal(getEffectivePrice({ price: 100_000, isOnSale: false, discountPrice: 80_000 }), 100_000)
  assert.equal(getEffectivePrice({ price: 100_000, isOnSale: true, discountPrice: 120_000 }), 100_000)
  assert.equal(getEffectivePrice({ price: 0 }), null)
  assert.equal(getEffectivePrice({ price: null }), null)
})

test('discount percent and strike-through reference', () => {
  const p = describeProductPricing({ price: 100_000, isOnSale: true, discountPrice: 75_000 })
  assert.equal(p.discountPercent, 25)
  assert.equal(p.compareAtPrice, 100_000)
  const q = describeProductPricing({ price: 90_000, compareAtPrice: 120_000 })
  assert.equal(q.discountPercent, 25)
  assert.equal(describeProductPricing({ price: 50_000 }).discountPercent, null)
})

test('availability: legacy products are purchasable; tracked stock gates purchase', () => {
  assert.equal(describeProductPricing({ price: 1000 }).inStock, true) // legacy, no inventory fields
  assert.equal(describeProductPricing({ price: 1000, trackInventory: true, stockQuantity: 0 }).inStock, false)
  const low = describeProductPricing({ price: 1000, trackInventory: true, stockQuantity: 2, lowStockThreshold: 3 })
  assert.equal(low.inStock, true)
  assert.equal(low.lowStock, true)
  assert.equal(describeProductPricing({ price: 1000, availability: 'out_of_stock' }).inStock, false)
  assert.equal(describeProductPricing({ price: 1000, trackInventory: false, stockQuantity: 0 }).inStock, true)
})

test('totals and kobo conversion are exact integers', () => {
  const t = computeTotals([{ unitPrice: 85_000, quantity: 2 }, { unitPrice: 1_500, quantity: 1 }], 3_000, 500)
  assert.deepEqual(t, { subtotal: 171_500, deliveryFee: 3_000, discount: 500, total: 174_000 })
  assert.equal(toKobo(174_000), 17_400_000)
  assert.throws(() => toKobo(10.5))
  assert.throws(() => toKobo(-1))
})

test('passwords are hashed with scrypt and verify correctly', async () => {
  const hash = await hashPassword('Sup3rSecret')
  assert.ok(hash.startsWith('scrypt$'))
  assert.ok(!hash.includes('Sup3rSecret'))
  assert.equal(await verifyPassword('Sup3rSecret', hash), true)
  assert.equal(await verifyPassword('wrong-pass1', hash), false)
  assert.equal(await verifyPassword('x', 'garbage'), false)
  assert.notEqual(await hashPassword('Sup3rSecret'), hash) // unique salts
})

test('order status machine: PAID unreachable except by payment; terminal states are final', () => {
  assert.equal(canTransition('PENDING', 'PAID'), false)
  assert.equal(canTransition('AWAITING_PAYMENT', 'PAID'), false)
  assert.equal(canTransition('PAID', 'SHIPPED'), true)
  assert.equal(canTransition('PAID', 'DELIVERED'), false) // the buyer cannot confirm before it ships
  assert.equal(canTransition('SHIPPED', 'DELIVERED'), true)
  assert.deepEqual(storeTransitions('PAID'), ['SHIPPED', 'CANCELLED', 'REFUNDED'])
  assert.deepEqual(storeTransitions('SHIPPED'), ['REFUNDED']) // receipt is the buyer's to confirm
  assert.equal(canTransition('SHIPPED', 'CANCELLED'), false)
  assert.equal(canTransition('DELIVERED', 'REFUNDED'), true)
  assert.deepEqual(allowedTransitions.CANCELLED, [])
  assert.deepEqual(allowedTransitions.REFUNDED, [])
  for (const s of orderStatuses) assert.ok(s in allowedTransitions, `missing ${s}`)
})

test('order numbers are well-formed and effectively unique', () => {
  const seen = new Set<string>()
  for (let i = 0; i < 5000; i++) {
    const n = generateOrderNumber(new Date('2026-12-18T10:00:00Z'))
    assert.match(n, /^JG-261218-[A-Z2-9]{6}$/)
    seen.add(n)
  }
  assert.equal(seen.size, 5000)
})

test('WhatsApp intents: admin-style words from a customer are just searches', () => {
  assert.deepEqual(parseIntent('APPROVE'), { type: 'search', query: 'approve' })
  assert.deepEqual(parseIntent('publish'), { type: 'search', query: 'publish' })
  assert.deepEqual(parseIntent('EDIT price 1'), { type: 'search', query: 'edit price 1' })
  assert.deepEqual(parseIntent('add 2'), { type: 'add', index: 2, quantity: 1 })
  assert.deepEqual(parseIntent('add 1 x 3'), { type: 'add', index: 1, quantity: 3 })
  assert.deepEqual(parseIntent('ADD 1 99'), { type: 'add', index: 1, quantity: 5 }) // capped
  assert.deepEqual(parseIntent('Checkout'), { type: 'checkout' })
  assert.deepEqual(parseIntent('confirm'), { type: 'confirm' })
  assert.deepEqual(parseIntent('hi'), { type: 'help' })
  assert.equal(searchTerms('do you have iPhone 13 in stock?'), 'iphone 13')
})

test('Paystack signature: HMAC-SHA512 of raw body, constant-time compare', () => {
  process.env.PAYSTACK_SECRET_KEY = 'sk_test_unit'
  const body = JSON.stringify({ event: 'charge.success', data: { reference: 'JG-1' } })
  const good = createHmac('sha512', 'sk_test_unit').update(body).digest('hex')
  assert.equal(verifyPaystackSignature(body, good), true)
  assert.equal(verifyPaystackSignature(body + ' ', good), false) // body tampered
  assert.equal(verifyPaystackSignature(body, good.replace(/.$/, good.endsWith('0') ? '1' : '0')), false)
  assert.equal(verifyPaystackSignature(body, null), false)
  assert.equal(verifyPaystackSignature(body, 'short'), false)
  const wrongKey = createHmac('sha512', 'sk_test_other').update(body).digest('hex')
  assert.equal(verifyPaystackSignature(body, wrongKey), false)
  process.env.PAYSTACK_SECRET_KEY = ' sk_test_unit\n' // pasted with stray whitespace
  assert.equal(verifyPaystackSignature(body, good), true)
  delete process.env.PAYSTACK_SECRET_KEY
  assert.equal(verifyPaystackSignature(body, good), false) // unconfigured => reject
})

test('validation: registration, phone normalisation, checkout', () => {
  assert.equal(passwordSchema.safeParse('short1').success, false)
  assert.equal(passwordSchema.safeParse('allletters').success, false)
  assert.equal(passwordSchema.safeParse('GoodPass12').success, true)
  const r = registerSchema.parse({ name: 'Ada Obi', email: '  ADA@Example.COM ', password: 'GoodPass12' })
  assert.equal(r.email, 'ada@example.com')
  assert.equal('role' in r, false) // role can never be supplied
  assert.equal(normalizePhone('0803 123 4567'), '2348031234567')
  assert.equal(normalizePhone('+234 803 123 4567'), '2348031234567')
  const ok = checkoutSchema.safeParse({
    customer: { name: 'Ada', email: 'a@b.co', phone: '08031234567' },
    delivery: { address: '12 Test Street', city: 'Bauchi', state: 'Bauchi' },
    idempotencyKey: 'abcdefghijklmnop',
  })
  assert.equal(ok.success, true)
  // checkout schema has no price/total/items fields: browser cannot inject them
  const injected = checkoutSchema.parse({
    customer: { name: 'Ada', email: 'a@b.co', phone: '08031234567' },
    delivery: { address: '12 Test Street', city: 'Bauchi', state: 'Bauchi' },
    idempotencyKey: 'abcdefghijklmnop',
    total: 1,
    items: [{ price: 1 }],
  } as never)
  assert.equal('total' in injected, false)
  assert.equal('items' in injected, false)
})

test('product parsing: legacy products pass; new inventory/sale fields validated', () => {
  const legacy = parseProductInput({ name: 'iPhone 12', category: 'Smartphones', price: 250000, status: 'published' })
  assert.ok('data' in legacy)
  const withInv = parseProductInput({
    name: 'iPhone 13', category: 'Smartphones', price: 300000, status: 'published',
    trackInventory: true, stockQuantity: 5, isOnSale: true, discountPrice: 280000, compareAtPrice: 320000,
    specifications: { Display: '6.1 inch OLED' },
  })
  assert.ok('data' in withInv)
  if ('data' in withInv) {
    assert.equal(withInv.data.stockQuantity, 5)
    assert.equal(withInv.data.discountPrice, 280000)
  }
  const bad = (extra: Record<string, unknown>) =>
    parseProductInput({ name: 'x', category: 'c', price: 1000, status: 'draft', ...extra })
  assert.ok('error' in bad({ stockQuantity: -1 }))
  assert.ok('error' in bad({ discountPrice: 2000 })) // not lower than price
  assert.ok('error' in bad({ price: 1000, stockQuantity: 1.5 }))
  assert.ok('error' in bad({ availability: 'maybe' }))
  assert.ok('error' in bad({ isFeatured: 'yes' }))
  assert.ok('error' in bad({ specifications: { a: 5 } }))
})

const listed = (over: Partial<ProductDocument>) =>
  toProductResponse({
    _id: new ObjectId(), name: 'iPhone 13', slug: 'iphone-13', description: '', price: 500_000,
    category: 'Phones', brand: 'Apple', tags: [], storage: '128GB', colour: 'Blue',
    createdAt: new Date(), updatedAt: new Date(), ...over,
  } as ProductDocument)

const promptFor = (products: ProductResponse[], over: Partial<AssistantContext> = {}) =>
  buildSystemPrompt({
    products, detailed: products, settings: defaultSettings, supportWhatsApp: '', paymentsReady: true,
    shopper: null, today: '2026-12-22', ...over,
  })

test('assistant: a long earlier reply does not end the chat', () => {
  const parsed = parseChatRequest({
    message: 'and the battery?', conversationId: 'c1',
    history: [{ role: 'assistant', content: 'x'.repeat(4000) }],
  })
  assert.ok(!('error' in parsed))
  assert.equal(parsed.history[0].content.length, 2500)
  assert.ok('error' in parseChatRequest({ message: ' ', conversationId: 'c1' }))
  assert.ok('error' in parseChatRequest({ message: 'hi', conversationId: 'c1', history: [{ role: 'system', content: 'x' }] }))
})

test('assistant: quotes the sale price and real stock', () => {
  const prompt = promptFor([
    listed({ isOnSale: true, discountPrice: 450_000, trackInventory: true, stockQuantity: 2 }),
  ])
  assert.match(prompt, /"priceNaira":450000,"regularPriceNaira":500000,"stock":"in stock, 2 left"/)
})

test('assistant: order facts leave out contact details and internal notes', () => {
  const order = {
    orderNumber: 'JG-1', createdAt: new Date(), status: 'SHIPPED', paymentStatus: 'PAID',
    items: [{ quantity: 1, name: 'iPhone 13' }], deliveryFee: 0, total: 500_000,
    statusHistory: [{ status: 'SHIPPED', at: new Date(), by: 'admin', note: 'secret-note' }],
    delivery: { address: 'secret-street', phone: 'secret-phone' },
    customer: { email: 'secret-email' }, internalNotes: [{ note: 'secret-note' }], accessToken: 'secret-token',
  } as unknown as OrderDocument
  const prompt = promptFor([], { shopper: { firstName: 'Ada', orders: [order] } })
  assert.match(prompt, /JG-1/)
  assert.doesNotMatch(prompt, /secret-/)
})

test('assistant: a large catalogue sends full details only for related products', () => {
  const many = Array.from({ length: 60 }, (_, i) =>
    listed({ name: `Speaker ${i + 100}`, slug: `s${i}`, brand: 'JBL', category: 'Audio' }))
  const phone = listed({})
  assert.deepEqual(pickDetailedProducts([...many, phone], 'is the iphone 13 good?').map((p) => p.slug), ['iphone-13'])
  assert.equal(pickDetailedProducts([phone], 'hello').length, 1)
})

test('assistant: only real products become cards, listed ones are never "missing"', () => {
  const result = readReply(
    { reply: ' Hi ', productSlugs: ['iphone-13', 'made-up'], missingProducts: ['iPhone 13 128GB', 'Pixel 10'] },
    [listed({})],
  )
  assert.deepEqual(result?.products.map((p) => p.slug), ['iphone-13'])
  assert.deepEqual(result?.missingProducts, ['Pixel 10'])
  assert.equal(readReply({ reply: '' }, []), null)
})

test('ai: moves to the next free service, skips a whole account that needs a card', async () => {
  const realFetch = globalThis.fetch
  const names = ['AI_GATEWAY_API_KEY', 'GROQ_API_KEY', 'OPENAI_API_KEY'] as const
  const saved = names.map((name) => process.env[name])
  names.forEach((name) => (process.env[name] = 'test'))
  const tried: string[] = []
  let groqWorks = true
  globalThis.fetch = (async (url: unknown, init: RequestInit) => {
    tried.push(`${new URL(String(url)).hostname} ${JSON.parse(String(init.body)).model}`)
    if (String(url).includes('vercel')) {
      return Response.json({ error: { type: 'customer_verification_required' } }, { status: 403 })
    }
    if (String(url).includes('groq') && groqWorks) {
      return Response.json({ choices: [{ message: { content: '{"ok":true}' } }] })
    }
    return Response.json({ error: { code: 'credit_balance_exhausted' } }, { status: 429 })
  }) as typeof fetch
  const call = (content: AIMessage['content'] = 'hi') =>
    aiJson({ messages: [{ role: 'user', content }], schemaName: 's', schema: {}, maxTokens: 10, timeoutMs: 1000 })
  try {
    clearPausedProviders()
    assert.deepEqual(await call(), { ok: true })
    assert.deepEqual(tried, ['ai-gateway.vercel.sh openai/gpt-6-luna', 'api.groq.com openai/gpt-oss-120b'])

    // The service that needs a card is not asked again straight away.
    tried.length = 0
    await call()
    assert.deepEqual(tried, ['api.groq.com openai/gpt-oss-120b'])

    // Photos never go to a text-only model.
    tried.length = 0
    clearPausedProviders()
    groqWorks = false
    await assert.rejects(
      call([{ type: 'image_url', image_url: { url: 'x' } }]),
      (error: AIError) => error.failures.map((f) => f.reason).join() === 'needs_card,request_rejected,no_credit',
    )
    assert.ok(!tried.some((entry) => entry.includes('groq')))
  } finally {
    clearPausedProviders()
    globalThis.fetch = realFetch
    names.forEach((name, i) => {
      if (saved[i] === undefined) delete process.env[name]
      else process.env[name] = saved[i]
    })
  }
})

test('built-in responder: answers store questions from live data', () => {
  const products = [
    listed({}),
    listed({ name: 'HP EliteBook 840', slug: 'hp', brand: 'HP', category: 'Laptops', price: 300_000 }),
  ]
  const context: AssistantContext = {
    products, detailed: products, settings: { ...defaultSettings, stateDeliveryFees: { Lagos: 3000 } },
    supportWhatsApp: '234800', paymentsReady: true, shopper: null, today: '2026-12-22',
  }
  const ask = (message: string, over: Partial<AssistantContext> = {}) =>
    answerWithoutAI(message, { ...context, ...over })

  assert.deepEqual(ask('How much is the iPhone 13?').productSlugs, ['iphone-13'])
  assert.deepEqual(ask('do you have laptops').productSlugs, ['hp'])
  assert.deepEqual(ask('something under 350k').productSlugs, ['hp'])
  assert.equal(ask('What gadgets do you have in stock?').productSlugs.length, 2)
  assert.deepEqual(ask('do you have a PlayStation').productSlugs, [])
  assert.match(ask('iphone 15 pro max').reply, /A17 Pro[^]*do not have it listed/)
  assert.match(ask('my phone is not charging').reply, /another cable/)
  assert.match(ask('explain how rockets work').reply, /can't answer that one right now/)
  assert.match(ask('how much is delivery to Lagos').reply, /Lagos is ₦3,000/)
  assert.match(ask('where is my order').reply, /sign in/)
  assert.match(ask('is there a warranty').reply, /don't have those terms confirmed/)
  assert.match(ask('why is my laptop slow').reply, /SSD/)
  const order = { orderNumber: 'JG-9', status: 'SHIPPED', total: 5000 } as unknown as OrderDocument
  assert.match(ask('where is my order', { shopper: { firstName: 'Ada', orders: [order] } }).reply, /JG-9: shipped/)
})

test('built-in responder: reads budgets but not model numbers', () => {
  assert.equal(readBudget('under 300k'), 300_000)
  assert.equal(readBudget('₦450,000 phones'), 450_000)
  assert.equal(readBudget('1.2m laptop'), 1_200_000)
  assert.equal(readBudget('iphone 13'), null)
})

test('whatsapp: data deletion requests are recognised, product messages are not', () => {
  for (const text of ['Delete my data', 'please delete my account', 'DELETE  MY DATA.']) assert.equal(isDataDeletionRequest(text), true, text)
  for (const text of ['remove 1', 'data cable', 'delete my data from an old iPhone before I sell it']) assert.equal(isDataDeletionRequest(text), false, text)
})

test('device library: entries are complete and plausible', () => {
  assert.ok(devices.length > 1200)
  assert.equal(new Set(devices.map((d) => d.name.toLowerCase())).size, devices.length)
  for (const device of devices) {
    assert.ok(device.specs.length >= 2 && device.specs.every((line) => /^[A-Z][\w ]+: \S/.test(line)), device.name)
    assert.ok(device.year === null || (device.year >= 2006 && device.year <= 2026), device.name)
    const { mentions, unknown } = findDevices(device.name)
    assert.ok(mentions.length === 1 && mentions[0].options.includes(device) && !unknown.length, device.name)
    if (device.type !== 'phone') continue
    const battery = specNumber(device, 'Battery')
    assert.ok(!battery || (battery >= 1500 && battery <= 9000), device.name)
    assert.ok(specNumber(device, 'RAM') <= 24, device.name)
  }
  for (const name of suggestedModels) assert.ok(devices.some((d) => d.name === name), name)
  // Spot checks of well-known models.
  const byName = (name: string) => devices.find((d) => d.name === name)!
  assert.match(spec(byName('iPhone 13'), 'Processor'), /A15/)
  assert.equal(spec(byName('Samsung Galaxy S21'), 'Battery'), '4,000 mAh')
  assert.match(spec(byName('Dell Latitude 5510'), 'RAM'), /^up to 32 GB/)
  assert.deepEqual(intelGenerations(byName('HP EliteBook 840 G5')), [7, 8])
})

test('device library: understands how shoppers write model names', () => {
  const names = (message: string) => findDevices(message).mentions.map((m) => m.options[0].name)
  assert.deepEqual(names('Compare iphone13promax and s21+'), ['iPhone 13 Pro Max', 'Samsung Galaxy S21+'])
  assert.deepEqual(names('iphone 13 or 14 pro'), ['iPhone 13', 'iPhone 14 Pro'])
  assert.deepEqual(names('hp 840 g5 vs x1 carbon 9th gen'), ['HP EliteBook 840 G5', 'Lenovo ThinkPad X1 Carbon Gen 9'])
  assert.deepEqual(names('m1 macbook air'), ['MacBook Air 13-inch (M1, 2020)'])
  assert.deepEqual(names('laptop under 300k with 8gb ram'), [])
  // A model the library lacks is never mistaken for a similar one.
  for (const name of ['iPhone 13 Ultra', 'Infinix Note 12', 'Itel A70']) {
    assert.deepEqual(findDevices(name), { mentions: [], unknown: [name] })
  }
})

test('built-in responder: answers device questions from the library', () => {
  const products = [listed({ name: 'Dell Latitude 5510 Business Laptop', slug: 'dell', brand: 'Dell', model: 'Latitude 5510', category: 'Laptop', price: 320_000 })]
  const context: AssistantContext = {
    products, detailed: products, settings: defaultSettings,
    supportWhatsApp: '234800', paymentsReady: true, shopper: null, today: '2026-12-22',
  }
  const ask = (message: string, history: string[] = []) =>
    answerWithoutAI(message, context, history.map((content) => ({ role: 'user' as const, content })))

  const compared = ask('Compare iPhone 13 and Galaxy S21')
  assert.match(compared.reply, /3,227 mAh[^]*4,000 mAh/)
  assert.match(ask('what about the battery, which one is better?', ['Compare iPhone 13 and Galaxy S21']).reply, /3,227 mAh/)
  assert.match(ask('which has the better battery?', ['Compare iPhone 13 and Galaxy S21']).reply, /3,227 mAh/)
  assert.match(ask('iphone or android which is better', ['iphone xr']).reply, /iPhone or Android\?/)
  assert.match(ask('Infinix Hot 40i specs').reply, /do not have the specs of the Infinix Hot 40i/)
  assert.match(ask('macbook air').reply, /Which one do you mean/)

  const dell = ask('is the Dell Latitude 5510 good for programming')
  assert.deepEqual(dell.productSlugs, ['dell'])
  assert.match(dell.reply, /supported by Windows 11[^]*For programming/)
  assert.deepEqual(ask('best laptop for school under 400k').productSlugs, ['dell'])
  assert.deepEqual(ask('best laptop for school under 100k').productSlugs, [])
  assert.ok(ask('compare macbook pro 16-inch 2019, hp zbook 15 g6 and thinkpad e530').reply.length < 4000)
})

test('product text: prices are read with k and m, and never cut short', () => {
  assert.equal(readPriceFromText('Price: ₦85,000'), 85_000)
  assert.equal(readPriceFromText('iPhone 13 ₦350k'), 350_000)
  assert.equal(readPriceFromText('price 1.2m'), 1_200_000)
  assert.equal(readPriceFromText('N350,000 last'), 350_000)
  assert.equal(readPriceFromText('iPhone 13 128GB'), null)
  assert.equal(readPriceFromText('Nokia N95'), null)
})

test('product text: a labelled listing is read without AI', () => {
  const details = readProductFromText({
    message: 'Name: iPhone 13 128GB\nPrice: ₦350,000\nCategory: Phones\nCondition: UK used\nDescription: Clean, with charger',
    hasImages: false,
  })
  assert.deepEqual(
    [details.name, details.price, details.category, details.condition, details.description, details.storage],
    ['iPhone 13 128GB', 350_000, 'Phones', 'UK used', 'Clean, with charger', '128GB'],
  )
})

test('product text: a short caption is read, and missing details are filled in later', () => {
  const caption = readProductFromText({ message: 'iPhone 13 128GB, 350000, black, UK used', hasImages: true })
  assert.deepEqual(
    [caption.name, caption.price, caption.category, caption.colour, caption.condition],
    ['iPhone 13 128GB', 350_000, 'Phone', 'black', 'UK used'],
  )

  const laptop = readProductFromText({ message: 'HP EliteBook 840 8GB RAM 256GB SSD', hasImages: true })
  assert.deepEqual([laptop.category, laptop.storage, laptop.price], ['Laptop', '256GB SSD', null])
  assert.equal(readProductFromText({ message: '250k', hasImages: true, existingProduct: laptop }).price, 250_000)

  const unknown = readProductFromText({ message: 'Sony A6400, ₦900,000', hasImages: true })
  assert.equal(unknown.category, '')
  const answered = readProductFromText({ message: 'Cameras', hasImages: true, existingProduct: unknown })
  assert.deepEqual([answered.name, answered.category, answered.price], ['Sony A6400', 'Cameras', 900_000])
})

test('product text: chat messages do not become products, and edits keep other details', () => {
  assert.equal(readProductFromText({ message: 'good morning', hasImages: false }).name, '')
  const existing = { name: 'iPhone 13', price: 350_000, category: 'Phone', colour: 'black' }
  const edited = readProductFromText({ message: 'Price: ₦340,000', hasImages: true, existingProduct: existing })
  assert.deepEqual([edited.name, edited.price, edited.category, edited.colour], ['iPhone 13', 340_000, 'Phone', 'black'])
})

test('product photos: the PHOTOS command is told apart from ordinary captions', () => {
  assert.equal(readPhotosCommand('PHOTOS Dell Latitude 5510'), 'Dell Latitude 5510')
  assert.equal(readPhotosCommand('photos: Dell Latitude 5510'), 'Dell Latitude 5510')
  assert.equal(readPhotosCommand('Add photos to Dell Latitude 5510'), 'Dell Latitude 5510')
  for (const text of ['Photos of the back', 'photo of the charger', 'photos', 'Photos are coming', 'iPhone 13, 350k', 'Name: iPhone 13\nPrice: 350k']) {
    assert.equal(readPhotosCommand(text), '', text)
  }
})

test('product photos: only a complete, different caption starts another product', () => {
  assert.equal(isSeparateListing({ name: 'Samsung S21', price: 250_000 }, { name: 'iPhone 13' }), true)
  assert.equal(isSeparateListing({ name: 'iPhone 13.', price: 340_000 }, { name: 'iPhone 13' }), false)
  assert.equal(isSeparateListing({ name: 'Back view', price: null }, { name: 'iPhone 13' }), false)
  assert.equal(isSeparateListing({ name: 'iPhone 13', price: 350_000 }, { name: '' }), false)
})

test('product text: a forwarded caption with two prices and a stock count', () => {
  const details = readProductFromText({
    hasImages: true,
    message: 'HP Notebook 250 G7\n\nIntel Celeron/Amd Antlon Silver\n500gb HDD/128GB SSD\n 4GB RAM\n15 inches\nPRICE 500GB -  140k\nPRICE 128GB -155k\n20 pieces available',
  })
  assert.equal(details.name, 'HP Notebook 250 G7')
  assert.equal(details.category, 'Laptop')
  assert.equal(details.price, 140_000)
  assert.equal(details.storage, '500GB HDD')
  assert.equal(details.stock, 20)
  assert.equal(
    details.description,
    'Intel Celeron/Amd Antlon Silver\n500gb HDD/128GB SSD\n4GB RAM\n15 inches',
  )
  assert.deepEqual(details.priceOptions, [
    { storage: '500GB HDD', price: 140_000 },
    { storage: '128GB SSD', price: 155_000 },
  ])
  const colour = readProductFromText({ hasImages: true, existingProduct: details, message: 'Colour: Silver' })
  assert.deepEqual(colour.priceOptions, details.priceOptions)
  const again = readProductFromText({
    hasImages: true, existingProduct: details, message: 'PRICE 500GB - 145k\nPRICE 128GB - 160k',
  })
  assert.equal(again.price, 145_000)
  assert.equal(again.priceOptions?.[1].price, 160_000)
  const single = readProductFromText({ hasImages: true, existingProduct: details, message: 'Price: ₦150,000' })
  assert.equal(single.price, 150_000)
  assert.equal(single.priceOptions, undefined)
})

test('profit: cheaper products get a bigger share, always 20 to 50 percent', () => {
  assert.deepEqual(priceWithProfit(10_000), { percent: 50, price: 15_000, profit: 5_000 })
  assert.equal(priceWithProfit(20_000).percent, 40)
  assert.equal(priceWithProfit(50_000).percent, 30)
  assert.deepEqual(priceWithProfit(350_000), { percent: 20, price: 420_000, profit: 70_000 })
  assert.equal(priceWithProfit(140_000, 35).price, 189_000)
  assert.equal(priceWithProfit(12_345, 20).price, 14_900)
  assert.equal(needsVendorPrice({ status: 'pending', publishedAt: null }), true)
  assert.equal(needsVendorPrice({ status: 'draft', publishedAt: new Date() }), false)
  assert.equal(needsVendorPrice({ status: 'pending', vendorPrice: 5_000 }), false)
})

test('profit: the selling price is worked out from the vendor price, which stays private', () => {
  const parsed = parseProductInput({ name: 'HP 250', category: 'Laptop', price: 1, vendorPrice: 140_000, profitPercent: null })
  assert.ok('data' in parsed)
  assert.equal(parsed.data.price, 182_000)
  assert.ok('error' in parseProductInput({ name: 'HP 250', vendorPrice: 140_000, profitPercent: 10 }))
  assert.ok('error' in parseProductInput({ name: 'HP 250', vendorPrice: -5 }))
  const document = {
    ...parsed.data, _id: new ObjectId(), createdAt: new Date(), updatedAt: new Date(),
    vendorPriceOptions: [{ storage: '500GB', price: 140_000 }],
  }
  assert.doesNotMatch(JSON.stringify(toProductResponse(document)), /140000|vendor|profit/i)
  assert.equal(toProductResponse(document, true).vendorPrice, 140_000)
})

test('profit: shoppers never read the vendor price in the text', () => {
  const list = withPriceList('Clean laptop', [
    { storage: '500GB', price: 140_000 }, { storage: '128GB', price: 155_000 },
  ], 30)
  assert.equal(list, 'Clean laptop\n\nPrices:\n500GB: ₦182,000\n128GB: ₦201,500')
  assert.equal(withPriceList(list, [], 30), 'Clean laptop')
  assert.deepEqual(readVendorPriceOptions({ description: 'Prices:\n500GB: ₦140,000\n128GB: ₦155,000' }).map((o) => o.price), [140_000, 155_000])
  assert.equal(withoutPrices('Clean, going for 140k, with charger', [140_000]), 'Clean, with charger')
  assert.equal(withoutPrices('HP 250 G7 140,000', [140_000]), 'HP 250 G7')
  assert.equal(withoutPrices('Neat unit\nLast price: ₦130k only\n4GB RAM', [140_000]), 'Neat unit\n4GB RAM')
  const specs = 'Dell Latitude 5510, 4K screen, 5000mAh, 10,000 songs, for 2022'
  assert.equal(withoutPrices(specs, [140_000]), specs)
})

test('profit: the PROFIT command and line are read', () => {
  assert.deepEqual(readProfit('PROFIT 35'), { percent: 35, invalid: false, rest: '' })
  assert.deepEqual(readProfit('HP 250, 140k\nProfit: 25%'), { percent: 25, invalid: false, rest: 'HP 250, 140k' })
  assert.equal(readProfit('profit 90').invalid, true)
  assert.deepEqual(readProfit('Price: 140k'), { percent: null, invalid: false, rest: 'Price: 140k' })
})

test('product text: sizes, years and single prices are not mistaken for options', () => {
  assert.deepEqual(readPriceOptions('iPhone 13 128GB\n128GB 2022\n8GB RAM'), [])
  assert.deepEqual(readPriceOptions('256GB: ₦400,000'), [{ storage: '256GB', price: 400_000 }])
  assert.equal(readStockFromText('iPhone 13 128GB, 350k'), null)
  assert.equal(readStockFromText('5 in stock'), 5)
})

test('cloudinary: the cloud name is found in the line Cloudinary shows', () => {
  assert.equal(readCloudName(' dab12cd3e '), 'dab12cd3e')
  assert.equal(readCloudName('CLOUDINARY_URL=cloudinary://<your_api_key>:<your_api_secret>@dab12cd3e'), 'dab12cd3e')
  assert.equal(readCloudName(undefined), '')
})

test('cloudinary: refused details name the setting to correct, without repeating a key', async () => {
  const realFetch = globalThis.fetch
  const saved = { ...process.env }
  Object.assign(process.env, { CLOUDINARY_CLOUD_NAME: 'wrong', CLOUDINARY_API_KEY: '123', CLOUDINARY_API_SECRET: 's' })
  const media = { bytes: Buffer.from('x'), mimeType: 'image/jpeg', filename: 'x.jpg' }
  try {
    for (const [message, expected] of [
      ['Invalid cloud_name wrong', /CLOUDINARY_CLOUD_NAME/],
      ['Invalid api_key 123', /^(?!.*123).*CLOUDINARY_API_KEY/],
      ['Invalid Signature abc. String to sign - x', /CLOUDINARY_API_SECRET/],
    ] as const) {
      globalThis.fetch = async () => Response.json({ error: { message } }, { status: 401 })
      await assert.rejects(uploadProductImage(media, 'id'), (error: Error) =>
        error instanceof PhotoStorageSettingsError && expected.test(error.message))
    }
  } finally {
    globalThis.fetch = realFetch
    process.env = saved
  }
})

test('search descriptions lead with the name and price and stay short', () => {
  const product = { name: 'HP ProBook', description: 'Intel Celeron\n128GB SSD\n\nTouchscreen', effectivePrice: 150000, condition: '' }
  assert.equal(productDescription(product), 'Buy HP ProBook for ₦150,000 at JUSTGadget, Nigeria. Intel Celeron, 128GB SSD, Touchscreen')
  assert.equal(productDescription({ ...product, description: '', effectivePrice: null }), 'Buy HP ProBook at JUSTGadget, Nigeria.')
  const long = productDescription({ ...product, description: 'very good laptop '.repeat(30) })
  assert.ok(long.length <= 160 && long.endsWith('…'))
})

test('store details for Google name the store and only list a phone number that exists', () => {
  const data = storeJsonLd('https://example.com', '2348012345678')
  assert.equal(data['@graph'][0].name, 'JUSTGadget')
  assert.match(JSON.stringify(data), /\+2348012345678/)
  assert.doesNotMatch(JSON.stringify(storeJsonLd('https://example.com', '')), /contactPoint/)
  assert.doesNotMatch(jsonLdHtml({ name: '</script>' }).__html, /</)
})

test('the price list opens valid, and shoppers can find a model by typing part of it', () => {
  assert.deepEqual(priceListSchema.parse(startingPriceList), startingPriceList)
  const names = (query: string, brand?: string) => searchPriceList(startingPriceList, query, brand).flatMap((s) => s.items.map((i) => i.name))
  assert.deepEqual(names('samsung s22'), ['S22 (256GB)'])
  assert.deepEqual(names('iphone 14 pro max 128'), ['iPhone 14 Pro Max (128GB, Sealed)'])
  assert.deepEqual(names('s22', 'iPhone'), [])
  assert.equal(names('8gb').includes('A35 (128GB)'), false)
})

test('built-in responder: answers from the price list, and never with another model’s price', () => {
  const products = [listed({}), listed({ name: 'HP EliteBook 840', slug: 'hp', brand: 'HP', category: 'Laptops', price: 300_000 })]
  const context: AssistantContext = {
    products, detailed: products, priceList: startingPriceList, settings: defaultSettings,
    supportWhatsApp: '234800', paymentsReady: true, shopper: null, today: '2026-12-29',
  }
  const ask = (message: string, history: string[] = []) =>
    answerWithoutAI(message, context, history.map((content) => ({ role: 'user' as const, content })))
  const prices = (message: string, history?: string[]) => ask(message, history).reply.match(/: ₦[\d,]+/g)?.map((p) => p.slice(2)) ?? []

  assert.deepEqual(prices('how much is iphone 13 pro max 256gb'), ['₦655,000'])
  assert.deepEqual(prices('Iphone13promax price'), ['₦655,000', '₦610,000'])
  assert.deepEqual(prices('price of samsung a57'), ['₦608,000', '₦620,000'])
  assert.deepEqual(prices('do you have S23 ultra'), ['₦680,000'])
  assert.deepEqual(prices('Tecno Camon 50 pro how much'), ['₦525,000'])
  assert.deepEqual(prices('how much can I buy redmi note 14 pro+ 512gb'), ['₦555,000'])
  assert.deepEqual(prices('how much is it?', ['is the pixel 7a good']), ['₦275,000'])
  assert.deepEqual(prices('chromebook price').length, 3)
  assert.deepEqual(prices('oppo a57 price'), [])
  assert.match(ask('how much is iphone 13 mini').reply, /exact model is not on our price list/)
  assert.deepEqual(prices('how much is iphone 7'), [])
  assert.match(ask('how much is samsung a16 128gb').reply, /no warranty[^]*₦190,000[^]*A series/)
  assert.match(ask('iphone 14 pro').reply, /On our price list[^]*₦650,000/)
  assert.doesNotMatch(ask('iphone 14 pro').reply, /do not have it listed/)
  assert.deepEqual(ask('how much is the iPhone 13?').productSlugs, ['iphone-13'])
  assert.match(ask('phones under 150k').reply, /within ₦150,000[^]*₦150,000/)
  assert.match(ask('how much are your laptops').reply, /Geobook: ₦102,000/)
  assert.match(ask('do you have tablets').reply, /Tab A9\+[^]*₦345,000/)
  assert.match(ask('samsung phones price').reply, /items for Samsung, ₦119,500 to ₦1,160,000/)
  assert.match(ask('send me your price list').reply, /iPhone: ₦190,000 to ₦1,450,000/)
  assert.match(ask('how much is delivery for iphone 13').reply, /delivery fee/i)
})

test('price list: recognises models however a customer writes them', () => {
  const found = (message: string) => findPricedModels(message, startingPriceList).map(({ item }) => item.price)
  const cases: [string, number[]][] = [
    ['iphon 13 promax 256', [655_000]], ['ipone 12 pro max 128gb', [435_000]], ['i phone 14', [470_000]],
    ['13pm 128', [610_000]], ['13 pro max', [655_000, 610_000]], ['ip 11 pro max 64gb', [290_000]], ['iPhone thirteen', [400_000]],
    ['xr 64gb', [200_000, 190_000]], ['samsumg a57', [608_000, 620_000]], ['sumsung a 57 12/256', [620_000]],
    ['s23 ultra', [680_000]], ['s24u', [950_000]], ['s 25 ultra', [1_160_000]], ['zfold5 512gb', [790_000]],
    ['techno spark 40', [190_800]], ['tekno camon 50pro', [525_000]], ['infinx hot 60i', [190_500]], ['hot 60i', [190_500]],
    ['readmi note 14 pro plus 512', [555_000]], ['note 14 pro+ 256gb', [505_000]], ['redmi 15c 256', [208_500, 180_000]],
    ['pixle 7a', [275_000]], ['7a', [275_000]], ['google 8 pro 256', [585_000]], ['tab a11+ 8gb', [395_000]],
    ['chrombook', [90_000, 108_000, 180_000]], ['abeg how much be geobook', [102_000]], ['i5 8gb laptop', [240_000]],
    ['Hello JUSTGadget, is this available? Samsung A16 (128GB, 6GB RAM), ₦190,000 (Samsung, no warranty, Brand new in box (Sabuwa a Kwali))', [190_000]],
    ['iphone 7', []], ['iphone 13 mini', []], ['oppo a57', []], ['xiaomi 13 pro', []], ['s22 ultra', []], ['see you at 11pm', []],
    ['phone', []], ['13', []], ['good morning', []], ['airpods', []], ['macbook pro 13', []], ['i want to order 2', []], ['is it ip68', []],
  ]
  const wrong = cases.map(([message, expected]) => ({ message, expected, got: found(message) })).filter(({ expected, got }) => String(expected) !== String(got))
  assert.deepEqual(wrong, [])
})

test('WhatsApp: price list answers say when a model is only close, and stay quiet otherwise', () => {
  const answer = (message: string) => answerFromPriceList(message, startingPriceList, 'see the website')
  assert.match(answer('s22 ultra'), /not on our price list[^]*S22 \(256GB\): ₦310,000/)
  assert.match(answer('pova 7'), /not on our price list[^]*Pova 7 Pro[^]*Pova 7 Neo/)
  assert.match(answer('samsung'), /items for Samsung[^]*see the website/)
  assert.match(answer('PRICE LIST'), /Laptops: ₦90,000 to ₦300,000/)
  assert.match(answer('phones under 150k'), /within ₦150,000/)
  assert.equal(answer('iphone 7'), '')
  assert.equal(answer('airpods'), '')
})

test('assistant: the AI prompt carries only the price list items the chat is about', () => {
  const prompt = promptFor([], { priceList: startingPriceList, chatText: 'how much is iphone 13 pro' })
  assert.match(prompt, /iPhone 13 Pro \(256GB, Non-Display\)[^}]*₦555,000/)
  assert.doesNotMatch(prompt, /iPhone 13 Pro Max|Redmi 15C/)
  assert.doesNotMatch(promptFor([]), /PRICE LIST:/)
})

test('price list items describe their price and name the way a shopper would ask', () => {
  const item = { name: 'A05 (128GB, 4GB RAM)', price: 158_000, andAbove: false, note: '' }
  assert.equal(describePrice(item), '₦158,000')
  assert.equal(describePrice({ ...item, andAbove: true }), '₦158,000 and above')
  assert.equal(describePrice({ ...item, price: null }), 'Ask for price')
  assert.equal(fullItemName({ brand: 'Samsung', title: 'Samsung A series' }, item), 'Samsung A05 (128GB, 4GB RAM)')
  assert.equal(fullItemName({ brand: 'Tecno', title: 'Tecno' }, { name: 'Tecno Pova 7 Pro' }), 'Tecno Pova 7 Pro')
  assert.equal(priceListSchema.safeParse([{ brand: 'Tecno', title: 'Tecno', note: '', items: [{ ...item, price: 0 }] }]).success, false)
})
