import type { Document, ObjectId } from 'mongodb'
import {
  describeProductPricing,
  isProfitPercent,
  maximumProfitPercent,
  minimumProfitPercent,
  priceWithProfit,
} from '@/lib/pricing'
import type { PriceOption } from '@/lib/product-text'

export const productStatuses = [
  'draft',
  'pending',
  'published',
  'rejected',
] as const

export type ProductStatus = (typeof productStatuses)[number]
export type ProductSource = 'manual' | 'whatsapp'

export interface ProductInput {
  name: string
  description: string
  price: number | null
  category: string
  condition: string
  brand: string
  sku: string
  tags: string[]
  images: string[]
  thumbnailImages: string[]
  image: string
  storage: string
  battery: string
  colour: string
  slug: string
  status: ProductStatus
  source: ProductSource
  whatsappSender?: string
  whatsappMessageId?: string
  // --- e-commerce extensions (all optional for legacy compatibility) ---
  model?: string
  specifications?: Record<string, string>
  stockQuantity?: number
  lowStockThreshold?: number
  trackInventory?: boolean
  availability?: ProductAvailability
  isFeatured?: boolean
  isOnSale?: boolean
  compareAtPrice?: number | null
  discountPrice?: number | null
  /** What the vendor charges. Private: only administrators may see it. */
  vendorPrice?: number | null
  /** Profit chosen for this product. Null uses the automatic percentage. */
  profitPercent?: number | null
}

export const productAvailabilities = [
  'in_stock',
  'out_of_stock',
  'preorder',
  'discontinued',
] as const
export type ProductAvailability = (typeof productAvailabilities)[number]

export interface ProductDocument extends ProductInput, Document {
  _id: ObjectId
  createdAt: Date
  updatedAt: Date
  publishedAt?: Date | null
  whatsappEventIds?: string[]
  whatsappMediaIds?: string[]
  /** Vendor's price for each storage size. Private, like vendorPrice. */
  vendorPriceOptions?: PriceOption[]
  soldCount?: number
  ratingAverage?: number
  ratingCount?: number
}

export interface ProductResponse extends ProductInput {
  id: string
  createdAt: string
  updatedAt: string
  publishedAt?: string | null
  /** Price the customer actually pays (discountPrice when a sale is active). */
  effectivePrice: number | null
  discountPercent: number | null
  inStock: boolean
  /** Remaining units, only exposed when inventory is tracked. */
  stockRemaining: number | null
  lowStock: boolean
  soldCount: number
  ratingAverage: number
  ratingCount: number
}

const productStatusesSet = new Set<string>(productStatuses)

function textValue(
  value: unknown,
  field: string,
  maxLength: number,
  required = false,
): { data: string } | { error: string } {
  if (value === undefined || value === null) {
    return required
      ? { error: `${field} is required` }
      : { data: '' }
  }
  if (typeof value !== 'string' || value.trim().length > maxLength) {
    return { error: `${field} must be a string of at most ${maxLength} characters` }
  }
  if (required && value.trim().length === 0) {
    return { error: `${field} is required` }
  }
  return { data: value.trim() }
}

function validateImageUrl(value: string) {
  if (!value) return true
  if (value.startsWith('/') && !value.startsWith('//')) return true
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

export function slugifyProductName(value: string) {
  return (
    value
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'product'
  )
}

export function createProductSlug(name: string, id: ObjectId) {
  return `${slugifyProductName(name)}-${id.toHexString().slice(-6)}`
}

export function isProductPublishable(
  product: Pick<ProductInput, 'name' | 'category' | 'price'>,
) {
  return (
    product.name.trim().length > 0 &&
    product.category.trim().length > 0 &&
    typeof product.price === 'number' &&
    Number.isSafeInteger(product.price) &&
    product.price > 0
  )
}

export function parseProductInput(
  value: unknown,
): { data: ProductInput } | { error: string } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { error: 'Request body must be a JSON object' }
  }

  const record = value as Record<string, unknown>
  if (
    record.status !== undefined &&
    (typeof record.status !== 'string' ||
      !productStatusesSet.has(record.status))
  ) {
    return { error: 'status is not a supported product status' }
  }
  const status =
    typeof record.status === 'string' && productStatusesSet.has(record.status)
      ? (record.status as ProductStatus)
      : 'draft'
  const name = textValue(record.name, 'name', 160, true)
  const description = textValue(record.description, 'description', 3000)
  const category = textValue(
    record.category,
    'category',
    100,
    status === 'published',
  )
  const condition = textValue(record.condition, 'condition', 80)
  const brand = textValue(record.brand, 'brand', 120)
  const sku = textValue(record.sku, 'sku', 120)
  const storage = textValue(record.storage, 'storage', 80)
  const battery = textValue(record.battery, 'battery', 80)
  const colour = textValue(record.colour, 'colour', 80)

  if ('error' in name) return name
  if ('error' in description) return description
  if ('error' in category) return category
  if ('error' in condition) return condition
  if ('error' in brand) return brand
  if ('error' in sku) return sku
  if ('error' in storage) return storage
  if ('error' in battery) return battery
  if ('error' in colour) return colour

  const rawPrice = record.price
  let price: number | null
  if (rawPrice === null || rawPrice === undefined || rawPrice === '') {
    price = null
  } else if (
    typeof rawPrice === 'number' &&
    Number.isSafeInteger(rawPrice) &&
    rawPrice >= 0
  ) {
    price = rawPrice
  } else {
    return { error: 'price must be a non-negative integer amount in NGN' }
  }
  const rawVendorPrice = record.vendorPrice
  let vendorPrice: number | null = null
  if (rawVendorPrice !== undefined && rawVendorPrice !== null && rawVendorPrice !== '') {
    if (typeof rawVendorPrice !== 'number' || !Number.isSafeInteger(rawVendorPrice) || rawVendorPrice <= 0) {
      return { error: "The vendor's price must be a whole amount in NGN, greater than zero" }
    }
    vendorPrice = rawVendorPrice
  }
  const rawPercent = record.profitPercent
  let profitPercent: number | null = null
  if (rawPercent !== undefined && rawPercent !== null && rawPercent !== '') {
    if (!isProfitPercent(rawPercent)) {
      return { error: `Profit must be a whole number from ${minimumProfitPercent} to ${maximumProfitPercent} percent` }
    }
    profitPercent = rawPercent
  }
  if (vendorPrice !== null) price = priceWithProfit(vendorPrice, profitPercent).price
  if (status === 'published' && (price === null || price <= 0)) {
    return { error: 'Published products must have a price greater than zero' }
  }

  const rawImages = record.images
  if (rawImages !== undefined && !Array.isArray(rawImages)) {
    return { error: 'images must be an array of image URLs' }
  }
  const images: string[] = []
  for (const image of (rawImages ?? []) as unknown[]) {
    if (
      typeof image !== 'string' ||
      image.trim().length > 2000 ||
      !validateImageUrl(image.trim())
    ) {
      return { error: 'images must contain only local paths or HTTP(S) URLs' }
    }
    if (image.trim()) images.push(image.trim())
  }
  if (images.length > 10) {
    return { error: 'A product may have at most 10 images' }
  }

  const primaryImage = textValue(record.image, 'image', 2000)
  if ('error' in primaryImage) return primaryImage
  if (primaryImage.data && !validateImageUrl(primaryImage.data)) {
    return { error: 'image must be a local path or an HTTP(S) URL' }
  }
  const image = primaryImage.data || images[0] || ''
  if (image && images.length === 0) images.push(image)
  if (image && images[0] !== image) images.unshift(image)
  if (images.length > 10) {
    return { error: 'A product may have at most 10 images' }
  }

  const rawThumbnails = record.thumbnailImages ?? []
  if (
    !Array.isArray(rawThumbnails) ||
    rawThumbnails.length > 10 ||
    rawThumbnails.some(
      (thumbnail) =>
        typeof thumbnail !== 'string' ||
        thumbnail.trim().length > 2000 ||
        !validateImageUrl(thumbnail.trim()),
    )
  ) {
    return { error: 'thumbnailImages must contain at most 10 valid image URLs' }
  }

  const rawTags = record.tags ?? []
  if (
    !Array.isArray(rawTags) ||
    rawTags.length > 20 ||
    rawTags.some(
      (tag) =>
        typeof tag !== 'string' ||
        tag.trim().length === 0 ||
        tag.trim().length > 40,
    )
  ) {
    return { error: 'tags must be an array of at most 20 short strings' }
  }

  const model = textValue(record.model, 'model', 120)
  if ('error' in model) return model

  let specifications: Record<string, string> | undefined
  if (record.specifications !== undefined && record.specifications !== null) {
    const spec = record.specifications
    if (!spec || typeof spec !== 'object' || Array.isArray(spec)) {
      return { error: 'specifications must be an object of text values' }
    }
    const entries = Object.entries(spec as Record<string, unknown>)
    if (entries.length > 30) return { error: 'At most 30 specifications are allowed' }
    specifications = {}
    for (const [key, val] of entries) {
      if (
        !/^[\w][\w .\-/()]{0,59}$/.test(key) ||
        typeof val !== 'string' ||
        val.trim().length > 300
      ) {
        return { error: 'specifications must use short names and text values' }
      }
      if (val.trim()) specifications[key] = val.trim()
    }
  }

  const money = (
    value: unknown,
    field: string,
  ): { data: number | null } | { error: string } => {
    if (value === undefined || value === null || value === '') return { data: null }
    if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) {
      return { data: value }
    }
    return { error: `${field} must be a non-negative integer amount in NGN` }
  }
  const compareAtPrice = money(record.compareAtPrice, 'compareAtPrice')
  if ('error' in compareAtPrice) return compareAtPrice
  const discountPrice = money(record.discountPrice, 'discountPrice')
  if ('error' in discountPrice) return discountPrice
  if (
    discountPrice.data !== null &&
    price !== null &&
    discountPrice.data >= price
  ) {
    return { error: 'discountPrice must be lower than the regular price' }
  }

  const intField = (
    value: unknown,
    field: string,
    max = 1_000_000,
  ): { data: number | undefined } | { error: string } => {
    if (value === undefined || value === null || value === '') return { data: undefined }
    if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max) {
      return { data: value }
    }
    return { error: `${field} must be a whole number between 0 and ${max}` }
  }
  const stockQuantity = intField(record.stockQuantity, 'stockQuantity')
  if ('error' in stockQuantity) return stockQuantity
  const lowStockThreshold = intField(record.lowStockThreshold, 'lowStockThreshold', 10_000)
  if ('error' in lowStockThreshold) return lowStockThreshold

  for (const flag of ['trackInventory', 'isFeatured', 'isOnSale'] as const) {
    if (record[flag] !== undefined && typeof record[flag] !== 'boolean') {
      return { error: `${flag} must be true or false` }
    }
  }
  if (
    record.availability !== undefined &&
    (typeof record.availability !== 'string' ||
      !(productAvailabilities as readonly string[]).includes(record.availability))
  ) {
    return { error: 'availability is not supported' }
  }

  const slugSource = name.data
  return {
    data: {
      name: name.data,
      description: description.data,
      price,
      category: category.data,
      condition: condition.data,
      brand: brand.data,
      sku: sku.data,
      tags: [...new Set((rawTags as string[]).map((tag) => tag.trim()))],
      images,
      thumbnailImages: (rawThumbnails as string[])
        .map((thumbnail) => thumbnail.trim())
        .filter(Boolean),
      image,
      storage: storage.data,
      battery: battery.data,
      colour: colour.data,
      slug:
        typeof record.slug === 'string' && record.slug.trim()
          ? slugifyProductName(record.slug)
          : slugifyProductName(slugSource),
      status,
      source: record.source === 'whatsapp' ? 'whatsapp' : 'manual',
      ...(typeof record.whatsappSender === 'string'
        ? { whatsappSender: record.whatsappSender }
        : {}),
      ...(typeof record.whatsappMessageId === 'string'
        ? { whatsappMessageId: record.whatsappMessageId }
        : {}),
      ...(model.data ? { model: model.data } : {}),
      ...(specifications && Object.keys(specifications).length
        ? { specifications }
        : {}),
      ...(stockQuantity.data !== undefined ? { stockQuantity: stockQuantity.data } : {}),
      ...(lowStockThreshold.data !== undefined
        ? { lowStockThreshold: lowStockThreshold.data }
        : {}),
      ...(typeof record.trackInventory === 'boolean'
        ? { trackInventory: record.trackInventory }
        : {}),
      ...(typeof record.availability === 'string'
        ? { availability: record.availability as ProductAvailability }
        : {}),
      ...(typeof record.isFeatured === 'boolean' ? { isFeatured: record.isFeatured } : {}),
      ...(typeof record.isOnSale === 'boolean' ? { isOnSale: record.isOnSale } : {}),
      compareAtPrice: compareAtPrice.data,
      discountPrice: discountPrice.data,
      vendorPrice,
      profitPercent,
    },
  }
}

export function toProductResponse(
  product: ProductDocument,
  includePrivate = false,
): ProductResponse {
  const image = product.image || product.images?.[0] || ''
  const pricing = describeProductPricing(product)
  return {
    ...(product.model ? { model: product.model } : {}),
    ...(product.specifications ? { specifications: product.specifications } : {}),
    ...(typeof product.compareAtPrice === 'number'
      ? { compareAtPrice: product.compareAtPrice }
      : {}),
    ...(typeof product.discountPrice === 'number'
      ? { discountPrice: product.discountPrice }
      : {}),
    ...(product.isFeatured ? { isFeatured: true } : {}),
    ...(product.isOnSale ? { isOnSale: true } : {}),
    ...(product.trackInventory !== undefined
      ? { trackInventory: product.trackInventory }
      : {}),
    ...(product.availability ? { availability: product.availability } : {}),
    ...(includePrivate && typeof product.stockQuantity === 'number'
      ? { stockQuantity: product.stockQuantity }
      : {}),
    ...(includePrivate && typeof product.lowStockThreshold === 'number'
      ? { lowStockThreshold: product.lowStockThreshold }
      : {}),
    ...(includePrivate && typeof product.vendorPrice === 'number'
      ? { vendorPrice: product.vendorPrice, profitPercent: product.profitPercent ?? null }
      : {}),
    effectivePrice: pricing.effectivePrice,
    discountPercent: pricing.discountPercent,
    inStock: pricing.inStock,
    stockRemaining: pricing.stockRemaining,
    lowStock: pricing.lowStock,
    soldCount: product.soldCount || 0,
    ratingAverage: product.ratingAverage || 0,
    ratingCount: product.ratingCount || 0,
    id: product._id.toHexString(),
    slug: product.slug || product._id.toHexString(),
    name: product.name,
    description: product.description || '',
    price: typeof product.price === 'number' ? product.price : null,
    category: product.category || '',
    condition: product.condition || '',
    brand: product.brand || '',
    sku: product.sku || '',
    tags: product.tags || [],
    images: product.images?.length ? product.images : image ? [image] : [],
    thumbnailImages: product.thumbnailImages || [],
    image,
    storage: product.storage || '',
    battery: product.battery || '',
    colour: product.colour || '',
    status: product.status || 'draft',
    source: product.source || 'manual',
    ...(includePrivate && product.whatsappSender
      ? { whatsappSender: product.whatsappSender }
      : {}),
    ...(includePrivate && product.whatsappMessageId
      ? { whatsappMessageId: product.whatsappMessageId }
      : {}),
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
    publishedAt: product.publishedAt?.toISOString() ?? null,
  }
}
