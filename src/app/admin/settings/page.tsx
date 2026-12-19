'use client'

import { useState } from 'react'
import { adminRequest, useAdminData } from '@/components/admin/use-admin-data'
import type { StoreSettings } from '@/lib/settings'

function SettingsForm({ initial }: { initial: StoreSettings }) {
  const [s, setS] = useState<StoreSettings>(initial)
  const [stateFees, setStateFees] = useState(Object.entries(initial.stateDeliveryFees).map(([k, v]) => `${k}: ${v}`).join('\n'))
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const fees: Record<string, number> = {}
    for (const line of stateFees.split('\n').map((l) => l.trim()).filter(Boolean)) {
      const [name, amount] = line.split(':').map((x) => x.trim())
      if (!name || !/^\d+$/.test(amount || '')) return setMsg({ ok: false, text: `Invalid line: "${line}". Use "State: 3000".` })
      fees[name] = Number(amount)
    }
    try {
      await adminRequest('/api/admin/settings', 'PUT', { ...s, stateDeliveryFees: fees })
      setMsg({ ok: true, text: 'Settings saved.' })
    } catch (err) { setMsg({ ok: false, text: err instanceof Error ? err.message : 'Failed' }) }
  }

  return (
          <form className="jg-form" onSubmit={save}>
            <label>Store name<input value={s.storeName} onChange={(e) => setS({ ...s, storeName: e.target.value })} /></label>
            <label>Support WhatsApp number (international, digits only)<input value={s.supportWhatsApp} onChange={(e) => setS({ ...s, supportWhatsApp: e.target.value })} placeholder="2348012345678" /></label>
            <label>Support email<input type="email" value={s.supportEmail} onChange={(e) => setS({ ...s, supportEmail: e.target.value })} /></label>
            <h3>Delivery fees</h3>
            <p className="jg-muted">No fee is applied until you set one. Customers always see the fee before paying.</p>
            <label>Default delivery fee (NGN)<input type="number" min={0} value={s.defaultDeliveryFee} onChange={(e) => setS({ ...s, defaultDeliveryFee: Number(e.target.value) })} /></label>
            <label>Per-state fees (one per line, e.g. “Lagos: 3000”)<textarea rows={5} value={stateFees} onChange={(e) => setStateFees(e.target.value)} /></label>
            <label>Free delivery from subtotal (NGN, blank = never)<input type="number" min={0} value={s.freeDeliveryThreshold ?? ''} onChange={(e) => setS({ ...s, freeDeliveryThreshold: e.target.value === '' ? null : Number(e.target.value) })} /></label>
            <label>Hold stock for unpaid orders (minutes)<input type="number" min={5} max={240} value={s.reservationMinutes} onChange={(e) => setS({ ...s, reservationMinutes: Number(e.target.value) })} /></label>
            <button className="primary-button">Save settings</button>
            {msg && <p role="status" className={msg.ok ? 'jg-ok' : 'jg-err'}>{msg.text}</p>}
          </form>
  )
}

export default function AdminSettingsPage() {
  const { data, error } = useAdminData<{ settings: StoreSettings }>('/api/admin/settings')
  return (
    <main className="admin-shell">
      <header className="admin-header"><h1>Settings</h1></header>
      <section className="admin-panel">
        {error && <p className="admin-error" role="alert">{error}</p>}
        {data && <SettingsForm initial={data.settings} />}
      </section>
    </main>
  )
}
