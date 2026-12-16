import type { Document, ObjectId } from 'mongodb'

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
}

export interface ProductDocument extends ProductInput, Document {
  _id: ObjectId
  createdAt: Date
  updatedAt: Date
  publishedAt?: Date | null
  whatsappEventIds?: string[]
  whatsappMediaIds?: string[]
}

export interface ProductResponse extends ProductInput {
  id: string
  createdAt: string
  updatedAt: string
  publishedAt?: string | null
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
    },
  }
}

export function toProductResponse(
  product: ProductDocument,
  includePrivate = false,
): ProductResponse {
  const image = product.image || product.images?.[0] || ''
  return {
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
