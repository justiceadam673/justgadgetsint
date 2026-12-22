'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState } from 'react'
import { useCart } from '@/hooks/use-cart'
import { EmptyState } from '@/components/ui/empty-state'
import { formatNaira } from '@/lib/catalog'

export function CartView() {
  const { cart, loading, setQuantity } = useCart()
  const [error, setError] = useState('')

  async function change(id: string, qty: number) {
    setError('')
    try {
      await setQuantity(id, qty)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update cart')
    }
  }

  if (loading) return <p>Loading your cart…</p>
  if (!cart.lines.length) {
    return (
      <section className="ui-card"><EmptyState icon="cart" title="Your cart is empty" text="Tested phones, laptops and accessories are waiting in the store." href="/products" action="Browse gadgets" /></section>
    )
  }

  return (
    <div className="jg-cart">
      <ul className="jg-lines">
        {cart.lines.map((line) => (
          <li key={line.productId}>
            <div className="jg-thumb">{line.image && <Image src={line.image} alt="" fill sizes="96px" unoptimized />}</div>
            <div>
              <Link href={`/products/${line.slug}`}><strong>{line.name}</strong></Link>
              <p>{formatNaira(line.unitPrice)}{line.compareAtPrice ? <s className="jg-was">{formatNaira(line.compareAtPrice)}</s> : null}</p>
              {line.issue && <p className="jg-err">{line.issue}</p>}
              <div className="jg-qtyrow">
                <button type="button" aria-label="Decrease quantity" onClick={() => change(line.productId, line.quantity - 1)}>−</button>
                <span aria-live="polite">{line.quantity}</span>
                <button type="button" aria-label="Increase quantity" disabled={line.maxQuantity !== null && line.quantity >= line.maxQuantity} onClick={() => change(line.productId, line.quantity + 1)}>+</button>
                <button type="button" className="text-button" onClick={() => change(line.productId, 0)}>Remove</button>
              </div>
            </div>
            <strong>{formatNaira(line.lineTotal)}</strong>
          </li>
        ))}
      </ul>
      <aside className="jg-summary">
        <h2>Order summary</h2>
        <p><span>Items ({cart.itemCount})</span><strong>{formatNaira(cart.subtotal)}</strong></p>
        <p className="jg-muted">Delivery is calculated at checkout.</p>
        {error && <p role="alert" className="jg-err">{error}</p>}
        {cart.hasIssues ? <p className="jg-err">Please resolve the highlighted items to continue.</p> : null}
        <Link className="primary-button" aria-disabled={cart.hasIssues} href={cart.hasIssues ? '#' : '/checkout'}>Proceed to checkout</Link>
        <Link className="text-button" href="/products">Continue shopping</Link>
      </aside>
    </div>
  )
}
