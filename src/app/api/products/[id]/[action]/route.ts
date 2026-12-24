import { revalidateCatalog } from '@/lib/cache'
import { adminGate } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { getSiteUrl } from '@/lib/site-url'
import {
  isProductPublishable,
  toProductResponse,
  type ProductDocument,
} from '@/lib/products'
import { needsVendorPrice } from '@/lib/pricing'
import { sendWhatsAppText } from '@/lib/whatsapp'
import { ensurePublishingIndexes } from '@/lib/publishing-db'
import { ObjectId } from 'mongodb'

export const runtime = 'nodejs'

type RouteContext = {
  params: Promise<{ id: string; action: string }>
}

export async function POST(request: Request, context: RouteContext) {
  const unauthorized = await adminGate(request)
  if (unauthorized) return unauthorized

  const { id, action } = await context.params
  if (!ObjectId.isValid(id)) {
    return Response.json({ error: 'Invalid product ID' }, { status: 400 })
  }
  if (!['approve', 'publish', 'reject', 'unpublish'].includes(action)) {
    return Response.json({ error: 'Unsupported product action' }, { status: 404 })
  }

  try {
    await ensurePublishingIndexes()
    const collection = (await getDb()).collection<ProductDocument>('products')
    const product = await collection.findOne({ _id: new ObjectId(id) })
    if (!product) {
      return Response.json({ error: 'Product not found' }, { status: 404 })
    }

    if (action === 'unpublish') {
      const updatedAt = new Date()
      await collection.updateOne(
        { _id: product._id },
        { $set: { status: 'draft', updatedAt } },
      )
      revalidateCatalog(product.slug)
      return Response.json({
        product: toProductResponse({ ...product, status: 'draft', updatedAt }, true),
        notificationSent: false,
      })
    }

    if (action === 'reject') {
      const updatedAt = new Date()
      await collection.updateOne(
        { _id: product._id },
        { $set: { status: 'rejected', updatedAt } },
      )
      let notificationSent = false
      if (product.source === 'whatsapp' && product.whatsappSender) {
        try {
          await sendWhatsAppText(
            product.whatsappSender,
            `The listing for "${product.name || 'your product'}" was rejected. Please review it in the JUSTGadget admin dashboard.`,
          )
          notificationSent = true
        } catch (error) {
          console.error('Could not send product rejection notice:', error)
        }
      }
      return Response.json({
        product: toProductResponse({
          ...product,
          status: 'rejected',
          updatedAt,
        }, true),
        notificationSent,
      })
    }

    if (!isProductPublishable(product)) {
      return Response.json(
        {
          error: 'Add a product name, category, and positive price before publishing',
        },
        { status: 422 },
      )
    }

    if (needsVendorPrice(product)) {
      return Response.json(
        { error: "Check the vendor's price and save the product first, so your profit is added" },
        { status: 422 },
      )
    }

    const publishedAt = product.publishedAt || new Date()
    const updatedAt = new Date()
    await collection.updateOne(
      { _id: product._id },
      { $set: { status: 'published', publishedAt, updatedAt } },
    )

    revalidateCatalog(product.slug)
    let notificationSent = false
    if (product.source === 'whatsapp' && product.whatsappSender) {
      const siteUrl = getSiteUrl()
      const productUrl = siteUrl
        ? `${siteUrl}/products/${product.slug || product._id.toHexString()}`
        : `/products/${product.slug || product._id.toHexString()}`
      try {
        await sendWhatsAppText(
          product.whatsappSender,
          `"${product.name}" is now published on JUSTGadget: ${productUrl}`,
        )
        notificationSent = true
      } catch (error) {
        console.error('Could not send product publication notice:', error)
      }
    }

    return Response.json({
      product: toProductResponse({
        ...product,
        status: 'published',
        publishedAt,
        updatedAt,
      }, true),
      notificationSent,
    })
  } catch (error) {
    console.error(`Failed to ${action} product:`, error)
    return Response.json(
      { error: 'Unable to update product status' },
      { status: 500 },
    )
  }
}
