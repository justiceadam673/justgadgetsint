'use client'

import Link from 'next/link'
import { use, useState } from 'react'
import { adminRequest, useAdminData } from '@/components/admin/use-admin-data'
import { formatNaira } from '@/lib/catalog'
import { StatusBadge, statusLabel } from '@/components/ui/status-badge'
import { storeTransitions } from '@/lib/order-rules'
import type { OrderStatus } from '@/types/order'
import '@/app/orders.css'

interface Detail {
  id: string; orderNumber: string; channel: string; customer: { name: string; email: string; phone: string }
  items: { productId: string; name: string; sku: string; unitPrice: number; quantity: number; lineTotal: number }[]
  subtotal: number; deliveryFee: number; discount: number; total: number; paymentStatus: string; paymentReference: string | null
  status: OrderStatus; stockState: string
  delivery: { recipientName: string; phone: string; address: string; city: string; state: string; instructions: string }
  shippedAt: string | null; receivedAt: string | null; receiptToken: string | null
  internalNotes: { at: string; by: string; note: string }[]
  statusHistory: { status: string; at: string; by: string; note?: string }[]
  payments: { reference: string; amount: number; status: string; channel: string | null; gatewayResponse: string | null; paidAt: string | null }[]
  createdAt: string
}

export default function AdminOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { data, error, reload } = useAdminData<{ order: Detail }>(`/api/admin/orders/${id}`)
  const [note, setNote] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const order = data?.order

  async function act(body: unknown, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return
    setBusy(true); setMsg('')
    try { await adminRequest(`/api/admin/orders/${id}`, 'PATCH', body); setNote(''); await reload() }
    catch (e) { setMsg(e instanceof Error ? e.message : 'Failed') }
    finally { setBusy(false) }
  }

  if (error) return <main className="admin-shell"><p className="admin-error" role="alert">{error}</p></main>
  if (!order) return <main className="admin-shell"><p>Loading…</p></main>
  const next = storeTransitions(order.status)
  const receiptLink = order.receiptToken && order.status === 'SHIPPED' ? `${window.location.origin}/received/${order.receiptToken}` : ''

  return (
    <main className="admin-shell">
      <header className="admin-header"><h1>Order {order.orderNumber}</h1><Link className="ui-link" href="/admin/orders">← All orders</Link></header>
      <section className="admin-panel">
        <p><StatusBadge status={order.status} /> <StatusBadge status={order.paymentStatus} /> · {order.channel} · stock: {order.stockState.toLowerCase()}</p>
        {order.status === 'CANCELLED' && order.paymentStatus === 'PAID' && <p className="jg-err" role="alert">Paid but cancelled: a refund is required.</p>}
        <p>Placed {new Date(order.createdAt).toLocaleString('en-NG')}</p>
        <h2>Customer</h2><p>{order.customer.name} · {order.customer.email} · {order.customer.phone}</p>
        <h2>Delivery</h2><p>{order.delivery.recipientName}, {order.delivery.address}, {order.delivery.city}, {order.delivery.state} · {order.delivery.phone}{order.delivery.instructions ? ` · “${order.delivery.instructions}”` : ''}</p>
        <h2>Items</h2>
        <ul className="jg-list">{order.items.map((i) => <li key={i.productId}><span>{i.name}{i.sku ? ` (${i.sku})` : ''}</span><span>{formatNaira(i.unitPrice)} × {i.quantity}</span><strong>{formatNaira(i.lineTotal)}</strong></li>)}</ul>
        <p>Subtotal {formatNaira(order.subtotal)} · Delivery {formatNaira(order.deliveryFee)} · Discount {formatNaira(order.discount)} · <strong>Total {formatNaira(order.total)}</strong></p>
      </section>

      <section className="admin-panel">
        <h2>Confirmations</h2>
        <p>You: {order.shippedAt ? `shipped ${new Date(order.shippedAt).toLocaleString('en-NG')}` : 'not shipped yet'}<br />Buyer: {order.receivedAt ? `received ${new Date(order.receivedAt).toLocaleString('en-NG')}` : 'not confirmed yet'}</p>
        {receiptLink && (
          <p>This buyer has no account, so they confirm with this link. Send it to them if they did not get it:<br /><a className="order-receipt-link" href={receiptLink} target="_blank" rel="noreferrer">{receiptLink}</a></p>
        )}
        <div className="admin-product-actions">
          {next.map((s) => (
            <button key={s} className={s === 'CANCELLED' || s === 'REFUNDED' ? 'admin-danger-button' : 'admin-action-button'} disabled={busy}
              onClick={() => act({ action: 'status', status: s }, s === 'SHIPPED' ? 'Mark this order as shipped? The buyer will be asked to confirm when they receive it. You cannot undo this.' : s === 'CANCELLED' ? 'Cancel this order? Stock will be restored if goods have not shipped.' : s === 'REFUNDED' ? 'Mark as refunded? Issue the actual refund from your Paystack dashboard first.' : undefined)}>
              Mark as {statusLabel(s)}
            </button>
          ))}
          {!next.length && <span>No further actions (final state).</span>}
          {order.paymentReference && order.paymentStatus !== 'PAID' && <button className="admin-secondary-button" disabled={busy} onClick={() => act({ action: 'reverify' })}>Re-verify payment with Paystack</button>}
        </div>
        <p className="jg-muted">Orders become paid only through verified Paystack payments, and received only when the buyer confirms. Refunds are recorded here after you issue them in Paystack.</p>
        {msg && <p className="admin-error" role="alert">{msg}</p>}
      </section>

      <section className="admin-panel">
        <h2>Payments</h2>
        <ul className="jg-list">{order.payments.map((p) => <li key={p.reference}><span>{p.reference}</span><span>{formatNaira(p.amount)}</span><StatusBadge status={p.status} /><span>{p.channel || ''}</span><small>{p.gatewayResponse || ''}</small></li>)}{!order.payments.length && <li>No payment attempts.</li>}</ul>
      </section>

      <section className="admin-panel">
        <h2>Internal notes</h2>
        <ul className="jg-list">{order.internalNotes.map((n, i) => <li key={i}><span>{n.note}</span><small>{n.by} · {new Date(n.at).toLocaleString('en-NG')}</small></li>)}{!order.internalNotes.length && <li>No notes.</li>}</ul>
        <form onSubmit={(e) => { e.preventDefault(); if (note.trim()) void act({ action: 'note', note }) }} className="jg-form">
          <textarea value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} placeholder="Add an internal note (not visible to the customer)" />
          <button className="primary-button" disabled={busy || !note.trim()}>Add note</button>
        </form>
        <h2>History</h2>
        <ol className="jg-timeline">{order.statusHistory.map((h, i) => <li key={i}><StatusBadge status={h.status} /> {new Date(h.at).toLocaleString('en-NG')} · {h.by}{h.note ? ` · ${h.note}` : ''}</li>)}</ol>
      </section>
    </main>
  )
}
