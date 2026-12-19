'use client'

import { useState } from 'react'
import { adminRequest, useAdminData } from '@/components/admin/use-admin-data'

interface Row { id: string; name: string; sku: string; status: string; trackInventory: boolean; stockQuantity: number; lowStockThreshold: number; soldCount: number }

function InventoryRow({ p, onDone }: { p: Row; onDone: () => void }) {
  const [stock, setStock] = useState(String(p.stockQuantity))
  const [msg, setMsg] = useState('')
  async function save(body: Record<string, unknown>) {
    setMsg('')
    try { await adminRequest('/api/admin/inventory', 'POST', { productId: p.id, ...body }); onDone() }
    catch (e) { setMsg(e instanceof Error ? e.message : 'Failed') }
  }
  const low = p.trackInventory && p.stockQuantity <= p.lowStockThreshold
  return (
    <li>
      <span><strong>{p.name}</strong><br /><small>{p.sku || 'no SKU'} · {p.status} · sold {p.soldCount}</small></span>
      <label className="jg-check"><input type="checkbox" checked={p.trackInventory} onChange={(e) => save({ trackInventory: e.target.checked })} /> Track</label>
      {p.trackInventory ? (
        <>
          <input type="number" min={0} value={stock} onChange={(e) => setStock(e.target.value)} aria-label={`Stock for ${p.name}`} style={{ width: 90 }} />
          <button className="admin-action-button" onClick={() => save({ set: Number(stock), reason: 'Manual stock count' })}>Set</button>
          {low && <span className="jg-err">Low stock</span>}
        </>
      ) : <span className="jg-muted">Not tracked (always available)</span>}
      {msg && <span className="jg-err" role="alert">{msg}</span>}
    </li>
  )
}

export default function AdminInventoryPage() {
  const [low, setLow] = useState(false)
  const { data, error, reload } = useAdminData<{ products: Row[] }>(`/api/admin/inventory${low ? '?low=1' : ''}`)
  return (
    <main className="admin-shell">
      <header className="admin-header"><h1>Inventory</h1></header>
      <section className="admin-panel">
        <label className="jg-check"><input type="checkbox" checked={low} onChange={(e) => setLow(e.target.checked)} /> Low stock only</label>
        <p className="jg-muted">Stock is reserved when an order is placed, finalised on verified payment, and returned if the order is cancelled or expires.</p>
        {error && <p className="admin-error" role="alert">{error}</p>}
        <ul className="jg-list">{data?.products.map((p) => <InventoryRow key={p.id + p.stockQuantity + String(p.trackInventory)} p={p} onDone={reload} />)}{data && !data.products.length && <li>Nothing to show.</li>}</ul>
      </section>
    </main>
  )
}
