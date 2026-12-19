'use client'

import { useState } from 'react'
import { useAdminData } from '@/components/admin/use-admin-data'
import { formatNaira } from '@/lib/catalog'
import { StatusBadge } from '@/components/ui/status-badge'
import { paymentStatuses } from '@/types/order'

interface Row { id: string; reference: string; orderId: string; orderNumber: string; customer: string; amount: number; status: string; channel: string | null; gatewayResponse: string | null; paidAt: string | null; createdAt: string }

export default function AdminPaymentsPage() {
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const { data, error } = useAdminData<{ payments: Row[]; pagination: { pages: number } }>(`/api/admin/payments?page=${page}${status ? `&status=${status}` : ''}`)
  return (
    <main className="admin-shell">
      <header className="admin-header"><h1>Payments</h1></header>
      <section className="admin-panel">
        <div className="admin-filters"><select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}><option value="">All statuses</option>{paymentStatuses.map((s) => <option key={s}>{s}</option>)}</select></div>
        {error && <p className="admin-error" role="alert">{error}</p>}
        <ul className="jg-list">
          {data?.payments.map((p) => (
            <li key={p.id}><span>{p.reference}</span><a href={`/admin/orders/${p.orderId}`}>{p.orderNumber}</a><span>{p.customer}</span><strong>{formatNaira(p.amount)}</strong><StatusBadge status={p.status} /><span>{p.channel || ''}</span><small>{p.gatewayResponse || ''}</small><small>{new Date(p.createdAt).toLocaleString('en-NG')}</small></li>
          ))}
          {data && !data.payments.length && <li>No payments.</li>}
        </ul>
        {data && data.pagination.pages > 1 && <div className="catalog-pagination"><button disabled={page <= 1} onClick={() => setPage(page - 1)}>← Previous</button><span>Page {page} of {data.pagination.pages}</span><button disabled={page >= data.pagination.pages} onClick={() => setPage(page + 1)}>Next →</button></div>}
      </section>
    </main>
  )
}
