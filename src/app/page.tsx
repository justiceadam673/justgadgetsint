import type { Metadata } from 'next'
import Link from 'next/link'
import { HomeHero } from '@/components/layout/home-hero'
import { Showcase } from '@/components/layout/showcase'
import { SiteHeader } from '@/components/layout/site-header'
import { SiteFooter } from '@/components/layout/site-footer'
import { NewsletterForm } from '@/components/layout/newsletter-form'
import { ProductCard } from '@/components/products/product-card'
import {
  getBestSellers,
  getCategories,
  getDealProducts,
  getFeaturedProducts,
  getNewArrivals,
} from '@/lib/catalog-queries'
import { col } from '@/lib/collections'
import { getSupportWhatsApp, safely, whatsappLink } from '@/lib/store-info'
import type { ReviewDocument } from '@/types/product'
import type { ProductResponse } from '@/lib/products'

// Always rendered from MongoDB so a newly approved product shows up immediately.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'JUSTGadget | Tested Gadgets. Honest Prices.',
  description: 'Shop tested phones, laptops and gadgets in Nigeria. Clear grading, secure Paystack payments, and real after-sales support.',
  alternates: { canonical: '/' },
}

function Section({ id, kicker, title, href, products, empty }: { id?: string; kicker: string; title: string; href?: string; products: ProductResponse[]; empty?: boolean }) {
  if (!products.length && !empty) return null
  return (
    <section className="deals" id={id}>
      <div className="section-heading">
        <div>
          <p className="section-kicker">{kicker}</p>
          <h2>{title}</h2>
        </div>
        {href && <Link href={href}>View all →</Link>}
      </div>
      {products.length ? (
        <div className="product-grid">{products.map((p) => <ProductCard key={p.id} product={p} />)}</div>
      ) : (
        <div className="no-results"><p>No products are currently published.</p></div>
      )}
    </section>
  )
}

export default async function Page() {
  const [featured, newest, best, deals, categories, whatsapp, reviews] = await Promise.all([
    safely(() => getFeaturedProducts(4), []),
    safely(() => getNewArrivals(4), []),
    safely(() => getBestSellers(4), []),
    safely(() => getDealProducts(4), []),
    safely(() => getCategories(), []),
    getSupportWhatsApp(),
    safely(async () => (await col<ReviewDocument>('reviews')).find({ status: 'published', rating: { $gte: 4 } }).sort({ createdAt: -1 }).limit(3).toArray(), []),
  ])
  const wa = whatsappLink(whatsapp, 'Hello JUSTGadget, I would like to buy a gadget.')

  return (
    <main>
      <SiteHeader />
      <HomeHero />

      {categories.length > 0 && (
        <section className="deals">
          <div className="section-heading"><div><p className="section-kicker">Browse</p><h2>Shop by category</h2></div></div>
          <div className="jg-chips">
            {categories.map((c) => (
              <Link key={c.slug} href={`/products?category=${encodeURIComponent(c.name)}`}>{c.name} <small>{c.count}</small></Link>
            ))}
          </div>
        </section>
      )}

      <Section id="featured" kicker="Hand-picked" title="Featured devices" href="/products" products={featured} empty />
      <Showcase />
      <Section kicker="Just in" title="New arrivals" href="/products?sort=newest" products={newest} />
      <Section kicker="Customer favourites" title="Best sellers" href="/products?sort=popular" products={best} />
      <Section id="deals" kicker="Limited offers" title="Special deals" href="/deals" products={deals} />

      <section className="jg-why">
        <div className="section-heading"><div><p className="section-kicker">Why JUSTGadget</p><h2>Buy with confidence</h2></div></div>
        <div className="jg-why-grid">
          <div><h3>Tested before sale</h3><p>Every device goes through a checklist, and the grade and battery health are stated up front.</p></div>
          <div><h3>Secure payments</h3><p>Card and bank payments are processed by Paystack. We never see or store your card details.</p></div>
          <div><h3>Confirmed on both sides</h3><p>We tell you when your order ships, and you confirm when it reaches you.</p></div>
          <div><h3>Real support</h3><p>Talk to a person on WhatsApp, before and after you buy.</p></div>
        </div>
      </section>

      {reviews.length > 0 && (
        <section className="jg-why">
          <div className="section-heading"><div><p className="section-kicker">Customers say</p><h2>Testimonials</h2></div></div>
          <div className="jg-why-grid">
            {reviews.map((r) => (
              <blockquote key={r._id.toHexString()}>
                <p>{'★'.repeat(r.rating)}</p>
                <p>{r.body}</p>
                <footer>— {r.authorName}{r.verifiedPurchase ? ' · Verified purchase' : ''}</footer>
              </blockquote>
            ))}
          </div>
        </section>
      )}

      <section className="support" id="support">
        <div>
          <p className="section-kicker">Prefer chat?</p>
          <h2>Shop directly on WhatsApp.</h2>
        </div>
        {wa ? (
          <a className="support-button" href={wa} target="_blank" rel="noreferrer">Chat on WhatsApp →</a>
        ) : (
          <Link className="support-button" href="/assistant">Ask our assistant →</Link>
        )}
      </section>

      <section className="jg-why">
        <div className="section-heading"><div><p className="section-kicker">Stay in the loop</p><h2>New gadgets and deals, first.</h2></div></div>
        <NewsletterForm />
      </section>

      <SiteFooter whatsapp={whatsapp} />
    </main>
  )
}
