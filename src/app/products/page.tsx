'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { ProductResponse } from '@/lib/products'
import { formatNaira } from '@/lib/catalog'

interface ProductListing {
  products: ProductResponse[]
  categories: string[]
  pagination: {
    page: number
    pages: number
    total: number
  }
}

export default function ProductsPage() {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(1)
  const [listing, setListing] = useState<ProductListing | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({
      q: query,
      sort,
      page: String(page),
      limit: '24',
    })
    if (category) params.set('category', category)

    void Promise.resolve()
      .then(() => {
        setLoading(true)
        setError('')
        return fetch(`/api/products?${params.toString()}`, {
          signal: controller.signal,
          cache: 'no-store',
        })
      })
      .then(async (response) => {
        const result: unknown = await response.json()
        if (!response.ok) {
          const message =
            result && typeof result === 'object' && 'error' in result &&
            typeof result.error === 'string'
              ? result.error
              : 'Unable to load products'
          throw new Error(message)
        }
        return result as ProductListing
      })
      .then(setListing)
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        setError(
          cause instanceof Error ? cause.message : 'Unable to load products',
        )
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [category, page, query, retry, sort])

  function updateFilter(update: () => void) {
    setPage(1)
    update()
  }

  return (
    <main className="store-page">
      <header className="store-header">
        <Link className="brand" href="/" aria-label="JUSTGadget home">
          <span className="brand-mark">JG</span>
          <span>JUSTGadget</span>
        </Link>
        <nav aria-label="Store navigation">
          <Link href="/">Home</Link>
          <Link href="/products" aria-current="page">Products</Link>
          <Link href="/assistant">Ask our assistant</Link>
        </nav>
      </header>

      <section className="deals product-catalog">
        <div className="section-heading">
          <div>
            <p className="section-kicker">JUSTGadget collection</p>
            <h1>Shop products</h1>
            <p className="catalog-intro">
              Discover available products, with clear details and honest prices.
            </p>
          </div>
        </div>

        <div className="catalog-filters" aria-label="Product filters">
          <label>
            <span>Search products</span>
            <input
              type="search"
              value={query}
              onChange={(event) =>
                updateFilter(() => setQuery(event.target.value))
              }
              placeholder="Search name, brand, or details"
            />
          </label>
          <label>
            <span>Category</span>
            <select
              value={category}
              onChange={(event) =>
                updateFilter(() => setCategory(event.target.value))
              }
            >
              <option value="">All categories</option>
              {(listing?.categories || []).map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Sort by</span>
            <select
              value={sort}
              onChange={(event) =>
                updateFilter(() => setSort(event.target.value))
              }
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="price-asc">Price: low to high</option>
              <option value="price-desc">Price: high to low</option>
            </select>
          </label>
        </div>

        {loading && (
          <p className="catalog-message" role="status">Loading products…</p>
        )}
        {error && (
          <div className="catalog-message catalog-error" role="alert">
            <p>{error}</p>
            <button type="button" onClick={() => setRetry((current) => current + 1)}>
              Try again
            </button>
          </div>
        )}
        {!loading && !error && listing?.products.length === 0 && (
          <div className="catalog-message">
            <h2>No products found</h2>
            <p>
              {query || category
                ? 'Try another search or category.'
                : 'New products will appear here as soon as they are published.'}
            </p>
          </div>
        )}

        {!error && (listing?.products.length || 0) > 0 && (
          <>
            <div className="product-grid catalog-grid">
              {listing?.products.map((product) => (
                <article className="product-card" key={product.id}>
                  <Link
                    className="product-image"
                    href={`/products/${encodeURIComponent(product.slug)}`}
                    aria-label={`View ${product.name}`}
                  >
                    {product.category && (
                      <span className="deal-tag">{product.category}</span>
                    )}
                    {product.image ? (
                      <Image
                        src={product.image}
                        alt={product.name}
                        fill
                        sizes="(max-width: 700px) 92vw, (max-width: 1100px) 46vw, 30vw"
                        unoptimized
                      />
                    ) : (
                      <span className="image-placeholder">JUSTGadget</span>
                    )}
                  </Link>
                  <div className="product-info">
                    <div>
                      <p className="product-category">{product.category}</p>
                      <h2>{product.name}</h2>
                    </div>
                    <p className="product-price">
                      {product.price === null
                        ? 'Contact us'
                        : formatNaira(product.price)}
                    </p>
                  </div>
                  {product.description && (
                    <p className="catalog-description">{product.description}</p>
                  )}
                  <Link
                    className="card-button"
                    href={`/products/${encodeURIComponent(product.slug)}`}
                  >
                    View details <span aria-hidden="true">→</span>
                  </Link>
                </article>
              ))}
            </div>
            {listing && listing.pagination.pages > 1 && (
              <div className="catalog-pagination" aria-label="Product pages">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((current) => current - 1)}
                >
                  Previous
                </button>
                <span>
                  Page {listing.pagination.page} of {listing.pagination.pages}
                </span>
                <button
                  type="button"
                  disabled={page >= listing.pagination.pages || loading}
                  onClick={() => setPage((current) => current + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </main>
  )
}
