import type { Metadata } from 'next'
import Link from 'next/link'
import { SiteHeader } from '@/components/layout/site-header'
import { SiteFooter } from '@/components/layout/site-footer'
import { ProductCard } from '@/components/products/product-card'
import { getDealProducts } from '@/lib/catalog-queries'
import { safely } from '@/lib/store-info'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Phone & Laptop Deals in Nigeria | JUSTGadget', description: 'Discounted phones, laptops and gadgets in Nigeria, tested before sale, with clear prices in Naira.', alternates: { canonical: '/deals' } }

export default async function DealsPage() {
  const deals = await safely(() => getDealProducts(48), [])
  return (
    <main className="store-page">
      <SiteHeader />
      <section className="product-catalog">
        <header className="page-title"><p className="section-kicker">Limited offers</p><h1><span>Deals</span></h1></header>
        {deals.length ? (
          <div className="product-grid">{deals.map((p) => <ProductCard key={p.id} product={p} />)}</div>
        ) : (
          <div className="no-results"><p>No discounts are running right now.</p><Link href="/products">Browse all products</Link></div>
        )}
      </section>
      <SiteFooter />
    </main>
  )
}
