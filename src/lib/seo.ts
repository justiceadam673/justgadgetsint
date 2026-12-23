import type { ProductResponse } from '@/lib/products'
import { formatNaira } from '@/lib/catalog'

export const STORE_NAME = 'JUSTGadget'
export const STORE_DESCRIPTION =
  'Buy tested phones, laptops and gadgets in Nigeria from JUSTGadget, Bauchi. Clear grading, prices in Naira, secure Paystack payments and real after-sales support.'
export const SHARE_IMAGE = { url: '/share-image.jpg', width: 1200, height: 630, alt: 'JUSTGadget: tested gadgets, honest prices' }

/** Page metadata replaces the layout's openGraph object instead of merging with it, so pages that set their own spread this. */
export const OPEN_GRAPH = { siteName: STORE_NAME, type: 'website' as const, locale: 'en_NG' }

/** JSON for a <script type="application/ld+json">, safe against "</script>" in product text. */
export function jsonLdHtml(data: unknown) {
  return { __html: JSON.stringify(data).replace(/</g, '\\u003c') }
}

/** Tells Google the store's name, its other spellings, its logo and where it is. */
export function storeJsonLd(base: string, whatsapp: string) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${base}/#website`,
        url: `${base}/`,
        name: STORE_NAME,
        alternateName: ['JUSTGadgetint', 'JUST Gadget', 'justgadgetsint'],
        publisher: { '@id': `${base}/#store` },
      },
      {
        '@type': 'OnlineStore',
        '@id': `${base}/#store`,
        url: `${base}/`,
        name: STORE_NAME,
        description: STORE_DESCRIPTION,
        logo: `${base}/icon.png`,
        image: `${base}${SHARE_IMAGE.url}`,
        areaServed: 'NG',
        address: { '@type': 'PostalAddress', addressLocality: 'Bauchi', addressCountry: 'NG' },
        ...(whatsapp ? { contactPoint: { '@type': 'ContactPoint', contactType: 'customer service', telephone: `+${whatsapp}` } } : {}),
      },
    ],
  }
}

type DescribedProduct = Pick<ProductResponse, 'name' | 'description' | 'effectivePrice' | 'condition'>

/** Search result text: name and price first, then as much of the description as fits. */
export function productDescription(product: DescribedProduct) {
  const price = product.effectivePrice === null ? '' : ` for ${formatNaira(product.effectivePrice)}`
  const details = product.description.split(/\s*\n+\s*/).map((line) => line.trim()).filter(Boolean).join(', ')
  const text = `Buy ${product.name}${price} at JUSTGadget, Nigeria.${details ? ` ${details}` : ''}`
  if (text.length <= 160) return text
  const cut = text.slice(0, 159)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 100)).replace(/[\s,.;:]+$/, '')}…`
}
