import { handleCustomerMessage } from '@/lib/whatsapp-customer'
import { revalidateCatalog } from '@/lib/cache'
import { getDb } from '@/lib/db'
import {
  PhotoStorageSettingsError,
  uploadProductImage,
  type UploadedProductImage,
} from '@/lib/cloudinary'
import { isSeparateListing, maximumProductPhotos, readPhotosCommand } from '@/lib/product-photos'
import { extractProductDetails, type ExtractedProductDetails } from '@/lib/product-extraction'
import {
  readProductFromText,
  readProfit,
  readVendorPriceOptions,
  withPriceList,
  withoutPriceList,
  withoutPrices,
} from '@/lib/product-text'
import {
  addProfit,
  maximumProfitPercent,
  minimumProfitPercent,
  needsVendorPrice,
  priceWithProfit,
} from '@/lib/pricing'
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
  | 'adding_photos'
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

function photoCount(count: number) {
  return `${count} ${count === 1 ? 'photo' : 'photos'}`
}

function priceLabel(price: number | null) {
  return typeof price === 'number' ? `₦${price.toLocaleString('en-NG')}` : 'Not provided'
}

function productDetails(product: ProductDocument): ExtractedProductDetails {
  const priceOptions = readVendorPriceOptions(product)
  return {
    name: product.name,
    description: withoutPriceList(product.description),
    price: product.vendorPrice ?? product.price,
    category: product.category,
    condition: product.condition,
    brand: product.brand,
    sku: product.sku,
    tags: product.tags || [],
    storage: product.storage,
    battery: product.battery,
    colour: product.colour,
    ...(priceOptions.length > 1 ? { priceOptions } : {}),
  }
}

function priceLines(product: ProductDocument) {
  if (typeof product.vendorPrice !== 'number') return [`Price: ${priceLabel(product.price)}`]
  const { percent, price, profit } = priceWithProfit(product.vendorPrice, product.profitPercent)
  return [
    `Vendor's price: ${priceLabel(product.vendorPrice)}`,
    `Your profit: ${priceLabel(profit)} (${percent}%)`,
    `Customers pay: ${priceLabel(price)}`,
  ]
}

const profitRange = `from ${minimumProfitPercent} to ${maximumProfitPercent}`

function listingReply(product: ProductDocument) {
  if (product.status === 'pending') {
    return [
      'Product information received and prepared for review:',
      `Product: ${product.name || 'Please add a product name'}`,
      ...priceLines(product),
      `Category: ${product.category || 'Please add a category'}`,
      ...(product.trackInventory ? [`In stock: ${product.stockQuantity ?? 0}`] : []),
      `Photos: ${product.images.length}`,
      '',
      `To change your profit, reply PROFIT and a number ${profitRange}, such as PROFIT 35.`,
      'Send more photos to add them, or reply APPROVE to publish, EDIT to send corrections, or CANCEL to discard.',
    ].join('\n')
  }

  const missing = [
    !product.name.trim() && 'product name',
    product.price === null && 'exact price in NGN (for example: Price: ₦85,000)',
    !product.category.trim() && 'product category',
  ].filter(Boolean)

  return [
    `I saved a product draft with ${photoCount(product.images.length)}. Please send the missing details:`,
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
    status: {
      $in: session.state === 'adding_photos'
        ? ['draft', 'pending', 'published']
        : ['draft', 'pending'],
    },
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
  eventIds: newEventIds,
  sender,
  existing,
  details: received,
  uploads = [],
  mediaIds: newMediaIds = [],
  note = '',
  profitPercent = existing?.profitPercent ?? null,
}: {
  products: Collection<ProductDocument>
  sessions: Collection<WhatsAppSession>
  eventIds: string[]
  sender: string
  existing: ProductDocument | null
  details: ExtractedProductDetails
  uploads?: UploadedProductImage[]
  mediaIds?: string[]
  note?: string
  profitPercent?: number | null
}) {
  const vendorPrices = [
    ...(received.price === null ? [] : [received.price]),
    ...(received.priceOptions || []).map((option) => option.price),
  ]
  const details = {
    ...received,
    name: withoutPrices(received.name, vendorPrices),
    description: withoutPrices(received.description, vendorPrices),
  }
  const pricing = details.price ? priceWithProfit(details.price, profitPercent) : null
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
  const photos = mergePhotos(existing, uploads, newMediaIds)
  const status: ProductStatus = isProductPublishable(details)
    ? 'pending'
    : 'draft'
  const eventIds = [
    ...new Set([...(existing?.whatsappEventIds || []), ...newEventIds]),
  ].slice(-100)

  const product: ProductDocument = {
    ...(existing || {}),
    _id: id,
    name: details.name,
    slug:
      existing?.name === details.name && existing.slug
        ? existing.slug
        : createProductSlug(details.name, id),
    description: pricing
      ? withPriceList(details.description, details.priceOptions || [], pricing.percent)
      : details.description,
    price: pricing?.price ?? null,
    vendorPrice: details.price,
    vendorPriceOptions: details.priceOptions || [],
    profitPercent,
    category: details.category,
    condition: details.condition,
    brand: details.brand,
    sku: details.sku,
    tags: details.tags,
    ...photos,
    storage: details.storage,
    battery: details.battery,
    colour: details.colour,
    ...(details.stock ? { stockQuantity: details.stock, trackInventory: true } : {}),
    status,
    source: 'whatsapp',
    whatsappSender: sender,
    whatsappMessageId: existing?.whatsappMessageId || newEventIds[0],
    whatsappEventIds: eventIds,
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
          whatsappMessageId: newEventIds[0],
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
  await sendWhatsAppText(sender, [listingReply(product), pricesNote(details, pricing?.percent), note].filter(Boolean).join('\n\n'))
}

function pricesNote(details: ExtractedProductDetails, percent?: number) {
  if (!details.priceOptions || percent === undefined) return ''
  const [listed] = details.priceOptions
  return [
    'I found more than one price:',
    ...details.priceOptions.map((option) => `• ${option.storage}: vendor ${priceLabel(option.price)}, customers pay ${priceLabel(addProfit(option.price, percent))}`),
    `The product is listed at ${priceLabel(addProfit(listed.price, percent))}, for ${listed.storage}. The description shows what customers pay for each size. To sell the others too, list each one as its own product.`,
  ].join('\n')
}

/** Adds newly saved photos after the ones a product already has. */
function mergePhotos(
  existing: ProductDocument | null,
  uploads: UploadedProductImage[],
  mediaIds: string[],
) {
  const current = existing?.images?.length
    ? existing.images
    : existing?.image
      ? [existing.image]
      : []
  const images = [...new Set([...current, ...uploads.map((upload) => upload.url)])]
    .slice(0, maximumProductPhotos)
  return {
    images,
    thumbnailImages: [
      ...new Set([
        ...(existing?.thumbnailImages || []),
        ...uploads.map((upload) => upload.thumbnailUrl),
      ]),
    ].slice(0, maximumProductPhotos),
    image: images[0] || '',
    whatsappMediaIds: [
      ...new Set([...(existing?.whatsappMediaIds || []), ...mediaIds]),
    ].slice(-50),
  }
}

/** Opens a product that is already saved, so the next photos are added to it. */
async function findProductForPhotos(
  products: Collection<ProductDocument>,
  sender: string,
  name: string,
  photosSent = false,
) {
  const words = name.split(/\s+/).filter(Boolean)
  const matches = await products
    .find({
      status: { $in: ['draft', 'pending', 'published'] },
      $and: words.map((word) => ({
        name: new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'),
      })),
    })
    .sort({ updatedAt: -1 })
    .limit(6)
    .toArray()
  const exact = matches.filter(
    (product) => product.name.trim().toLowerCase() === name.toLowerCase(),
  )
  if (exact.length === 1) return exact[0]
  if (matches.length === 1) return matches[0]
  const lost = photosSent ? 'These photos were not saved. ' : ''
  await sendWhatsAppText(
    sender,
    matches.length === 0
      ? `${lost}I could not find a product called "${name}". Check the name on your website and send PHOTOS followed by the name again.`
      : [
          `${lost}More than one product matches "${name}". Send PHOTOS followed by the full name:`,
          ...matches.map((product) => `• ${product.name}`),
        ].join('\n'),
  )
  return null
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
      `Ready for a new listing. Send up to ${maximumProductPhotos} photos together, with a caption like this on one of them, or send the text alone:\n\n${listingFormat}\n\nTo add photos to a product already in the store, send PHOTOS and its name.`,
    )
    return
  }

  const photosFor = readPhotosCommand(event.text)
  if (photosFor) {
    const product = await findProductForPhotos(products, sender, photosFor)
    if (!product) return
    await updateSession(sessions, sender, product._id, 'adding_photos')
    await sendWhatsAppText(
      sender,
      `Send the photos for "${product.name}" now. It has ${photoCount(product.images.length)} and can have up to ${maximumProductPhotos}. Reply DONE when you finish.`,
    )
    return
  }

  if (active && session?.state === 'adding_photos') {
    if (command === 'DONE' || command === 'CANCEL') {
      await updateSession(sessions, sender, null, 'closed')
      await sendWhatsAppText(
        sender,
        `Done. "${active.name}" has ${photoCount(active.images.length)}.`,
      )
      return
    }
    await sendWhatsAppText(
      sender,
      `I am adding photos to "${active.name}". Send the photos, reply DONE to finish, or NEW to list another product.`,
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
    if (needsVendorPrice(active)) {
      await persistListing({
        products,
        sessions,
        eventIds: [event._id],
        sender,
        existing: active,
        details: productDetails(active),
        note: 'This product was saved before your profit was added, so I have added it now. Check the price, then reply APPROVE again.',
      })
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

  const profit = readProfit(event.text)
  const profitProblem = profit.invalid
    ? `Your profit must be a whole number ${profitRange} percent.`
    : ''
  if (!profit.rest && (profit.invalid || profit.percent !== null)) {
    if (profit.invalid || !active) {
      await sendWhatsAppText(
        sender,
        profitProblem || 'There is no product waiting for approval. To change the profit on a published product, edit it on the admin page.',
      )
      return
    }
    await persistListing({
      products,
      sessions,
      eventIds: [event._id],
      sender,
      existing: active,
      details: productDetails(active),
      profitPercent: profit.percent,
    })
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
    message: profit.rest,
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
    eventIds: [event._id],
    sender,
    existing: active,
    details,
    note: profitProblem && `${profitProblem} I used the usual percentage instead.`,
    ...(profit.percent === null ? {} : { profitPercent: profit.percent }),
  })
}

async function saveWhatsAppPhoto(mediaId: string) {
  return uploadProductImage(await downloadWhatsAppImage(mediaId), mediaId)
}

/**
 * Handles photos sent together as one product. WhatsApp delivers an album as
 * separate messages, usually with the caption on only one of them.
 * Returns the messages whose photo could not be saved.
 */
async function processPhotos(
  batch: WhatsAppQueuedMessage[],
  sender: string,
  products: Collection<ProductDocument>,
  sessions: Collection<WhatsAppSession>,
): Promise<{ event: WhatsAppQueuedMessage; error: unknown }[]> {
  const handled = await products
    .find({ whatsappEventIds: { $in: batch.map((event) => event._id) } })
    .toArray()
  const handledIds = new Set(handled.flatMap((product) => product.whatsappEventIds || []))
  const events = batch.filter((event) => !handledIds.has(event._id))
  if (events.length === 0) {
    await sendWhatsAppText(sender, processedEventReply(handled[0]))
    return []
  }

  const captions = [...new Set(events.map((event) => event.text.trim()).filter(Boolean))]
  let session = await sessions.findOne({ _id: sender })
  let active = await findActiveProduct(products, session)
  const notes: string[] = []

  const photosFor = captions.map(readPhotosCommand).find(Boolean)
  if (photosFor) {
    active = await findProductForPhotos(products, sender, photosFor, true)
    if (!active) return []
    await updateSession(sessions, sender, active._id, 'adding_photos')
    session = await sessions.findOne({ _id: sender })
  }
  const addingToSaved = Boolean(active && session?.state === 'adding_photos')

  const profit = readProfit(photosFor ? '' : captions.join('\n'))
  const caption = profit.rest
  if (profit.invalid) {
    notes.push(`Your profit must be a whole number ${profitRange} percent. I used the usual percentage instead.`)
  }
  if (active && caption && session?.state !== 'editing') {
    const described = readProductFromText({ message: caption, hasImages: true })
    if (isSeparateListing(described, active)) {
      if (!addingToSaved) {
        notes.push(`"${active.name}" was not published. It is still waiting for you on the admin page.`)
      }
      active = null
    }
  }

  const saved = new Set(active?.whatsappMediaIds || [])
  const current = active ? mergePhotos(active, [], []).images.length : 0
  const unsaved = events.filter((event) => event.mediaId && !saved.has(event.mediaId))
  const accepted = unsaved.slice(0, Math.max(0, maximumProductPhotos - current))
  const extra = unsaved.length - accepted.length
  if (extra > 0) {
    notes.push(`A product can have up to ${maximumProductPhotos} photos, so ${photoCount(extra)} ${extra === 1 ? 'was' : 'were'} not added.`)
  }

  // Photos of one album can share the same second, so their order is not known.
  // WhatsApp puts the caption on the first one: make that the main photo.
  if (current === 0) {
    accepted.sort((left, right) => Number(Boolean(right.text)) - Number(Boolean(left.text)))
  }

  const results = await Promise.allSettled(
    accepted.map((event) => saveWhatsAppPhoto(event.mediaId as string)),
  )
  const uploads: UploadedProductImage[] = []
  const mediaIds: string[] = []
  const failures: { event: WhatsAppQueuedMessage; error: unknown }[] = []
  results.forEach((result, index) => {
    const event = accepted[index]
    if (result.status === 'fulfilled') {
      uploads.push(result.value)
      mediaIds.push(event.mediaId as string)
    } else {
      failures.push({ event, error: result.reason })
    }
  })
  const videos = events.filter((event) => event.messageType === 'video').length
  if (videos > 0) {
    notes.push(`Products can only show photos, so ${videos === 1 ? 'the video was' : `${videos} videos were`} not added.`)
  }
  if (videos === events.length && !caption && !photosFor) {
    await sendWhatsAppText(sender, 'Products can only show photos, so I did not add the video. Please send photos instead.')
    return []
  }
  if (accepted.length > 0 && uploads.length === 0) throw failures[0].error

  const failedIds = new Set(failures.map(({ event }) => event._id))
  const eventIds = events.map((event) => event._id).filter((id) => !failedIds.has(id))

  if (active && addingToSaved) {
    const photos = mergePhotos(active, uploads, mediaIds)
    await products.updateOne(
      { _id: active._id },
      {
        $set: {
          ...photos,
          whatsappEventIds: [...(active.whatsappEventIds || []), ...eventIds].slice(-100),
          updatedAt: new Date(),
        },
      },
    )
    if (active.status === 'published') revalidateCatalog(active.slug)
    await sendWhatsAppText(
      sender,
      [
        `Added ${photoCount(uploads.length)} to "${active.name}". It now has ${photoCount(photos.images.length)}.`,
        ...(active.status === 'published' ? [productPageUrl(active)] : []),
        ...notes,
        'Send more photos, or reply DONE to finish.',
      ].join('\n\n'),
    )
    return failures
  }

  const details = active && !caption
    ? productDetails(active)
    : await extractProductDetails({
        message: caption,
        imageUrls: [...(active?.images || []), ...uploads.map((upload) => upload.url)],
        existingProduct: active ? productDetails(active) : undefined,
      })
  await persistListing({
    products,
    sessions,
    eventIds,
    sender,
    existing: active,
    details,
    uploads,
    mediaIds,
    note: notes.join('\n\n'),
    ...(profit.percent === null ? {} : { profitPercent: profit.percent }),
  })
  return failures
}

interface WhatsAppLock extends Document {
  _id: string
  owner: string
  lockedUntil: Date
}

const maximumAttempts = 3
/** Longer than a worker can run, so a lock only expires after its worker died. */
const lockMs = 70_000
/** Photos sent together arrive as separate webhooks within a few seconds. */
const albumQuietMs = 4_000
const albumMaximumWaitMs = 12_000
/** A worker has 60 seconds. Leave enough of it to finish the last batch. */
const startBatchesForMs = 20_000

const oldestFirst = { sentAt: 1, receivedAt: 1 } as const

/**
 * Only one worker handles a sender at a time. The webhooks of an album arrive
 * at the same moment, and would otherwise each start a product of their own.
 */
async function lockSender(sender: string, owner: string) {
  const locks = (await getDb()).collection<WhatsAppLock>('whatsapp_locks')
  try {
    await locks.updateOne(
      { _id: sender, lockedUntil: { $lte: new Date() } },
      { $set: { owner, lockedUntil: new Date(Date.now() + lockMs) } },
      { upsert: true },
    )
    return true
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) return false
    throw error
  }
}

async function unlockSender(sender: string, owner: string) {
  const locks = (await getDb()).collection<WhatsAppLock>('whatsapp_locks')
  await locks.deleteOne({ _id: sender, owner })
}

/** The sender's next text message, or all the photos they sent before it. */
async function nextBatch(
  events: Collection<WhatsAppQueuedMessage>,
  sender: string,
) {
  const waiting = () =>
    events
      .find({
        sender,
        status: { $in: ['queued', 'processing'] },
        attempts: { $lt: maximumAttempts },
      })
      .sort(oldestFirst)
      .limit(100)
      .toArray()

  let queue = await waiting()
  if (!queue[0] || queue[0].messageType === 'text' || !isAuthorizedWhatsAppSender(sender)) {
    return queue.slice(0, 1)
  }

  const deadline = Date.now() + albumMaximumWaitMs
  while (Date.now() < deadline) {
    const newest = Math.max(...queue.map((event) => event.receivedAt.getTime()))
    const quietFor = Date.now() - newest
    if (quietFor >= albumQuietMs) break
    await new Promise((resolve) => setTimeout(resolve, albumQuietMs - quietFor))
    queue = await waiting()
  }
  const firstText = queue.findIndex((event) => event.messageType === 'text')
  return firstText === -1 ? queue : queue.slice(0, firstText)
}

async function processBatch(batch: WhatsAppQueuedMessage[]) {
  const [first] = batch
  const sender = normalizeWhatsAppNumber(first.sender)
  if (!isAuthorizedWhatsAppSender(sender)) {
    // Not an administrator: route to the customer shopping flow, which has no
    // product-management capabilities whatsoever.
    await handleCustomerMessage(first)
    return []
  }

  const db = await getDb()
  const products = db.collection<ProductDocument>('products')
  const sessions = db.collection<WhatsAppSession>('whatsapp_sessions')
  if (first.messageType !== 'text') {
    return processPhotos(batch, sender, products, sessions)
  }
  await processTextMessage(first, sender, products, sessions)
  return []
}

async function recordFailures(
  events: Collection<WhatsAppQueuedMessage>,
  failures: { event: WhatsAppQueuedMessage; error: unknown }[],
) {
  let givenUp = 0
  for (const { event, error } of failures) {
    console.error(`WhatsApp message processing failed (${event._id}):`, error)
    const isFinal =
      error instanceof PhotoStorageSettingsError || event.attempts + 1 >= maximumAttempts
    if (isFinal && event.messageType !== 'video') givenUp += 1
    await events.updateOne(
      { _id: event._id },
      {
        $set: {
          status: isFinal ? 'failed' : 'queued',
          lastError:
            error instanceof Error
              ? error.message.slice(0, 300)
              : 'Unknown processing error',
        },
        $unset: { lockedAt: '' },
      },
    )
  }
  if (givenUp > 0) {
    const isPhoto = failures[0].event.messageType !== 'text'
    const settings = failures.find(({ error }) => error instanceof PhotoStorageSettingsError)
    await sendWhatsAppText(
      failures[0].event.sender,
      settings
        ? `Your photos could not be saved, because Cloudinary refused the store's details: ${(settings.error as Error).message}. Correct it in Vercel, redeploy, then send the photos again.`
        : isPhoto
        ? `Sorry, ${photoCount(givenUp)} could not be saved. Please send ${givenUp === 1 ? 'it' : 'them'} again.`
        : 'Sorry, something went wrong and I could not handle your last message. Please send it again.',
    ).catch(() => {})
  }
}

export async function processWhatsAppQueue(maximumBatches = 1) {
  await ensurePublishingIndexes()
  const events = (await getDb()).collection<WhatsAppQueuedMessage>(
    'whatsapp_events',
  )
  const startedAt = Date.now()
  const owner = new ObjectId().toHexString()
  const stale = () => new Date(Date.now() - lockMs)
  await events.updateMany(
    {
      status: 'processing',
      attempts: { $gte: maximumAttempts },
      lockedAt: { $lt: stale() },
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
  let failed = 0
  const busySenders: string[] = []

  for (let index = 0; index < maximumBatches; index += 1) {
    if (Date.now() - startedAt > startBatchesForMs) break
    const next = await events.findOne(
      {
        attempts: { $lt: maximumAttempts },
        sender: { $nin: busySenders },
        $or: [
          { status: 'queued' },
          { status: 'processing', lockedAt: { $lt: stale() } },
        ],
      },
      { sort: oldestFirst },
    )
    if (!next) break
    if (!(await lockSender(next.sender, owner))) {
      // The worker holding this sender looks for new messages after it unlocks.
      busySenders.push(next.sender)
      continue
    }

    try {
      const batch = await nextBatch(events, next.sender)
      if (batch.length === 0) continue
      await events.updateMany(
        { _id: { $in: batch.map((event) => event._id) } },
        {
          $set: { status: 'processing', lockedAt: new Date() },
          $inc: { attempts: 1 },
        },
      )

      let failures: { event: WhatsAppQueuedMessage; error: unknown }[]
      try {
        failures = await processBatch(batch)
      } catch (error) {
        failures = batch.map((event) => ({ event, error }))
      }
      const failedIds = new Set(failures.map(({ event }) => event._id))
      const done = batch.map((event) => event._id).filter((id) => !failedIds.has(id))
      await events.updateMany(
        { _id: { $in: done } },
        {
          $set: { status: 'completed', processedAt: new Date() },
          $unset: { lockedAt: '', lastError: '' },
        },
      )
      if (failures.length > 0) await recordFailures(events, failures)
      completed += done.length
      failed += failures.length
    } finally {
      await unlockSender(next.sender, owner)
    }
  }

  return { completed, failed }
}
