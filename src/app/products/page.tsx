import type { Metadata } from 'next'
import Link from 'next/link'
import { SiteHeader } from '@/components/layout/site-header'
import { SiteFooter } from '@/components/layout/site-footer'
import { ProductCard } from '@/components/products/product-card'
import { getCategories, queryProducts, type ProductSort } from '@/lib/catalog-queries'
import { safely } from '@/lib/store-info'

export const dynamic = 'force-dynamic'

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

const sorts: { value: ProductSort; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'popular', label: 'Best selling' },
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
]

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || ''
const num = (v: string) => (v && /^\d{1,9}$/.test(v) ? Number(v) : undefined)

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const sp = await searchParams
  const category = one(sp.category)
  const q = one(sp.q)
  const title = category ? `Buy ${category} in Nigeria | JUSTGadget` : q ? `Search: ${q} | JUSTGadget` : 'Buy Phones, Laptops & Gadgets in Nigeria | JUSTGadget'
  return {
    title,
    description: category
      ? `Shop ${category} at JUSTGadget, Nigeria: tested devices, clear prices in Naira and secure Paystack payments.`
      : 'Browse tested phones, laptops and gadgets with clear prices in Naira.',
    alternates: { canonical: category ? `/products?category=${encodeURIComponent(category)}` : '/products' },
    robots: q ? { index: false } : undefined,
  }
}

export default async function ProductsPage({ searchParams }: Props) {
  const sp = await searchParams
  const q = one(sp.q).slice(0, 100)
  const category = one(sp.category).slice(0, 100)
  const sortParam = one(sp.sort)
  const sort = (sorts.some((s) => s.value === sortParam) ? sortParam : 'newest') as ProductSort
  const page = Math.max(1, Number(one(sp.page)) || 1)
  const inStock = one(sp.stock) === '1'
  const onSale = one(sp.sale) === '1'
  const minPrice = num(one(sp.min))
  const maxPrice = num(one(sp.max))

  const [result, categories] = await Promise.all([
    queryProducts({ q: q || undefined, category: category || undefined, sort, page, inStock, onSale, minPrice, maxPrice, limit: 12 }).catch((error) => {
      console.error('Catalogue query failed:', error)
      return null
    }),
    safely(getCategories, []),
  ])

  const params = new URLSearchParams()
  if (q) params.set('q', q)
  if (category) params.set('category', category)
  if (sort !== 'newest') params.set('sort', sort)
  if (inStock) params.set('stock', '1')
  if (onSale) params.set('sale', '1')
  if (minPrice !== undefined) params.set('min', String(minPrice))
  if (maxPrice !== undefined) params.set('max', String(maxPrice))
  const pageHref = (p: number) => `/products?${new URLSearchParams({ ...Object.fromEntries(params), page: String(p) })}`

  return (
    <main className="store-page">
      <SiteHeader />
      <section className="product-catalog">
        <header className="page-title">
          <p className="section-kicker">The catalogue</p>
          <h1><span>{category || 'All products'}</span></h1>
        </header>

        <form className="admin-filters jg-filters" method="get" action="/products">
          <input type="search" name="q" defaultValue={q} placeholder="Search gadgets" aria-label="Search" />
          <select name="category" defaultValue={category} aria-label="Category">
            <option value="">All categories</option>
            {categories.map((c) => <option key={c.slug} value={c.name}>{c.name} ({c.count})</option>)}
          </select>
          <select name="sort" defaultValue={sort} aria-label="Sort">
            {sorts.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
          <input type="number" name="min" min="0" placeholder="Min ₦" defaultValue={minPrice} aria-label="Minimum price" />
          <input type="number" name="max" min="0" placeholder="Max ₦" defaultValue={maxPrice} aria-label="Maximum price" />
          <label><input type="checkbox" name="stock" value="1" defaultChecked={inStock} /> In stock</label>
          <label><input type="checkbox" name="sale" value="1" defaultChecked={onSale} /> On sale</label>
          <button type="submit" className="primary-button">Apply</button>
          {(q || category || inStock || onSale || minPrice !== undefined || maxPrice !== undefined) && <Link href="/products">Clear</Link>}
        </form>

        {result === null ? (
          <div className="catalog-message catalog-error" role="alert">Products are temporarily unavailable. Please try again shortly.</div>
        ) : result.products.length ? (
          <>
            <p className="catalog-message">{result.pagination.total} product{result.pagination.total === 1 ? '' : 's'}</p>
            <div className="product-grid">{result.products.map((p) => <ProductCard key={p.id} product={p} />)}</div>
            {result.pagination.pages > 1 && (
              <nav className="catalog-pagination" aria-label="Pagination">
                {page > 1 ? <Link href={pageHref(page - 1)}>← Previous</Link> : <span />}
                <span>Page {page} of {result.pagination.pages}</span>
                {page < result.pagination.pages ? <Link href={pageHref(page + 1)}>Next →</Link> : <span />}
              </nav>
            )}
          </>
        ) : (
          <div className="no-results">
            <p>{q || category ? 'No gadgets match your search.' : 'No products are currently published.'}</p>
            <Link href="/products">Reset filters</Link>
          </div>
        )}
      </section>
      <SiteFooter />
    </main>
  )
}
