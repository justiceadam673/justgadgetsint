'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useAdminData } from '@/components/admin/use-admin-data'
import { formatNaira } from '@/lib/catalog'
import { StatusBadge, statusLabel } from '@/components/ui/status-badge'
import { paymentStatuses } from '@/types/order'

const filters: [string, string][] = [['PAID', 'To ship'], ['SHIPPED', 'Shipped, waiting for buyer'], ['DELIVERED', 'Received'], ['AWAITING_PAYMENT', 'Awaiting payment'], ['CANCELLED', 'Cancelled'], ['REFUNDED', 'Refunded']]

interface Row { id: string; orderNumber: string; customer: { name: string; email: string; phone: string }; total: number; status: string; paymentStatus: string; paymentReference: string | null; channel: string; itemCount: number; createdAt: string }

export default function AdminOrdersPage() {
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [payment, setPayment] = useState('')
  const [page, setPage] = useState(1)
  const params = new URLSearchParams({ page: String(page) })
  if (q) params.set('q', q)
  if (status) params.set('status', status)
  if (payment) params.set('payment', payment)
  const { data, error, loading } = useAdminData<{ orders: Row[]; pagination: { pages: number; total: number } }>(`/api/admin/orders?${params}`)

  return (
    <main className="admin-shell">
      <header className="admin-header"><h1>Orders</h1></header>
      <section className="admin-panel">
        <div className="admin-filters">
          <input placeholder="Search order #, name, email, phone, reference" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
          <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}><option value="">All orders</option>{filters.map(([s, label]) => <option key={s} value={s}>{label}</option>)}</select>
          <select value={payment} onChange={(e) => { setPayment(e.target.value); setPage(1) }}><option value="">All payment statuses</option>{paymentStatuses.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}</select>
        </div>
        {error && <p className="admin-error" role="alert">{error}</p>}
        {loading && !data ? <p>Loading…</p> : (
          <ul className="jg-list">
            {data?.orders.map((o) => (
              <li key={o.id}>
                <Link href={`/admin/orders/${o.id}`}><strong>{o.orderNumber}</strong></Link>
                <span>{o.customer.name}<br /><small>{o.customer.phone}</small></span>
                <span>{o.itemCount} item(s)</span><span>{formatNaira(o.total)}</span><span>{o.channel}</span>
                <StatusBadge status={o.status} /><StatusBadge status={o.paymentStatus} />
              </li>
            ))}
            {data && !data.orders.length && <li>No orders match.</li>}
          </ul>
        )}
        {data && data.pagination.pages > 1 && (
          <div className="catalog-pagination">
            <button disabled={page <= 1} onClick={() => setPage(page - 1)}>← Previous</button>
            <span>Page {page} of {data.pagination.pages}</span>
            <button disabled={page >= data.pagination.pages} onClick={() => setPage(page + 1)}>Next →</button>
          </div>
        )}
      </section>
    </main>
  )
}
