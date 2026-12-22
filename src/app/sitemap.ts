import type { MetadataRoute } from 'next'
import { col } from '@/lib/collections'
import { publishedFilter } from '@/lib/catalog-queries'
import { getSiteUrl } from '@/lib/site-url'
import type { ProductDocument } from '@/lib/products'

export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = getSiteUrl() || 'http://localhost:3000'
  const staticRoutes: MetadataRoute.Sitemap = ['', '/products', '/deals', '/why-us', '/support', '/assistant', '/privacy', '/data-deletion'].map((path) => ({
    url: `${base}${path}`,
    changeFrequency: 'weekly',
    priority: path === '' ? 1 : 0.7,
  }))
  try {
    const products = await (await col<ProductDocument>('products')).find(publishedFilter, { projection: { slug: 1, updatedAt: 1 } }).limit(5000).toArray()
    return [...staticRoutes, ...products.map((p) => ({ url: `${base}/products/${p.slug || p._id.toHexString()}`, lastModified: p.updatedAt, changeFrequency: 'weekly' as const, priority: 0.8 }))]
  } catch {
    return staticRoutes
  }
}
