import { authorizeAdmin } from '@/lib/admin-auth'
import { getDb } from '@/lib/db'
import { isWhatsAppWebhookConfigured, whatsAppApiVersion } from '@/lib/whatsapp'
import { getSiteUrl } from '@/lib/site-url'
import { ensurePublishingIndexes } from '@/lib/publishing-db'
import type { ProductDocument } from '@/lib/products'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const unauthorized = authorizeAdmin(request)
  if (unauthorized) return unauthorized

  try {
    await ensurePublishingIndexes()
    const db = await getDb()
    const products = db.collection<ProductDocument>('products')
    const events = db.collection('whatsapp_events')
    const [importedProducts, pendingProducts, publishedProducts, lastEvent] =
      await Promise.all([
        products.countDocuments({ source: 'whatsapp' }),
        products.countDocuments({
          source: 'whatsapp',
          status: { $in: ['draft', 'pending'] },
        }),
        products.countDocuments({
          source: 'whatsapp',
          status: 'published',
        }),
        events.findOne(
          { status: 'completed' },
          {
            sort: { receivedAt: -1 },
            projection: { receivedAt: 1 },
          },
        ),
      ])

    let connected = false
    let connectedPhoneNumber: string | null = null
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID
    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN
    if (phoneNumberId && accessToken) {
      try {
        const response = await fetch(
          `https://graph.facebook.com/${whatsAppApiVersion}/${encodeURIComponent(phoneNumberId)}?fields=display_phone_number,verified_name`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
            signal: AbortSignal.timeout(8_000),
          },
        )
        if (response.ok) {
          const data: unknown = await response.json()
          if (
            data &&
            typeof data === 'object' &&
            'display_phone_number' in data &&
            typeof data.display_phone_number === 'string'
          ) {
            connected = true
            connectedPhoneNumber = data.display_phone_number
          }
        } else {
          console.error(
            `WhatsApp connection check failed with status ${response.status}`,
          )
        }
      } catch (error) {
        console.error('WhatsApp connection check failed:', error)
      }
    }

    const siteUrl = getSiteUrl()
    return Response.json({
      connected,
      connectedPhoneNumber,
      webhookConfigured: isWhatsAppWebhookConfigured(),
      webhookUrl: siteUrl ? `${siteUrl}/api/whatsapp/webhook` : null,
      lastSuccessfulMessageAt:
        lastEvent?.receivedAt instanceof Date
          ? lastEvent.receivedAt.toISOString()
          : null,
      importedProducts,
      pendingProducts,
      publishedProducts,
    })
  } catch (error) {
    console.error('Failed to load WhatsApp integration status:', error)
    return Response.json(
      { error: 'Unable to load WhatsApp integration status' },
      { status: 500 },
    )
  }
}
