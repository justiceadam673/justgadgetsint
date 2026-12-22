'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRef, useState } from 'react'
import { formatNaira } from '@/lib/catalog'
import type { ProductResponse } from '@/lib/products'
import { flyToCart, markProductMorph } from '@/components/motion/effects'
import { addToCartRequest } from '@/hooks/use-cart'

export function ProductCard({ product }: { product: ProductResponse }) {
  const [state, setState] = useState<'idle' | 'busy' | 'added' | 'error'>('idle')
  const [message, setMessage] = useState('')
  const photo = useRef<HTMLAnchorElement>(null)

  async function add() {
    setState('busy')
    try {
      await addToCartRequest(product.id, 1)
      flyToCart(photo.current)
      setState('added')
      setTimeout(() => setState('idle'), 1800)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not add')
      setState('error')
    }
  }

  const href = `/products/${encodeURIComponent(product.slug)}`
  return (
    <article className="product-card">
      <Link ref={photo} className="product-image" href={href} onClick={() => photo.current && markProductMorph(photo.current)}>
        {product.discountPercent ? <span className="deal-tag">-{product.discountPercent}%</span> : product.category ? <span className="deal-tag">{product.category}</span> : null}
        {product.image ? (
          <Image src={product.image} alt={product.name} fill sizes="(max-width: 700px) 92vw, 30vw" unoptimized />
        ) : (
          <span className="image-placeholder">No image</span>
        )}
        {product.images.length > 1 && <span className="photo-count">{product.images.length} photos</span>}
      </Link>
      <div className="product-info">
        <div>
          <p className="product-category">{product.brand || product.category}</p>
          <h3><Link href={href} onClick={() => photo.current && markProductMorph(photo.current)}>{product.name}</Link></h3>
        </div>
        <p className="product-price">
          {product.effectivePrice === null ? 'Contact us' : formatNaira(product.effectivePrice)}
          {product.discountPercent && product.compareAtPrice ? <s className="jg-was">{formatNaira(product.compareAtPrice)}</s> : null}
        </p>
      </div>
      <div className="spec-row">
        <span><small>Storage</small>{product.storage || '—'}</span>
        <span><small>Colour</small>{product.colour || '—'}</span>
        <span><small>Status</small>{product.inStock ? (product.lowStock ? `Only ${product.stockRemaining} left` : 'In stock') : 'Out of stock'}</span>
      </div>
      <button className={`card-button ${state === 'added' ? 'is-added' : ''}`} type="button" onClick={add} disabled={!product.inStock || state === 'busy'}>
        {!product.inStock ? 'Out of stock' : state === 'busy' ? 'Adding…' : state === 'added' ? 'Added ✓' : 'Add to cart'}
      </button>
      {state === 'error' && <p role="alert" className="jg-err">{message}</p>}
    </article>
  )
}
