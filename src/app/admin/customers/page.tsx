'use client'

import { useState } from 'react'
import { adminRequest, useAdminData } from '@/components/admin/use-admin-data'
import { formatNaira } from '@/lib/catalog'
import { StatusBadge } from '@/components/ui/status-badge'

interface Customer { id: string; name: string; email: string; phone: string; role: string; status: string; orders: number; totalSpent: number; createdAt: string; lastLoginAt: string | null }
interface Detail { customer: Customer; orders: { id: string; orderNumber: string; total: number; status: string; paymentStatus: string; createdAt: string }[] }

export default function AdminCustomersPage() {
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<Detail | null>(null)
  const [msg, setMsg] = useState('')
  const { data, error, reload } = useAdminData<{ customers: Customer[]; pagination: { pages: number } }>(`/api/admin/customers?page=${page}&q=${encodeURIComponent(q)}`)

  async function view(id: string) {
    const r = await fetch(`/api/admin/customers/${id}`)
    if (r.ok) setOpen(await r.json())
  }
  async function patch(id: string, body: unknown, confirmText: string) {
    if (!window.confirm(confirmText)) return
    setMsg('')
    try { await adminRequest(`/api/admin/customers/${id}`, 'PATCH', body); await reload(); setOpen(null) }
    catch (e) { setMsg(e instanceof Error ? e.message : 'Failed') }
  }

  return (
    <main className="admin-shell">
      <header className="admin-header"><h1>Customers</h1></header>
      <section className="admin-panel">
        <div className="admin-filters"><input placeholder="Search name, email, phone" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} /></div>
        {(error || msg) && <p className="admin-error" role="alert">{error || msg}</p>}
        <ul className="jg-list">
          {data?.customers.map((c) => (
            <li key={c.id}>
              <button className="admin-row-link" onClick={() => view(c.id)}><strong>{c.name}</strong></button>
              <span>{c.email}<br /><small>{c.phone || 'no phone'}</small></span>
              <span>{c.orders} orders · {formatNaira(c.totalSpent)}</span>
              <span className="jg-badge jg-info">{c.role.toLowerCase()}</span>
              <span className={`jg-badge ${c.status === 'active' ? 'jg-ok' : 'jg-bad'}`}>{c.status}</span>
              <button className="admin-secondary-button" onClick={() => patch(c.id, { status: c.status === 'active' ? 'suspended' : 'active' }, c.status === 'active' ? `Suspend ${c.name}? They will be signed out.` : `Reactivate ${c.name}?`)}>{c.status === 'active' ? 'Suspend' : 'Reactivate'}</button>
              <button className="admin-secondary-button" onClick={() => patch(c.id, { role: c.role === 'ADMIN' ? 'CUSTOMER' : 'ADMIN' }, c.role === 'ADMIN' ? `Remove admin rights from ${c.name}?` : `Give ${c.name} full administrator access?`)}>{c.role === 'ADMIN' ? 'Remove admin' : 'Make admin'}</button>
            </li>
          ))}
          {data && !data.customers.length && <li>No customers found.</li>}
        </ul>
        {data && data.pagination.pages > 1 && <div className="catalog-pagination"><button disabled={page <= 1} onClick={() => setPage(page - 1)}>← Previous</button><span>Page {page} of {data.pagination.pages}</span><button disabled={page >= data.pagination.pages} onClick={() => setPage(page + 1)}>Next →</button></div>}
      </section>
      {open && (
        <section className="admin-panel">
          <h2>{open.customer.name}: purchase history</h2>
          <p>{open.customer.email} · {open.customer.phone || 'no phone'} · joined {new Date(open.customer.createdAt).toLocaleDateString('en-NG')}</p>
          <ul className="jg-list">{open.orders.map((o) => <li key={o.id}><a href={`/admin/orders/${o.id}`}>{o.orderNumber}</a><span>{formatNaira(o.total)}</span><StatusBadge status={o.status} /><StatusBadge status={o.paymentStatus} /></li>)}{!open.orders.length && <li>No orders.</li>}</ul>
          <button className="text-button" onClick={() => setOpen(null)}>Close</button>
        </section>
      )}
    </main>
  )
}
