import type { Metadata } from 'next'
import Link from 'next/link'
import { HomeHero } from '@/components/layout/home-hero'
import { BigLinks } from '@/components/layout/big-links'
import { Deck } from '@/components/layout/deck'
import { Showcase } from '@/components/layout/showcase'
import { Spotlight } from '@/components/layout/spotlight'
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
import { jsonLdHtml, storeJsonLd } from '@/lib/seo'
import { getSiteUrl } from '@/lib/site-url'
import { getSupportWhatsApp, safely, whatsappLink } from '@/lib/store-info'
import type { ReviewDocument } from '@/types/product'
import type { ProductResponse } from '@/lib/products'

// Always rendered from MongoDB so a newly approved product shows up immediately.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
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
  const spotlight = newest.find((p) => p.image)
  const wa = whatsappLink(whatsapp, 'Hello JUSTGadget, I would like to buy a gadget.')

  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml(storeJsonLd(getSiteUrl(), whatsapp))} />
      <SiteHeader />
      <HomeHero />

      {categories.length > 0 && (
        <section className="deals">
          <div className="section-heading"><div><p className="section-kicker">Browse</p><h2>Shop by category</h2></div></div>
          <BigLinks links={categories.map((c) => ({
            title: c.name,
            note: c.count ? `${c.count} gadget${c.count === 1 ? '' : 's'}` : 'No gadgets yet',
            href: `/products?category=${encodeURIComponent(c.name)}`,
          }))} />
        </section>
      )}

      <Section id="featured" kicker="Hand-picked" title="Featured devices" href="/products" products={featured} empty />
      <Showcase label="How we sell" photo="/premium-phone.jpg" words={['Tested.', 'Graded.', 'Yours.']} />
      {spotlight && <Spotlight product={spotlight} />}
      <Section kicker="Just in" title={spotlight ? 'More new arrivals' : 'New arrivals'} href="/products?sort=newest" products={newest.filter((p) => p !== spotlight)} />
      <Section kicker="Customer favourites" title="Best sellers" href="/products?sort=popular" products={best} />
      <Section id="deals" kicker="Limited offers" title="Special deals" href="/deals" products={deals} />

      <section className="jg-why">
        <div className="section-heading"><div><p className="section-kicker">Why JUSTGadget</p><h2>Buy with confidence</h2></div></div>
        <Deck cards={[
          { title: 'Tested before sale', text: 'Every device goes through a checklist, and the grade and battery health are stated up front.' },
          { title: 'Secure payments', text: 'Card and bank payments are processed by Paystack. We never see or store your card details.' },
          { title: 'Confirmed on both sides', text: 'We tell you when your order ships, and you confirm when it reaches you.' },
          { title: 'Real support', text: 'Talk to a person on WhatsApp, before and after you buy.' },
        ]} />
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
          {wa ? (
            <a className="support-button" href={wa} target="_blank" rel="noreferrer">Chat on WhatsApp →</a>
          ) : (
            <Link className="support-button" href="/assistant">Ask our assistant →</Link>
          )}
        </div>
        <div className="support-chat" aria-hidden="true">
          <span>Is this one still available?</span>
          <span>How is the battery?</span>
          <span>I’ll take it.</span>
        </div>
      </section>

      <section className="jg-why">
        <div className="section-heading"><div><p className="section-kicker">Stay in the loop</p><h2>New gadgets and deals, first.</h2></div></div>
        <NewsletterForm />
      </section>

      <SiteFooter whatsapp={whatsapp} />
    </main>
  )
}
