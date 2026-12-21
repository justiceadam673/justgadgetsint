import { createHash } from 'node:crypto'
import type { WhatsAppMedia } from '@/lib/whatsapp'

export interface UploadedProductImage {
  url: string
  thumbnailUrl: string
}

function cloudinarySignature(parameters: Record<string, string>, secret: string) {
  const serialized = Object.entries(parameters)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${value}`)
    .join('&')
  return createHash('sha1').update(`${serialized}${secret}`).digest('hex')
}

export async function uploadProductImage(
  media: WhatsAppMedia,
  sourceMediaId: string,
): Promise<UploadedProductImage> {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME
  const apiKey = process.env.CLOUDINARY_API_KEY
  const apiSecret = process.env.CLOUDINARY_API_SECRET
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('Cloudinary product image storage is not configured')
  }

  const timestamp = Math.floor(Date.now() / 1000).toString()
  const publicId = `whatsapp_${createHash('sha256')
    .update(sourceMediaId)
    .digest('hex')
    .slice(0, 32)}`
  const parameters = {
    folder: 'justgadget/products',
    overwrite: 'true',
    public_id: publicId,
    timestamp,
    // f_auto only works when an image is delivered, not when it is uploaded.
    transformation: 'q_auto',
  }
  const signature = cloudinarySignature(parameters, apiSecret)
  const form = new FormData()
  form.set('file', new Blob([new Uint8Array(media.bytes)], { type: media.mimeType }), media.filename)
  form.set('api_key', apiKey)
  form.set('timestamp', timestamp)
  form.set('folder', parameters.folder)
  form.set('public_id', publicId)
  form.set('overwrite', parameters.overwrite)
  form.set('transformation', parameters.transformation)
  form.set('signature', signature)

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
    { method: 'POST', body: form, signal: AbortSignal.timeout(12_000) },
  )

  if (!response.ok) {
    const responseText = await response.text().catch(() => '')
    console.error(`Cloudinary upload failed with status ${response.status}: ${responseText.slice(0, 500)}`)
    throw new Error(`Product image upload failed (${response.status})`)
  }

  const result: unknown = await response.json()
  if (
    !result ||
    typeof result !== 'object' ||
    !('secure_url' in result) ||
    typeof result.secure_url !== 'string'
  ) {
    throw new Error('Cloudinary returned an invalid upload response')
  }

  const url = new URL(result.secure_url)
  if (url.protocol !== 'https:' || url.hostname !== 'res.cloudinary.com') {
    throw new Error('Cloudinary returned an unexpected image URL')
  }

  return {
    url: url.toString().replace('/upload/', '/upload/q_auto,f_auto/'),
    thumbnailUrl: url
      .toString()
      .replace('/upload/', '/upload/c_fill,w_480,h_480,q_auto,f_auto/'),
  }
}
