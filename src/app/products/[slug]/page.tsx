import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ObjectId } from 'mongodb'
import { SiteHeader } from '@/components/layout/site-header'
import { SiteFooter } from '@/components/layout/site-footer'
import { ProductCard } from '@/components/products/product-card'
import { ProductActions } from '@/components/products/product-actions'
import { ReviewForm } from '@/components/products/review-form'
import { formatNaira } from '@/lib/catalog'
import { getProductBySlug, getRelatedProducts } from '@/lib/catalog-queries'
import { col } from '@/lib/collections'
import { getSiteUrl } from '@/lib/site-url'
import { getSupportWhatsApp, safely, whatsappLink } from '@/lib/store-info'
import type { ReviewDocument } from '@/types/product'

// Cached for a minute; admin/publish/stock changes call revalidateCatalog() for instant refresh.
export const revalidate = 60

type RouteProps = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const { slug } = await params
  const product = await safely(() => getProductBySlug(slug), null)
  if (!product) return { title: 'Product not found | JUSTGadget', robots: { index: false } }
  const description = (product.description || `${product.name} available at JUSTGadget.`).slice(0, 160)
  const canonical = `/products/${product.slug}`
  return {
    title: `${product.name} | JUSTGadget`,
    description,
    alternates: { canonical },
    openGraph: { title: product.name, description, url: canonical, type: 'website', images: product.image ? [{ url: product.image }] : undefined },
    twitter: { card: product.image ? 'summary_large_image' : 'summary', title: product.name, description, images: product.image ? [product.image] : undefined },
  }
}

export default async function ProductDetailsPage({ params }: RouteProps) {
  const { slug } = await params
  const product = await getProductBySlug(slug)
  if (!product) notFound()

  const [related, reviews, whatsapp] = await Promise.all([
    safely(() => getRelatedProducts(product, 4), []),
    safely(async () => (await col<ReviewDocument>('reviews')).find({ productId: new ObjectId(product.id), status: 'published' }).sort({ createdAt: -1 }).limit(20).toArray(), []),
    getSupportWhatsApp(),
  ])
  const images = product.images.length ? product.images : product.image ? [product.image] : []
  const base = getSiteUrl() || ''
  const wa = whatsappLink(whatsapp, `Hello JUSTGadget, I'm interested in ${product.name} (${base}/products/${product.slug}).`)

  // Only publish structured data for values that really exist.
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    ...(product.description ? { description: product.description } : {}),
    ...(images.length ? { image: images } : {}),
    ...(product.sku ? { sku: product.sku } : {}),
    ...(product.brand ? { brand: { '@type': 'Brand', name: product.brand } } : {}),
    ...(product.ratingCount > 0 ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: product.ratingAverage, reviewCount: product.ratingCount } } : {}),
    offers: {
      '@type': 'Offer',
      url: `${base}/products/${product.slug}`,
      priceCurrency: 'NGN',
      price: product.effectivePrice ?? 0,
      availability: product.inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      ...(product.condition && /new/i.test(product.condition) ? { itemCondition: 'https://schema.org/NewCondition' } : product.condition ? { itemCondition: 'https://schema.org/UsedCondition' } : {}),
    },
  }

  const specs: [string, string][] = [
    ['Brand', product.brand],
    ['Model', product.model || ''],
    ['Condition', product.condition],
    ['Storage', product.storage],
    ['Battery', product.battery],
    ['Colour', product.colour],
    ['SKU', product.sku],
    ...Object.entries(product.specifications ?? {}),
  ]

  return (
    <main className="store-page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <SiteHeader />
      <article className="product-detail">
        <Link className="detail-back" href="/products">← Back to products</Link>
        <div className="detail-layout">
          <div className="detail-gallery">
            {images.length ? images.map((image, index) => (
              <div className="detail-image" key={`${image}-${index}`} style={index === 0 ? { viewTransitionName: 'product-photo' } : undefined}>
                <Image src={image} alt={`${product.name}${index ? `, image ${index + 1}` : ''}`} fill sizes="(max-width: 800px) 100vw, 55vw" unoptimized priority={index === 0} />
              </div>
            )) : <div className="detail-image image-placeholder">JUSTGadget</div>}
          </div>
          <div className="detail-copy">
            <p className="section-kicker">{product.category}</p>
            <h1>{product.name}</h1>
            {product.ratingCount > 0 && <p aria-label={`Rated ${product.ratingAverage} out of 5`}>★ {product.ratingAverage} ({product.ratingCount} review{product.ratingCount === 1 ? '' : 's'})</p>}
            <p className="detail-price">
              {product.effectivePrice === null ? 'Contact us for pricing' : formatNaira(product.effectivePrice)}
              {product.discountPercent && product.compareAtPrice ? <> <s className="jg-was">{formatNaira(product.compareAtPrice)}</s> <span className="deal-tag jg-inline-tag">-{product.discountPercent}%</span></> : null}
            </p>
            <p className={product.inStock ? 'jg-ok' : 'jg-err'}>
              {product.inStock ? (product.lowStock && product.stockRemaining !== null ? `Only ${product.stockRemaining} left` : 'In stock') : 'Out of stock'}
            </p>
            {product.description && <p className="detail-description">{product.description}</p>}
            <dl className="detail-specs">
              {specs.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
            <ProductActions productId={product.id} inStock={product.inStock} stockRemaining={product.stockRemaining} whatsappHref={wa} />
          </div>
        </div>

        <section className="jg-why" id="reviews">
          <div className="section-heading"><div><p className="section-kicker">Customer feedback</p><h2>Reviews</h2></div></div>
          {reviews.length ? (
            <div className="jg-why-grid">
              {reviews.map((r) => (
                <blockquote key={r._id.toHexString()}>
                  <p>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)} {r.title && <strong>{r.title}</strong>}</p>
                  <p>{r.body}</p>
                  <footer>— {r.authorName}{r.verifiedPurchase ? ' · Verified purchase' : ''}</footer>
                </blockquote>
              ))}
            </div>
          ) : <p>No reviews yet.</p>}
          <ReviewForm productId={product.id} />
        </section>

        {related.length > 0 && (
          <section className="deals">
            <div className="section-heading"><div><p className="section-kicker">You may also like</p><h2>Related products</h2></div></div>
            <div className="product-grid">{related.map((p) => <ProductCard key={p.id} product={p} />)}</div>
          </section>
        )}
      </article>
      <SiteFooter whatsapp={whatsapp} />
    </main>
  )
}
