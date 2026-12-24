'use client'

import Image from 'next/image'
import Link from 'next/link'
import { PhotoEditor } from '@/components/admin/photo-editor'
import { PasswordField } from '@/components/ui/password-field'
import { useRouter } from 'next/navigation'
import { FormEvent, useCallback, useEffect, useState } from 'react'
import type { ProductResponse, ProductStatus } from '@/lib/products'
import { formatNaira } from '@/lib/catalog'
import {
  isProfitPercent,
  maximumProfitPercent,
  minimumProfitPercent,
  needsVendorPrice,
  priceWithProfit,
} from '@/lib/pricing'

const statuses = ['all', 'draft', 'pending', 'published', 'rejected'] as const

interface ProductFormState {
  name: string
  description: string
  price: string
  vendorPrice: string
  profitPercent: string
  category: string
  condition: string
  brand: string
  sku: string
  storage: string
  battery: string
  colour: string
  images: string
  tags: string
  model: string
  stockQuantity: string
  lowStockThreshold: string
  compareAtPrice: string
  discountPrice: string
  trackInventory: boolean
  isFeatured: boolean
  isOnSale: boolean
}

function formFromProduct(product?: ProductResponse): ProductFormState {
  return {
    name: product?.name || '',
    description: product?.description || '',
    price: product?.price === null || product?.price === undefined
      ? ''
      : String(product.price),
    // A draft from before profit was added still has the vendor's price as its price.
    vendorPrice: String(
      product?.vendorPrice ?? (product && needsVendorPrice(product) ? product.price : null) ?? '',
    ),
    profitPercent: product?.profitPercent ? String(product.profitPercent) : '',
    category: product?.category || '',
    condition: product?.condition || '',
    brand: product?.brand || '',
    sku: product?.sku || '',
    storage: product?.storage || '',
    battery: product?.battery || '',
    colour: product?.colour || '',
    images: product?.images.join('\n') || '',
    tags: product?.tags.join(', ') || '',
    model: product?.model || '',
    stockQuantity: product?.stockQuantity === undefined ? '' : String(product.stockQuantity),
    lowStockThreshold: product?.lowStockThreshold === undefined ? '' : String(product.lowStockThreshold),
    compareAtPrice: product?.compareAtPrice ? String(product.compareAtPrice) : '',
    discountPrice: product?.discountPrice ? String(product.discountPrice) : '',
    trackInventory: product?.trackInventory === true,
    isFeatured: product?.isFeatured === true,
    isOnSale: product?.isOnSale === true,
  }
}

function photoList(images: string) {
  return images.split(/\r?\n/).map((image) => image.trim()).filter(Boolean)
}

function statusLabel(status: ProductStatus) {
  return status.charAt(0).toUpperCase() + status.slice(1)
}

function canPublish(product: ProductResponse) {
  return (
    product.name.trim().length > 0 &&
    product.category.trim().length > 0 &&
    typeof product.price === 'number' &&
    Number.isSafeInteger(product.price) &&
    product.price > 0
  )
}

function profitText(product: ProductResponse) {
  if (typeof product.vendorPrice !== 'number' || product.effectivePrice === null) return 'No profit added'
  const profit = product.effectivePrice - product.vendorPrice
  return `Vendor's price ${formatNaira(product.vendorPrice)} · ${profit < 0 ? 'You lose' : 'Your profit'} ${formatNaira(Math.abs(profit))}`
}

function ProfitPreview({ form }: { form: ProductFormState }) {
  const vendorPrice = Number(form.vendorPrice)
  const percent = form.profitPercent.trim() ? Number(form.profitPercent) : null
  if (percent !== null && !isProfitPercent(percent)) {
    return <p>Profit must be a whole number from {minimumProfitPercent} to {maximumProfitPercent} percent.</p>
  }
  if (!form.vendorPrice.trim()) return <p>Enter the vendor’s price to see your profit and what customers pay.</p>
  if (!Number.isSafeInteger(vendorPrice) || vendorPrice <= 0) {
    return <p>Enter the vendor’s price in numbers only, such as 140000.</p>
  }
  const result = priceWithProfit(vendorPrice, percent)
  const salePrice = form.isOnSale ? Number(form.discountPrice) : 0
  const onSale = salePrice > 0 && salePrice < result.price
  return (
    <>
      <dl>
        <div><dt>Vendor’s price</dt><dd>{formatNaira(vendorPrice)}</dd></div>
        <div><dt>Your profit ({result.percent}%)</dt><dd>{formatNaira(result.profit)}</dd></div>
        <div><dt>Customers pay</dt><dd>{formatNaira(result.price)}</dd></div>
      </dl>
      {onSale && (
        <p>
          On sale, customers pay {formatNaira(salePrice)} and you {salePrice < vendorPrice ? 'lose' : 'gain'}{' '}
          {formatNaira(Math.abs(salePrice - vendorPrice))}.
        </p>
      )}
    </>
  )
}

async function responseJson(response: Response) {
  const result: unknown = await response.json()
  if (!response.ok) {
    const message =
      result && typeof result === 'object' && 'error' in result &&
      typeof result.error === 'string'
        ? result.error
        : 'Request failed'
    throw new Error(message)
  }
  return result
}

export default function AdminPage() {
  const router = useRouter()
  const [authenticated, setAuthenticated] = useState(false)
  const [checkingSession, setCheckingSession] = useState(true)
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [products, setProducts] = useState<ProductResponse[]>([])
  const [status, setStatus] = useState<(typeof statuses)[number]>('all')
  const [source, setSource] = useState('all')
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<ProductResponse | null>(null)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState<ProductFormState>(formFromProduct())
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const loadProducts = useCallback(async () => {
    const params = new URLSearchParams({ status, source, limit: '100' })
    if (query.trim()) params.set('q', query.trim())
    const result = await responseJson(
      await fetch(`/api/admin/products?${params}`, { cache: 'no-store' }),
    )
    if (
      result &&
      typeof result === 'object' &&
      'products' in result &&
      Array.isArray(result.products)
    ) {
      setProducts(result.products as ProductResponse[])
    }
  }, [query, source, status])

  useEffect(() => {
    fetch('/api/admin/session', { cache: 'no-store' })
      .then((response) => setAuthenticated(response.ok))
      .catch(() => setLoginError('Unable to verify admin session'))
      .finally(() => setCheckingSession(false))
  }, [])

  useEffect(() => {
    if (!authenticated) return
    void Promise.resolve()
      .then(loadProducts)
      .catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : 'Unable to load products')
      })
  }, [authenticated, loadProducts])

  async function logIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setLoginError('')
    try {
      await responseJson(
        await fetch('/api/admin/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password }),
        }),
      )
      setPassword('')
      setAuthenticated(true)
      router.refresh()
    } catch (cause) {
      setLoginError(cause instanceof Error ? cause.message : 'Unable to sign in')
    } finally {
      setBusy(false)
    }
  }

  function startCreate() {
    setCreating(true)
    setEditing(null)
    setForm(formFromProduct())
    setError('')
  }

  function startEdit(product: ProductResponse) {
    setCreating(false)
    setEditing(product)
    setForm(formFromProduct(product))
    setError('')
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    const body = {
      ...form,
      price: form.price.trim() ? Number(form.price) : null,
      vendorPrice: form.vendorPrice.trim() ? Number(form.vendorPrice) : null,
      profitPercent: form.profitPercent.trim() ? Number(form.profitPercent) : null,
      stockQuantity: form.stockQuantity.trim() ? Number(form.stockQuantity) : undefined,
      lowStockThreshold: form.lowStockThreshold.trim() ? Number(form.lowStockThreshold) : undefined,
      compareAtPrice: form.compareAtPrice.trim() ? Number(form.compareAtPrice) : null,
      discountPrice: form.discountPrice.trim() ? Number(form.discountPrice) : null,
      images: photoList(form.images),
      tags: form.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
      image: photoList(form.images)[0] || '',
      ...(creating ? { status: 'draft', source: 'manual' } : {}),
    }
    try {
      await responseJson(
        await fetch(
          creating ? '/api/products' : `/api/products/${editing?.id}`,
          {
            method: creating ? 'POST' : 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          },
        ),
      )
      setNotice(creating ? 'Product draft created.' : 'Product changes saved.')
      setCreating(false)
      setEditing(null)
      await loadProducts()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save product')
    } finally {
      setBusy(false)
    }
  }

  async function setProductAction(product: ProductResponse, action: string) {
    if (action === 'reject' && !window.confirm(`Reject "${product.name}"?`)) return
    if (['approve', 'publish'].includes(action) && !canPublish(product)) {
      setError('Add a product name, category, and positive price before publishing.')
      startEdit(product)
      return
    }
    if (['approve', 'publish'].includes(action) && needsVendorPrice(product)) {
      startEdit(product)
      setError('Check the vendor’s price and your profit, save, then publish.')
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await responseJson(
        await fetch(`/api/products/${product.id}/${action}`, { method: 'POST' }),
      )
      setNotice(`Product ${action === 'reject' ? 'rejected' : action === 'unpublish' ? 'unpublished' : 'published'}.`)
      await loadProducts()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to update product')
    } finally {
      setBusy(false)
    }
  }

  async function deleteProduct(product: ProductResponse) {
    if (!window.confirm(`Permanently delete "${product.name}"?`)) return
    setBusy(true)
    setError('')
    try {
      await responseJson(
        await fetch(`/api/products/${product.id}`, { method: 'DELETE' }),
      )
      setNotice('Product deleted.')
      await loadProducts()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to delete product')
    } finally {
      setBusy(false)
    }
  }

  if (checkingSession) {
    return <main className="admin-shell"><p role="status">Checking admin session…</p></main>
  }

  if (!authenticated) {
    return (
      <main className="admin-shell admin-login">
        <Link className="brand" href="/">JUSTGadget</Link>
        <form className="admin-panel login-panel" onSubmit={logIn}>
          <p className="section-kicker">Secure dashboard</p>
          <h1>Admin sign in</h1>
          <PasswordField
            label="Admin password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          {loginError && <p className="admin-error" role="alert">{loginError}</p>}
          <button className="primary-button" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </main>
    )
  }

  return (
    <main className="admin-shell">
      <header className="admin-header">
        <div>
          <h1>Products</h1>
          <p>Review WhatsApp submissions and manage published products.</p>
        </div>
        <button className="ui-btn ui-btn-primary" onClick={startCreate}>Add product</button>
      </header>

      <section className="admin-panel">
        <div className="admin-filters">
          <label>
            <span>Search</span>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Name, category, SKU, or sender"
            />
          </label>
          <label>
            <span>Status</span>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value as (typeof statuses)[number])}
            >
              {statuses.map((item) => (
                <option key={item} value={item}>
                  {item === 'all' ? 'All statuses' : statusLabel(item as ProductStatus)}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Source</span>
            <select value={source} onChange={(event) => setSource(event.target.value)}>
              <option value="all">All products</option>
              <option value="whatsapp">WhatsApp imports</option>
              <option value="manual">Manual</option>
            </select>
          </label>
        </div>

        {notice && <p className="admin-notice" role="status">{notice}</p>}
        {error && <p className="admin-error" role="alert">{error}</p>}

        {(creating || editing) && (
          <form className="admin-editor" onSubmit={saveProduct}>
            <div className="admin-editor-heading">
              <h2>{creating ? 'New product draft' : `Edit ${editing?.name}`}</h2>
              <button
                type="button"
                className="admin-secondary-button"
                onClick={() => { setCreating(false); setEditing(null) }}
              >
                Close
              </button>
            </div>
            <div className="admin-form-grid">
              {([
                ['name', 'Product name'],
                ['category', 'Category'],
                ['vendorPrice', 'Vendor’s price (NGN)'],
                ['profitPercent', `Your profit % (${minimumProfitPercent} to ${maximumProfitPercent}, blank = automatic)`],
                ...(editing && !needsVendorPrice(editing) && typeof editing.vendorPrice !== 'number' && !form.vendorPrice.trim()
                  ? [['price', 'Selling price now (no profit added)'] as const]
                  : []),
                ['brand', 'Brand'],
                ['sku', 'SKU'],
                ['condition', 'Condition'],
                ['storage', 'Storage'],
                ['battery', 'Battery'],
                ['colour', 'Colour'],
                ['model', 'Model'],
                ['compareAtPrice', 'Previous price (NGN)'],
                ['discountPrice', 'Sale price (NGN)'],
                ['stockQuantity', 'Stock quantity'],
                ['lowStockThreshold', 'Low-stock alert at'],
              ] as const).map(([field, label]) => (
                <label key={field}>
                  <span>{label}</span>
                  <input
                    value={form[field]}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, [field]: event.target.value }))
                    }
                    required={field === 'name'}
                    inputMode={['price', 'vendorPrice', 'profitPercent', 'compareAtPrice', 'discountPrice', 'stockQuantity', 'lowStockThreshold'].includes(field) ? 'numeric' : undefined}
                  />
                </label>
              ))}
              <div className="admin-form-wide admin-profit" role="status"><ProfitPreview form={form} /></div>
              <label className="admin-form-wide">
                <span>Description</span>
                <textarea
                  rows={4}
                  value={form.description}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, description: event.target.value }))
                  }
                />
              </label>
              <div className="admin-form-wide" style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
                {([['trackInventory', 'Track inventory'], ['isOnSale', 'On sale (uses sale price)'], ['isFeatured', 'Featured on homepage']] as const).map(([field, label]) => (
                  <label key={field} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <input type="checkbox" checked={form[field]} onChange={(event) => setForm((current) => ({ ...current, [field]: event.target.checked }))} />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
              <PhotoEditor
                photos={photoList(form.images)}
                onChange={(update) => setForm((current) => ({ ...current, images: update(photoList(current.images)).join('\n') }))}
                onBusy={setUploading}
                onError={setError}
              />
              <label className="admin-form-wide">
                <span>Tags (comma separated)</span>
                <input
                  value={form.tags}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, tags: event.target.value }))
                  }
                />
              </label>
            </div>
            <button className="primary-button" disabled={busy || uploading}>
              {uploading ? 'Uploading photos…' : busy ? 'Saving…' : 'Save product'}
            </button>
          </form>
        )}

        <div className="admin-product-list">
          {products.map((product) => (
            <article className="admin-product" key={product.id}>
              <div className="admin-product-image">
                {product.image && (
                  <Image
                    src={product.image}
                    alt=""
                    fill
                    sizes="100px"
                    unoptimized
                  />
                )}
              </div>
              <div className="admin-product-main">
                <div className="admin-product-title">
                  <h2>{product.name || 'Unnamed product'}</h2>
                  <span className={`status-badge status-${product.status}`}>
                    {statusLabel(product.status)}
                  </span>
                  <span className="source-badge">
                    {product.source === 'whatsapp' ? 'WhatsApp' : 'Manual'}
                  </span>
                </div>
                <p>{product.category || 'No category'} · {product.price === null ? 'No price' : formatNaira(product.price)}{product.isOnSale && product.discountPrice ? ` → sale ${formatNaira(product.discountPrice)}` : ''}{product.isFeatured ? ' · ★ Featured' : ''}{product.trackInventory ? ` · Stock: ${product.stockQuantity ?? 0}` : ''}{` · ${product.images.length} ${product.images.length === 1 ? 'photo' : 'photos'}`}</p>
                {product.price !== null && <p className="admin-sender">{profitText(product)}</p>}
                {product.description && <p className="admin-description">{product.description}</p>}
                {product.whatsappSender && (
                  <p className="admin-sender">Sender: {product.whatsappSender}</p>
                )}
              </div>
              <div className="admin-product-actions">
                <button className="admin-secondary-button" onClick={() => startEdit(product)}>Edit</button>
                {(product.status === 'pending' || product.status === 'draft') && (
                  <button
                    className="admin-action-button"
                    disabled={busy || !canPublish(product)}
                    title={canPublish(product) ? 'Publish product' : 'Add a name, category, and positive price first'}
                    onClick={() => setProductAction(product, 'approve')}
                  >
                    Publish
                  </button>
                )}
                {product.status === 'published' && (
                  <button className="admin-secondary-button" disabled={busy} onClick={() => setProductAction(product, 'unpublish')}>
                    Unpublish
                  </button>
                )}
                {product.status !== 'rejected' && (
                  <button
                    className="admin-secondary-button"
                    disabled={busy}
                    onClick={() => setProductAction(product, 'reject')}
                  >
                    Reject
                  </button>
                )}
                <button
                  className="admin-danger-button"
                  disabled={busy}
                  onClick={() => deleteProduct(product)}
                >
                  Delete
                </button>
              </div>
            </article>
          ))}
          {products.length === 0 && (
            <p className="catalog-message">No products match these filters.</p>
          )}
        </div>
      </section>
    </main>
  )
}
