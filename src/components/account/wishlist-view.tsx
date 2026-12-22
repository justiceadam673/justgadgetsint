'use client'

import { useEffect, useState } from 'react'
import { ProductCard } from '@/components/products/product-card'
import { EmptyState } from '@/components/ui/empty-state'
import type { ProductResponse } from '@/lib/products'

export function WishlistView() {
  const [products, setProducts] = useState<ProductResponse[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    fetch('/api/customers/wishlist')
      .then((r) => { if (!r.ok) throw new Error(); return r.json() })
      .then((d) => setProducts(d.products || []))
      .catch(() => { setProducts([]); setError('We could not load your wishlist. Please refresh the page.') })
  }, [])
  async function remove(id: string) {
    setError('')
    const r = await fetch('/api/customers/wishlist', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ productId: id }) }).catch(() => null)
    if (!r?.ok) return setError('We could not remove that item. Please try again.')
    setProducts((p) => (p || []).filter((x) => x.id !== id))
  }
  if (products === null) return <div className="compact-products" role="status" aria-label="Loading your wishlist">{[0, 1, 2].map((i) => <div key={i} className="ui-skeleton" />)}</div>
  return (
    <>
      {error && <p role="alert" className="jg-err">{error}</p>}
      {!products.length && !error && <section className="ui-card"><EmptyState icon="heart" title="Nothing saved yet" text="Save a gadget from its product page and it will wait for you here." href="/products" action="Browse gadgets" /></section>}
      <div className="compact-products">
        {products.map((p) => (
          <div key={p.id} className="wish-item">
            <ProductCard product={p} />
            <button type="button" className="wish-remove" onClick={() => remove(p.id)} aria-label={`Remove ${p.name} from wishlist`}>Remove</button>
          </div>
        ))}
      </div>
    </>
  )
}
