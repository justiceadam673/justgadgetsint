/**
 * Pure pricing and availability rules shared by every sales channel.
 * All amounts are whole Naira (integers). Paystack needs kobo (x100).
 */
export interface PricedProduct {
  price?: number | null
  compareAtPrice?: number | null
  discountPrice?: number | null
  isOnSale?: boolean
  trackInventory?: boolean
  stockQuantity?: number
  lowStockThreshold?: number
  availability?: 'in_stock' | 'out_of_stock' | 'preorder' | 'discontinued'
}

export function getEffectivePrice(product: PricedProduct): number | null {
  if (typeof product.price !== 'number' || product.price <= 0) return null
  if (
    product.isOnSale &&
    typeof product.discountPrice === 'number' &&
    product.discountPrice > 0 &&
    product.discountPrice < product.price
  ) {
    return product.discountPrice
  }
  return product.price
}

export function describeProductPricing(product: PricedProduct) {
  const effectivePrice = getEffectivePrice(product)
  // Strike-through reference: explicit compareAtPrice, else the regular price during a sale.
  const reference =
    typeof product.compareAtPrice === 'number' && product.compareAtPrice > 0
      ? product.compareAtPrice
      : effectivePrice !== null && effectivePrice !== product.price
        ? (product.price ?? null)
        : null
  const discountPercent =
    effectivePrice !== null && reference !== null && reference > effectivePrice
      ? Math.round(((reference - effectivePrice) / reference) * 100)
      : null

  const tracked = product.trackInventory === true
  const stock = typeof product.stockQuantity === 'number' ? product.stockQuantity : 0
  const manuallyUnavailable =
    product.availability === 'out_of_stock' || product.availability === 'discontinued'
  const inStock = !manuallyUnavailable && (!tracked || stock > 0)
  const threshold = product.lowStockThreshold ?? 3

  return {
    effectivePrice,
    compareAtPrice: reference !== null && discountPercent !== null ? reference : null,
    discountPercent,
    inStock,
    stockRemaining: tracked ? Math.max(0, stock) : null,
    lowStock: tracked && inStock && stock <= threshold,
  }
}

export function toKobo(naira: number) {
  if (!Number.isSafeInteger(naira) || naira < 0) throw new Error('Invalid amount')
  return naira * 100
}

export interface OrderLineInput {
  unitPrice: number
  quantity: number
}

export function computeTotals(
  lines: OrderLineInput[],
  deliveryFee: number,
  discount = 0,
) {
  const subtotal = lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0)
  const total = Math.max(0, subtotal + deliveryFee - discount)
  return { subtotal, deliveryFee, discount, total }
}

export const minimumProfitPercent = 20
export const maximumProfitPercent = 50

/** Cheap items carry a bigger share, so each sale still earns something worthwhile. */
const profitTiers = [
  { below: 20_000, percent: 50 },
  { below: 50_000, percent: 40 },
  { below: 150_000, percent: 30 },
]

export function automaticProfitPercent(vendorPrice: number) {
  return profitTiers.find((tier) => vendorPrice < tier.below)?.percent ?? minimumProfitPercent
}

export function isProfitPercent(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= minimumProfitPercent &&
    value <= maximumProfitPercent
  )
}

/** What shoppers pay: the vendor's price plus the profit, rounded up to a full ₦100. */
export function addProfit(vendorPrice: number, percent: number) {
  return Math.ceil((vendorPrice * (100 + percent)) / 10_000) * 100
}

/** The selling price and profit for a vendor's price. A chosen percentage wins over the automatic one. */
export function priceWithProfit(vendorPrice: number, chosenPercent?: number | null) {
  const percent = chosenPercent ?? automaticProfitPercent(vendorPrice)
  const price = addProfit(vendorPrice, percent)
  return { percent, price, profit: price - vendorPrice }
}

/** True for a product that has never been on sale and has no profit added yet. */
export function needsVendorPrice(product: {
  vendorPrice?: number | null
  publishedAt?: Date | string | null
  status?: string
}) {
  return typeof product.vendorPrice !== 'number' && !product.publishedAt && product.status !== 'published'
}
