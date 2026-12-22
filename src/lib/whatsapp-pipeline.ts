import { handleCustomerMessage } from '@/lib/whatsapp-customer'
import { revalidateCatalog } from '@/lib/cache'
import { getDb } from '@/lib/db'
import { uploadProductImage } from '@/lib/cloudinary'
import { extractProductDetails, type ExtractedProductDetails } from '@/lib/product-extraction'
import {
  createProductSlug,
  isProductPublishable,
  type ProductDocument,
  type ProductStatus,
} from '@/lib/products'
import { getSiteUrl } from '@/lib/site-url'
import {
  downloadWhatsAppImage,
  isAuthorizedWhatsAppSender,
  normalizeWhatsAppNumber,
  sendWhatsAppText,
} from '@/lib/whatsapp'
import { ensurePublishingIndexes } from '@/lib/publishing-db'
import type { WhatsAppQueuedMessage } from '@/lib/whatsapp-events'
import {
  MongoServerError,
  ObjectId,
  type Collection,
  type Document,
} from 'mongodb'

type WhatsAppSessionState =
  | 'awaiting_details'
  | 'awaiting_review'
  | 'editing'
  | 'closed'

interface WhatsAppSession extends Document {
  _id: string
  productId?: string
  state: WhatsAppSessionState
  updatedAt: Date
}

const listingFormat = [
  'Name: iPhone 13 128GB',
  'Price: ₦350,000',
  'Category: Phone',
  'Condition: UK used',
  'Description: Clean, with charger',
].join('\n')

function priceLabel(price: number | null) {
  return typeof price === 'number' ? `₦${price.toLocaleString('en-NG')}` : 'Not provided'
}

function productDetails(product: ProductDocument): ExtractedProductDetails {
  return {
    name: product.name,
    description: product.description,
    price: product.price,
    category: product.category,
    condition: product.condition,
    brand: product.brand,
    sku: product.sku,
    tags: product.tags || [],
    storage: product.storage,
    battery: product.battery,
    colour: product.colour,
  }
}

function listingReply(product: ProductDocument) {
  if (product.status === 'pending') {
    return [
      'Product information received and prepared for review:',
      `Product: ${product.name || 'Please add a product name'}`,
      `Price: ${priceLabel(product.price)}`,
      `Category: ${product.category || 'Please add a category'}`,
      `Images: ${product.images.length}`,
      '',
      'Reply APPROVE to publish, EDIT to send corrections, or CANCEL to discard.',
    ].join('\n')
  }

  const missing = [
    !product.name.trim() && 'product name',
    product.price === null && 'exact price in NGN (for example: Price: ₦85,000)',
    !product.category.trim() && 'product category',
  ].filter(Boolean)

  return [
    'I saved a product draft. Please send the missing details:',
    ...missing.map((item) => `• ${item}`),
    '',
    'Reply EDIT before sending corrections, or CANCEL to discard this draft.',
  ].join('\n')
}

function processedEventReply(product: ProductDocument) {
  if (product.status === 'published') {
    return `"${product.name}" is already published on JUSTGadget: ${productPageUrl(product)}`
  }
  if (product.status === 'rejected') {
    return `The listing for "${product.name || 'your product'}" was canceled or rejected.`
  }
  return listingReply(product)
}

function productPageUrl(product: ProductDocument) {
  const path = `/products/${product.slug || product._id.toHexString()}`
  const siteUrl = getSiteUrl()
  return siteUrl ? `${siteUrl}${path}` : path
}

async function findActiveProduct(
  products: Collection<ProductDocument>,
  session: WhatsAppSession | null,
) {
  if (
    !session?.productId ||
    session.state === 'closed' ||
    !ObjectId.isValid(session.productId)
  ) {
    return null
  }

  return products.findOne({
    _id: new ObjectId(session.productId),
    status: { $in: ['draft', 'pending'] },
  })
}

async function updateSession(
  sessions: Collection<WhatsAppSession>,
  sender: string,
  productId: ObjectId | null,
  state: WhatsAppSessionState,
) {
  const setFields = {
    state,
    updatedAt: new Date(),
    ...(productId ? { productId: productId.toHexString() } : {}),
  }
  await sessions.updateOne(
    { _id: sender },
    productId
      ? { $set: setFields }
      : { $set: setFields, $unset: { productId: '' } },
    { upsert: true },
  )
}

async function findDuplicateProduct(
  products: Collection<ProductDocument>,
  details: ExtractedProductDetails,
) {
  if (!details.sku) return null
  const escapedSku = details.sku.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return products.findOne({
    sku: new RegExp(`^${escapedSku}$`, 'i'),
    status: { $ne: 'rejected' },
  })
}

async function persistListing({
  products,
  sessions,
  event,
  sender,
  existing,
  details,
  imageUrls,
  thumbnailUrls,
  mediaId,
}: {
  products: Collection<ProductDocument>
  sessions: Collection<WhatsAppSession>
  event: WhatsAppQueuedMessage
  sender: string
  existing: ProductDocument | null
  details: ExtractedProductDetails
  imageUrls: string[]
  thumbnailUrls: string[]
  mediaId?: string
}) {
  if (!existing) {
    const duplicate = await findDuplicateProduct(products, details)
    if (duplicate) {
      await sendWhatsAppText(
        sender,
        `A product with SKU "${details.sku}" is already in the catalog (${duplicate.name}). Reply EDIT with a different SKU or send NEW to start another listing.`,
      )
      return
    }
  }

  const now = new Date()
  const id = existing?._id || new ObjectId()
  const uniqueImages = [...new Set([...(existing?.images || []), ...imageUrls])].slice(0, 10)
  const uniqueThumbnails = [
    ...new Set([...(existing?.thumbnailImages || []), ...thumbnailUrls]),
  ].slice(0, 10)
  const status: ProductStatus = isProductPublishable(details)
    ? 'pending'
    : 'draft'
  const eventIds = [
    ...new Set([...(existing?.whatsappEventIds || []), event._id]),
  ].slice(-100)
  const mediaIds = mediaId
    ? [...new Set([...(existing?.whatsappMediaIds || []), mediaId])].slice(-10)
    : existing?.whatsappMediaIds || []

  const product: ProductDocument = {
    ...(existing || {}),
    _id: id,
    name: details.name,
    slug:
      existing?.name === details.name && existing.slug
        ? existing.slug
        : createProductSlug(details.name, id),
    description: details.description,
    price: details.price,
    category: details.category,
    condition: details.condition,
    brand: details.brand,
    sku: details.sku,
    tags: details.tags,
    images: uniqueImages,
    thumbnailImages: uniqueThumbnails,
    image: uniqueImages[0] || '',
    storage: details.storage,
    battery: details.battery,
    colour: details.colour,
    status,
    source: 'whatsapp',
    whatsappSender: sender,
    whatsappMessageId: existing?.whatsappMessageId || event._id,
    whatsappEventIds: eventIds,
    whatsappMediaIds: mediaIds,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    publishedAt: null,
  }

  if (existing) {
    await products.replaceOne({ _id: existing._id }, product)
  } else {
    try {
      await products.insertOne(product)
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000) {
        const duplicateMessage = await products.findOne({
          whatsappMessageId: event._id,
        })
        if (duplicateMessage) {
          await updateSession(sessions, sender, duplicateMessage._id, 'awaiting_details')
          await sendWhatsAppText(sender, listingReply(duplicateMessage))
          return
        }
      }
      throw error
    }
  }

  await updateSession(
    sessions,
    sender,
    product._id,
    status === 'pending' ? 'awaiting_review' : 'awaiting_details',
  )
  await sendWhatsAppText(sender, listingReply(product))
}

async function processTextMessage(
  event: WhatsAppQueuedMessage,
  sender: string,
  products: Collection<ProductDocument>,
  sessions: Collection<WhatsAppSession>,
) {
  const previousEvent = await products.findOne({
    whatsappEventIds: event._id,
  })
  if (previousEvent) {
    await sendWhatsAppText(sender, processedEventReply(previousEvent))
    return
  }

  const session = await sessions.findOne({ _id: sender })
  const active = await findActiveProduct(products, session)
  const command = event.text.trim().toUpperCase()

  if (command === 'NEW') {
    await updateSession(sessions, sender, null, 'closed')
    await sendWhatsAppText(
      sender,
      `Ready for a new listing. Send the product photo with a caption like this, or send the text alone:\n\n${listingFormat}`,
    )
    return
  }

  if (command === 'CANCEL') {
    if (!active) {
      await sendWhatsAppText(sender, 'There is no active product draft to cancel.')
      return
    }
    const updatedAt = new Date()
    await products.updateOne(
      { _id: active._id },
      {
        $set: { status: 'rejected', updatedAt },
        $addToSet: { whatsappEventIds: event._id },
      },
    )
    await updateSession(sessions, sender, null, 'closed')
    await sendWhatsAppText(sender, `The listing for "${active.name || 'your product'}" was canceled.`)
    return
  }

  if (command === 'APPROVE') {
    if (!active || active.status !== 'pending' || !isProductPublishable(active)) {
      await sendWhatsAppText(
        sender,
        'There is no complete product awaiting approval. Send the missing details first, or reply EDIT to update an active draft.',
      )
      return
    }
    const publishedAt = new Date()
    const updatedAt = publishedAt
    await products.updateOne(
      { _id: active._id },
      {
        $set: { status: 'published', publishedAt, updatedAt },
        $addToSet: { whatsappEventIds: event._id },
      },
    )
    revalidateCatalog(active.slug)
    await updateSession(sessions, sender, null, 'closed')
    await sendWhatsAppText(
      sender,
      `"${active.name}" is now published on JUSTGadget: ${productPageUrl(active)}`,
    )
    return
  }

  if (command === 'EDIT') {
    if (!active) {
      await sendWhatsAppText(sender, 'There is no active product draft to edit.')
      return
    }
    await products.updateOne(
      { _id: active._id },
      { $addToSet: { whatsappEventIds: event._id } },
    )
    await updateSession(sessions, sender, active._id, 'editing')
    await sendWhatsAppText(
      sender,
      'Send the corrections now. Use clear labels such as “Price: ₦85,000”, “Category: Furniture”, or “Description: ...”.',
    )
    return
  }

  if (!active && !event.text.trim()) {
    await sendWhatsAppText(
      sender,
      'Send a product photo with a caption, or send the product name, exact price in NGN, and category.',
    )
    return
  }

  if (active && session?.state === 'awaiting_review') {
    await sendWhatsAppText(
      sender,
      'This listing is ready for review. Reply APPROVE to publish, EDIT before sending changes, or CANCEL to discard it.',
    )
    return
  }

  const details = await extractProductDetails({
    message: event.text,
    imageUrls: active?.images || [],
    existingProduct: active ? productDetails(active) : undefined,
  })

  if (!active && !details.name) {
    await sendWhatsAppText(
      sender,
      `I could not identify a product from that message. Send a product photo with a caption like this, or send the text alone:\n\n${listingFormat}`,
    )
    return
  }

  await persistListing({
    products,
    sessions,
    event,
    sender,
    existing: active,
    details,
    imageUrls: active?.images || [],
    thumbnailUrls: active?.thumbnailImages || [],
  })
}

async function processImageMessage(
  event: WhatsAppQueuedMessage,
  sender: string,
  products: Collection<ProductDocument>,
  sessions: Collection<WhatsAppSession>,
) {
  const previousEvent = await products.findOne({
    whatsappEventIds: event._id,
  })
  if (previousEvent) {
    await sendWhatsAppText(sender, processedEventReply(previousEvent))
    return
  }

  if (!event.mediaId) {
    throw new Error('Queued WhatsApp image is missing its media ID')
  }
  const session = await sessions.findOne({ _id: sender })
  const active = await findActiveProduct(products, session)
  if (active && (active.images || []).length >= 10) {
    await sendWhatsAppText(sender, 'A product can have up to 10 photos. This photo was not added.')
    return
  }

  let uploaded = null
  if (!active?.whatsappMediaIds?.includes(event.mediaId)) {
    const media = await downloadWhatsAppImage(event.mediaId)
    uploaded = await uploadProductImage(media, event.mediaId)
  }

  const imageUrls = uploaded ? [uploaded.url] : []
  const thumbnailUrls = uploaded ? [uploaded.thumbnailUrl] : []
  const allImageUrls = [...(active?.images || []), ...imageUrls]
  const allThumbnailUrls = [
    ...(active?.thumbnailImages || []),
    ...thumbnailUrls,
  ]

  if (active && !event.text.trim()) {
    const details = productDetails(active)
    await persistListing({
      products,
      sessions,
      event,
      sender,
      existing: active,
      details,
      imageUrls,
      thumbnailUrls,
      mediaId: event.mediaId,
    })
    return
  }

  const details = await extractProductDetails({
    message: event.text,
    imageUrls: allImageUrls,
    existingProduct: active ? productDetails(active) : undefined,
  })
  await persistListing({
    products,
    sessions,
    event,
    sender,
    existing: active,
    details,
    imageUrls: active ? imageUrls : allImageUrls,
    thumbnailUrls: active ? thumbnailUrls : allThumbnailUrls,
    mediaId: event.mediaId,
  })
}

async function processIncomingMessage(
  event: WhatsAppQueuedMessage,
): Promise<'completed' | 'ignored'> {
  const sender = normalizeWhatsAppNumber(event.sender)
  if (!isAuthorizedWhatsAppSender(sender)) {
    // Not an administrator: route to the customer shopping flow, which has no
    // product-management capabilities whatsoever.
    await handleCustomerMessage(event)
    return 'completed' as const
  }

  const db = await getDb()
  const products = db.collection<ProductDocument>('products')
  const sessions = db.collection<WhatsAppSession>('whatsapp_sessions')
  if (event.messageType === 'image') {
    await processImageMessage(event, sender, products, sessions)
  } else {
    await processTextMessage(event, sender, products, sessions)
  }
  return 'completed' as const
}

async function claimNextEvent() {
  const collection = (await getDb()).collection<WhatsAppQueuedMessage>(
    'whatsapp_events',
  )
  const staleLock = new Date(Date.now() - 5 * 60 * 1000)
  // Webhooks can overlap, so leave a sender's next message to the worker that
  // is already handling them. This keeps a photo and its follow-up in order.
  const busySenders = await collection.distinct('sender', {
    status: 'processing',
    lockedAt: { $gte: staleLock },
  })
  return collection.findOneAndUpdate(
    {
      attempts: { $lt: 3 },
      sender: { $nin: busySenders },
      $or: [
        { status: 'queued' },
        { status: 'processing', lockedAt: { $lt: staleLock } },
      ],
    },
    {
      $set: { status: 'processing', lockedAt: new Date() },
      $inc: { attempts: 1 },
    },
    { sort: { receivedAt: 1 }, returnDocument: 'after' },
  )
}

export async function processWhatsAppQueue(maximumMessages = 1) {
  await ensurePublishingIndexes()
  const events = (await getDb()).collection<WhatsAppQueuedMessage>(
    'whatsapp_events',
  )
  const staleLock = new Date(Date.now() - 5 * 60 * 1000)
  await events.updateMany(
    {
      status: 'processing',
      attempts: { $gte: 3 },
      lockedAt: { $lt: staleLock },
    },
    {
      $set: {
        status: 'failed',
        lastError: 'Worker stopped before completing the final retry',
      },
      $unset: { lockedAt: '' },
    },
  )
  let completed = 0
  let ignored = 0
  let failed = 0

  for (let index = 0; index < maximumMessages; index += 1) {
    const event = await claimNextEvent()
    if (!event) break

    try {
      const status = await processIncomingMessage(event)
      await events.updateOne(
        { _id: event._id },
        {
          $set: { status, processedAt: new Date() },
          $unset: { lockedAt: '', lastError: '' },
        },
      )
      if (status === 'ignored') ignored += 1
      else completed += 1
    } catch (error) {
      console.error(`WhatsApp message processing failed (${event._id}):`, error)
      const hasAttempts = event.attempts + 1
      await events.updateOne(
        { _id: event._id },
        {
          $set: {
            status: hasAttempts >= 3 ? 'failed' : 'queued',
            lastError:
              error instanceof Error
                ? error.message.slice(0, 300)
                : 'Unknown processing error',
          },
          $unset: { lockedAt: '' },
        },
      )
      if (hasAttempts >= 3) {
        await sendWhatsAppText(
          event.sender,
          'Sorry, something went wrong and I could not handle your last message. Please send it again.',
        ).catch(() => {})
      }
      failed += 1
    }
  }

  return { completed, ignored, failed }
}
