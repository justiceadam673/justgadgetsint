'use client'

import Image from 'next/image'
import { useRef, useState } from 'react'
import { Icon } from '@/components/ui/icon'
import { photoThumbnail } from '@/lib/product-photos'

/** All photos of one product. Swipe on a phone, or use the arrows and small photos. */
export function ProductGallery({ images, name }: { images: string[]; name: string }) {
  const track = useRef<HTMLDivElement>(null)
  const thumbs = useRef<HTMLDivElement>(null)
  const [current, setCurrent] = useState(0)

  function onScroll() {
    const el = track.current
    if (!el) return
    const index = Math.round(el.scrollLeft / el.clientWidth)
    if (index === current) return
    setCurrent(index)
    const row = thumbs.current
    const thumb = row?.children[index] as HTMLElement | undefined
    if (row && thumb) row.scrollTo({ left: thumb.offsetLeft - row.offsetLeft - (row.clientWidth - thumb.offsetWidth) / 2 })
  }

  function show(index: number) {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const el = track.current
    el?.scrollTo({ left: index * el.clientWidth, behavior: calm ? 'instant' : 'smooth' })
  }

  if (images.length === 0) {
    return <div className="detail-gallery"><div className="detail-image image-placeholder">JUSTGadget</div></div>
  }

  const many = images.length > 1
  return (
    <div className="detail-gallery">
      <div className="gallery-stage">
        <div
          ref={track}
          className="gallery-track"
          onScroll={onScroll}
          {...(many ? { role: 'region', 'aria-label': `Photos of ${name}`, tabIndex: 0 } : {})}
        >
          {images.map((image, index) => (
            <div className="detail-image" key={`${image}-${index}`} style={index === 0 ? { viewTransitionName: 'product-photo' } : undefined}>
              <Image src={image} alt={many ? `${name}, photo ${index + 1} of ${images.length}` : name} fill sizes="(max-width: 800px) 100vw, 55vw" unoptimized priority={index === 0} />
            </div>
          ))}
        </div>
        {many && (
          <>
            <button type="button" className="gallery-step gallery-back" aria-label="Previous photo" disabled={current === 0} onClick={() => show(current - 1)}><Icon name="back" /></button>
            <button type="button" className="gallery-step gallery-next" aria-label="Next photo" disabled={current === images.length - 1} onClick={() => show(current + 1)}><Icon name="arrow" /></button>
            <span className="gallery-count" aria-live="polite">{current + 1} / {images.length}</span>
          </>
        )}
      </div>
      {many && (
        <div ref={thumbs} className="gallery-thumbs">
          {images.map((image, index) => (
            <button type="button" key={`${image}-${index}`} aria-label={`Show photo ${index + 1}`} aria-current={index === current} onClick={() => show(index)}>
              <Image src={photoThumbnail(image)} alt="" fill sizes="72px" unoptimized />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
