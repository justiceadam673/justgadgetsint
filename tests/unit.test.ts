import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import {
  computeTotals,
  describeProductPricing,
  getEffectivePrice,
  toKobo,
} from '../src/lib/pricing'
import { hashPassword, verifyPassword } from '../src/lib/password'
import { allowedTransitions, canTransition, generateOrderNumber, storeTransitions } from '../src/lib/order-rules'
import { parseIntent, searchTerms } from '../src/lib/whatsapp-intents'
import { verifyPaystackSignature } from '../src/lib/paystack'
import {
  checkoutSchema,
  normalizePhone,
  passwordSchema,
  registerSchema,
} from '../src/lib/validation'
import { parseProductInput } from '../src/lib/products'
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
