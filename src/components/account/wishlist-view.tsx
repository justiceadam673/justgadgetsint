'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ProductCard } from '@/components/products/product-card'
import type { ProductResponse } from '@/lib/products'

export function WishlistView() {
  const [products, setProducts] = useState<ProductResponse[] | null>(null)
  useEffect(() => { fetch('/api/customers/wishlist').then((r) => r.json()).then((d) => setProducts(d.products || [])).catch(() => setProducts([])) }, [])
  async function remove(id: string) {
    await fetch('/api/customers/wishlist', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ productId: id }) })
    setProducts((p) => (p || []).filter((x) => x.id !== id))
  }
  if (products === null) return <p>Loading…</p>
  if (!products.length) return <p>Your wishlist is empty. <Link href="/products">Browse products</Link></p>
  return (
    <div className="product-grid">
      {products.map((p) => (
        <div key={p.id}><ProductCard product={p} /><button className="text-button" onClick={() => remove(p.id)}>Remove from wishlist</button></div>
      ))}
    </div>
  )
}
