import { createHash } from 'node:crypto'
import type { WhatsAppMedia } from '@/lib/whatsapp'

export interface UploadedProductImage {
  url: string
  thumbnailUrl: string
}

/** Cloudinary refused the store's own settings, so trying again cannot help. */
export class PhotoStorageSettingsError extends Error {}

/**
 * Cloudinary shows the name inside a line such as
 * CLOUDINARY_URL=cloudinary://<key>:<secret>@<name>, so accept that line too.
 */
export function readCloudName(value = '') {
  return (value.includes('@') ? value.slice(value.lastIndexOf('@') + 1) : value)
    .trim()
    .replace(/^["']|["'/]+$/g, '')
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
  const cloudName = readCloudName(process.env.CLOUDINARY_CLOUD_NAME)
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim()
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim()
  if (!cloudName || !apiKey || !apiSecret) {
    throw new PhotoStorageSettingsError('the Cloudinary details are missing')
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
    if (response.status === 401) {
      // Only the kind of mistake: Cloudinary's own text can repeat the key.
      throw new PhotoStorageSettingsError(
        /cloud_name/i.test(responseText)
          ? `"${cloudName}" is not a Cloudinary cloud name (CLOUDINARY_CLOUD_NAME)`
          : /api_key/i.test(responseText)
            ? 'the API key is wrong (CLOUDINARY_API_KEY)'
            : /signature/i.test(responseText)
              ? 'the API secret does not match the API key (CLOUDINARY_API_SECRET)'
              : 'it did not accept the cloud name, API key and API secret',
      )
    }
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
