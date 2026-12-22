import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

export const whatsAppApiVersion =
  process.env.WHATSAPP_GRAPH_API_VERSION || 'v23.0'

function getWhatsAppBaseUrl() {
  if (!/^v\d+\.\d+$/.test(whatsAppApiVersion)) {
    throw new Error('WHATSAPP_GRAPH_API_VERSION is invalid')
  }
  return `https://graph.facebook.com/${whatsAppApiVersion}`
}

function getWhatsAppAccessToken() {
  const token = process.env.WHATSAPP_ACCESS_TOKEN
  if (!token) throw new Error('Missing WHATSAPP_ACCESS_TOKEN')
  return token
}

function safeCompareHex(expected: Buffer, value: string) {
  if (!/^[a-f\d]+$/i.test(value)) return false
  const actual = Buffer.from(value, 'hex')
  return actual.length === expected.length && timingSafeEqual(expected, actual)
}

export function verifyWhatsAppSignature(rawBody: string, signature: string) {
  const appSecret = process.env.WHATSAPP_APP_SECRET
  if (!appSecret || !signature.startsWith('sha256=')) return false

  const expected = createHmac('sha256', appSecret)
    .update(rawBody)
    .digest()
  return safeCompareHex(expected, signature.slice('sha256='.length))
}

export function isWhatsAppWebhookConfigured() {
  return Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN &&
      process.env.WHATSAPP_PHONE_NUMBER_ID &&
      process.env.WHATSAPP_VERIFY_TOKEN &&
      process.env.WHATSAPP_APP_SECRET,
  )
}

export function normalizeWhatsAppNumber(value: string) {
  return value.replace(/\D/g, '')
}

export function isAuthorizedWhatsAppSender(sender: string) {
  const configuredNumbers =
    process.env.WHATSAPP_ADMIN_NUMBERS || process.env.WHATSAPP_ALERT_TO || ''
  const allowedNumbers = configuredNumbers
    .split(',')
    .map(normalizeWhatsAppNumber)
    .filter(Boolean)

  return allowedNumbers.includes(normalizeWhatsAppNumber(sender))
}

/** Meta's reason for a refused request, for the logs. Never includes the token. */
async function describeGraphError(response: Response) {
  const body: unknown = await response.json().catch(() => null)
  const error =
    body && typeof body === 'object' && 'error' in body ? body.error : null
  if (!error || typeof error !== 'object') return `status ${response.status}`
  const code = 'code' in error ? String(error.code) : 'unknown'
  const message =
    'message' in error ? String(error.message).slice(0, 300) : 'no message'
  return `status ${response.status}, code ${code}: ${message}`
}

export async function sendWhatsAppText(to: string, text: string) {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID
  if (!phoneNumberId) throw new Error('Missing WHATSAPP_PHONE_NUMBER_ID')

  const response = await fetch(
    `${getWhatsAppBaseUrl()}/${phoneNumberId}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${getWhatsAppAccessToken()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: normalizeWhatsAppNumber(to),
        type: 'text',
        text: { body: text.slice(0, 4000), preview_url: false },
      }),
      signal: AbortSignal.timeout(5_000),
    },
  )

  if (!response.ok) {
    console.error(`WhatsApp text send failed with ${await describeGraphError(response)}`)
    throw new Error('WhatsApp message could not be sent')
  }
}

export async function sendWhatsAppTemplate(
  to: string,
  templateName: string,
  language: string,
  parameters: string[],
): Promise<'sent' | 'not_configured' | 'failed'> {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN
  if (!phoneNumberId || !accessToken) return 'not_configured'

  if (!/^[a-z0-9_]+$/.test(templateName)) {
    console.error('WhatsApp template name is invalid')
    return 'failed'
  }

  try {
    const response = await fetch(
      `${getWhatsAppBaseUrl()}/${phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: normalizeWhatsAppNumber(to),
          type: 'template',
          template: {
            name: templateName,
            language: { code: language },
            components: [
              {
                type: 'body',
                parameters: parameters.map((text) => ({
                  type: 'text',
                  text: text.slice(0, 500),
                })),
              },
            ],
          },
        }),
        signal: AbortSignal.timeout(5_000),
      },
    )

    if (!response.ok) {
      console.error(`WhatsApp template send failed with ${await describeGraphError(response)}`)
      return 'failed'
    }

    return 'sent'
  } catch (error) {
    console.error('WhatsApp template request failed:', error)
    return 'failed'
  }
}

export interface WhatsAppMedia {
  bytes: Buffer
  mimeType: string
  filename: string
}

const maximumImageBytes = 10 * 1024 * 1024
const supportedImageTypes = new Map([
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
])

export async function downloadWhatsAppImage(
  mediaId: string,
): Promise<WhatsAppMedia> {
  const token = getWhatsAppAccessToken()
  const metadataResponse = await fetch(
    `${getWhatsAppBaseUrl()}/${encodeURIComponent(mediaId)}`,
    {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(4_000),
    },
  )
  if (!metadataResponse.ok) {
    console.error(
      `WhatsApp media metadata request failed with status ${metadataResponse.status}`,
    )
    throw new Error('Unable to retrieve WhatsApp image metadata')
  }

  const metadata: unknown = await metadataResponse.json()
  if (
    !metadata ||
    typeof metadata !== 'object' ||
    !('url' in metadata) ||
    typeof metadata.url !== 'string' ||
    !('mime_type' in metadata) ||
    typeof metadata.mime_type !== 'string'
  ) {
    throw new Error('WhatsApp returned invalid image metadata')
  }

  const extension = supportedImageTypes.get(metadata.mime_type.toLowerCase())
  if (!extension) throw new Error('WhatsApp image type is not supported')
  if (
    'file_size' in metadata &&
    typeof metadata.file_size === 'number' &&
    metadata.file_size > maximumImageBytes
  ) {
    throw new Error('WhatsApp image exceeds the 10 MB limit')
  }

  const mediaUrl = new URL(metadata.url)
  const allowedHost =
    mediaUrl.hostname === 'lookaside.fbsbx.com' ||
    mediaUrl.hostname.endsWith('.fbcdn.net')
  if (mediaUrl.protocol !== 'https:' || !allowedHost) {
    throw new Error('WhatsApp returned an unexpected image URL')
  }

  const imageResponse = await fetch(mediaUrl, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(8_000),
  })
  if (!imageResponse.ok) {
    console.error(
      `WhatsApp image download failed with status ${imageResponse.status}`,
    )
    throw new Error('Unable to download WhatsApp image')
  }

  const bytes = Buffer.from(await imageResponse.arrayBuffer())
  if (bytes.length === 0 || bytes.length > maximumImageBytes) {
    throw new Error('WhatsApp image size is invalid')
  }

  return {
    bytes,
    mimeType: metadata.mime_type.toLowerCase(),
    filename: `${createHash('sha256').update(mediaId).digest('hex')}.${extension}`,
  }
}
