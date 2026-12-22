'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { flyToCart } from '@/components/motion/effects'
import { addToCartRequest } from '@/hooks/use-cart'
import { useAuth } from '@/hooks/use-auth'

export function ProductActions({ productId, inStock, stockRemaining, whatsappHref }: { productId: string; inStock: boolean; stockRemaining: number | null; whatsappHref: string }) {
  const router = useRouter()
  const { user } = useAuth()
  const [quantity, setQuantity] = useState(1)
  const [busy, setBusy] = useState<'cart' | 'buy' | null>(null)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [wished, setWished] = useState(false)
  const max = Math.min(stockRemaining ?? 20, 20)

  useEffect(() => {
    if (!user) return
    fetch('/api/customers/wishlist').then((r) => r.json()).then((d) => setWished((d.productIds || []).includes(productId))).catch(() => undefined)
  }, [user, productId])

  async function add(buyNow: boolean) {
    setBusy(buyNow ? 'buy' : 'cart')
    setMessage(null)
    try {
      await addToCartRequest(productId, quantity)
      if (buyNow) router.push('/checkout')
      else {
        flyToCart(document.querySelector('.detail-image'))
        setMessage({ ok: true, text: 'Added to your cart.' })
      }
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : 'Could not add to cart' })
    } finally {
      setBusy(null)
    }
  }

  async function toggleWishlist() {
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(window.location.pathname)}`)
      return
    }
    const r = await fetch('/api/customers/wishlist', { method: wished ? 'DELETE' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ productId }) })
    if (r.ok) setWished(!wished)
  }

  return (
    <div className="jg-actions">
      {inStock && (
        <label className="jg-qty">Quantity
          <select value={quantity} onChange={(e) => setQuantity(Number(e.target.value))}>
            {Array.from({ length: Math.max(max, 1) }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      )}
      <button className="primary-button" type="button" disabled={!inStock || busy !== null} onClick={() => add(false)}>{inStock ? (busy === 'cart' ? 'Adding…' : 'Add to cart') : 'Out of stock'}</button>
      <button className="primary-button jg-secondary" type="button" disabled={!inStock || busy !== null} onClick={() => add(true)}>{busy === 'buy' ? 'Please wait…' : 'Buy now'}</button>
      {whatsappHref && <a className="primary-button jg-secondary" href={whatsappHref} target="_blank" rel="noreferrer">Ask on WhatsApp</a>}
      <button className="text-button" type="button" onClick={toggleWishlist} aria-pressed={wished}>{wished ? '♥ In wishlist' : '♡ Add to wishlist'}</button>
      {message && <p role="status" className={message.ok ? 'jg-ok' : 'jg-err'}>{message.text}</p>}
    </div>
  )
}
