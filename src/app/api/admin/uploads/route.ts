import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { ApiError, errorResponse, json } from '@/lib/api'
import { adminGate } from '@/lib/auth'
import { PhotoStorageSettingsError, uploadProductImage } from '@/lib/cloudinary'

export const runtime = 'nodejs'

const MAX_BYTES = 5 * 1024 * 1024

/** Sniff real file type from magic bytes; never trust the client-supplied MIME type. */
function detectImage(bytes: Buffer): { mime: string; ext: string } | null {
  if (bytes.length > 12 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' }
  if (bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' }
  if (bytes.length > 12 && bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP') return { mime: 'image/webp', ext: 'webp' }
  return null
}

export async function POST(request: Request) {
  const denied = await adminGate(request)
  if (denied) return denied
  try {
    const form = await request.formData()
    const file = form.get('file')
    if (!(file instanceof File)) throw new ApiError(400, 'Choose an image file')
    if (file.size === 0 || file.size > MAX_BYTES) throw new ApiError(400, 'Images must be between 1 byte and 5 MB')
    const bytes = Buffer.from(await file.arrayBuffer())
    const kind = detectImage(bytes)
    if (!kind) throw new ApiError(400, 'Only genuine JPG, PNG or WebP images are accepted')
    const id = `manual-${createHash('sha256').update(bytes).digest('hex').slice(0, 40)}`
    try {
      const uploaded = await uploadProductImage({ bytes, mimeType: kind.mime, filename: `${id}.${kind.ext}` }, id)
      return json({ url: uploaded.url, thumbnailUrl: uploaded.thumbnailUrl })
    } catch (cloudinaryError) {
      if (process.env.VERCEL) {
        // Vercel's file system is read-only, so there is no local fallback.
        console.error('Cloudinary upload failed:', cloudinaryError)
        if (cloudinaryError instanceof PhotoStorageSettingsError) {
          throw new ApiError(502, `Cloudinary refused the store's details: ${cloudinaryError.message}. Correct it in Vercel, then redeploy.`)
        }
        throw new ApiError(502, 'The image could not be saved to Cloudinary. Check the Cloudinary keys in Vercel.')
      }
      console.warn('Cloudinary upload failed; using local product image storage:', cloudinaryError)
      const uploadDirectory = path.join(process.cwd(), 'public', 'uploads')
      await mkdir(uploadDirectory, { recursive: true })
      const filename = `${id}.${kind.ext}`
      await writeFile(path.join(uploadDirectory, filename), bytes)
      const url = `/uploads/${filename}`
      return json({ url, thumbnailUrl: url })
    }
  } catch (error) {
    return errorResponse(error)
  }
}
