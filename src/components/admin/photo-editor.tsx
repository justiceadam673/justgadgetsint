'use client'

import Image from 'next/image'
import { useState } from 'react'
import { maximumProductPhotos, photoThumbnail } from '@/lib/product-photos'

const maximumUploadBytes = 4 * 1024 * 1024
const maximumSide = 2000

/** Phone photos are often larger than the server accepts, so shrink those first. */
async function shrink(file: File): Promise<Blob> {
  if (file.size <= maximumUploadBytes) return file
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maximumSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob || file), 'image/jpeg', 0.88))
}

async function upload(file: File) {
  const data = new FormData()
  data.set('file', await shrink(file), file.name)
  const response = await fetch('/api/admin/uploads', { method: 'POST', body: data })
  const result = (await response.json().catch(() => null)) as { url?: string; error?: string } | null
  if (!response.ok || !result?.url) throw new Error(result?.error || 'The photo could not be uploaded')
  return result.url
}

export function PhotoEditor({
  photos,
  onChange,
  onBusy,
  onError,
}: {
  photos: string[]
  onChange: (update: (photos: string[]) => string[]) => void
  onBusy: (busy: boolean) => void
  onError: (message: string) => void
}) {
  const [progress, setProgress] = useState('')
  const [link, setLink] = useState('')
  const room = maximumProductPhotos - photos.length

  async function addFiles(files: File[]) {
    onError('')
    onBusy(true)
    const problems: string[] = []
    if (files.length > room) {
      problems.push(`A product can have up to ${maximumProductPhotos} photos, so ${files.length - room} of these were not added.`)
    }
    const accepted = files.slice(0, room)
    for (const [index, file] of accepted.entries()) {
      setProgress(`Uploading photo ${index + 1} of ${accepted.length}…`)
      try {
        const url = await upload(file)
        onChange((current) => (current.includes(url) ? current : [...current, url]))
      } catch (cause) {
        problems.push(`${file.name}: ${cause instanceof Error ? cause.message : 'The photo could not be uploaded'}`)
      }
    }
    setProgress('')
    onBusy(false)
    if (problems.length > 0) onError(problems.join(' '))
  }

  function move(from: number, to: number) {
    onChange((current) => {
      const next = [...current]
      next.splice(to, 0, ...next.splice(from, 1))
      return next
    })
  }

  function addLink() {
    const url = link.trim()
    if (!url) return
    onChange((current) => (current.includes(url) ? current : [...current, url]))
    setLink('')
  }

  return (
    <div className="admin-form-wide">
      <label>
        <span>Photos ({photos.length} of {maximumProductPhotos}). Choose several at once, JPG, PNG or WebP.</span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          disabled={Boolean(progress) || room <= 0}
          onChange={(event) => {
            const files = Array.from(event.target.files || [])
            event.target.value = ''
            if (files.length > 0) void addFiles(files)
          }}
        />
      </label>
      {progress && <p role="status">{progress}</p>}
      {photos.length > 0 && (
        <ol className="admin-photos">
          {photos.map((photo, index) => (
            <li key={photo}>
              <div className="admin-photo">
                <Image src={photoThumbnail(photo)} alt={`Photo ${index + 1}`} fill sizes="150px" unoptimized />
                {index === 0 && <span>Main photo</span>}
              </div>
              <div className="admin-photo-actions">
                <button type="button" aria-label={`Move photo ${index + 1} earlier`} disabled={index === 0} onClick={() => move(index, index - 1)}>←</button>
                <button type="button" aria-label={`Move photo ${index + 1} later`} disabled={index === photos.length - 1} onClick={() => move(index, index + 1)}>→</button>
                <button type="button" aria-label={`Remove photo ${index + 1}`} onClick={() => onChange((current) => current.filter((item) => item !== photo))}>Remove</button>
              </div>
            </li>
          ))}
        </ol>
      )}
      <label style={{ marginTop: 12 }}>
        <span>Or add a photo by its web address</span>
        <input
          type="url"
          value={link}
          placeholder="https://"
          disabled={room <= 0}
          onChange={(event) => setLink(event.target.value)}
          onBlur={addLink}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            addLink()
          }}
        />
      </label>
    </div>
  )
}
