import type { MetadataRoute } from 'next'
import { col } from '@/lib/collections'
import { getCategories, publishedFilter } from '@/lib/catalog-queries'
import { getSiteUrl } from '@/lib/site-url'
import { safely } from '@/lib/store-info'
import type { ProductDocument } from '@/lib/products'

export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = getSiteUrl() || 'http://localhost:3000'
  const staticRoutes: MetadataRoute.Sitemap = ['', '/products', '/price-list', '/deals', '/why-us', '/support', '/assistant', '/privacy', '/data-deletion'].map((path) => ({
    url: `${base}${path}`,
    changeFrequency: 'weekly',
    priority: path === '' ? 1 : 0.7,
  }))
  try {
    const products = await (await col<ProductDocument>('products')).find(publishedFilter, { projection: { slug: 1, updatedAt: 1 } }).limit(5000).toArray()
    const categories = (await safely(getCategories, [])).filter((c) => c.count > 0)
    return [
      ...staticRoutes,
      ...categories.map((c) => ({ url: `${base}/products?category=${encodeURIComponent(c.name)}`, changeFrequency: 'weekly' as const, priority: 0.7 })),
      ...products.map((p) => ({ url: `${base}/products/${p.slug || p._id.toHexString()}`, lastModified: p.updatedAt, changeFrequency: 'weekly' as const, priority: 0.8 })),
    ]
  } catch {
    return staticRoutes
  }
}
