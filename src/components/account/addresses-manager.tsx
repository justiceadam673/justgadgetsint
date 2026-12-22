'use client'

import { useCallback, useEffect, useState } from 'react'
import { EmptyState } from '@/components/ui/empty-state'
import { Icon } from '@/components/ui/icon'
import { PageHeading } from '@/components/ui/page-heading'

interface Address { id: string; label: string; recipientName: string; phone: string; line1: string; city: string; state: string; instructions: string; isDefault: boolean }
const blank = { label: 'Home', recipientName: '', phone: '', line1: '', city: '', state: '', instructions: '', isDefault: false }

export function AddressesManager() {
  const [items, setItems] = useState<Address[] | null>(null)
  const [f, setF] = useState(blank)
  /** null = form closed, '' = new address, otherwise the id being edited. */
  const [editing, setEditing] = useState<string | null>(null)
  const [error, setError] = useState('')

  const [tick, setTick] = useState(0)
  const load = useCallback(async () => setTick((t) => t + 1), [])
  useEffect(() => {
    let active = true
    fetch('/api/customers/addresses')
      .then((r) => { if (!r.ok) throw new Error(); return r.json() })
      .then((d) => active && setItems(d.addresses))
      .catch(() => { if (active) { setItems((old) => old ?? []); setError('We could not load your addresses. Please refresh the page.') } })
    return () => {
      active = false
    }
  }, [tick])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    const r = await fetch(editing ? `/api/customers/addresses/${editing}` : '/api/customers/addresses', { method: editing ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) })
    const d = await r.json()
    if (!r.ok) return setError(d.error || 'Could not save')
    close(); await load()
  }
  async function remove(a: Address) {
    if (!window.confirm(`Delete the address "${a.label}"?`)) return
    setError('')
    const r = await fetch(`/api/customers/addresses/${a.id}`, { method: 'DELETE' }).catch(() => null)
    if (!r?.ok) return setError('Could not delete that address. Please try again.')
    if (editing === a.id) close()
    await load()
  }
  function close() { setEditing(null); setF(blank); setError('') }
  function edit(a: Address) {
    setError('')
    setEditing(a.id)
    setF({ label: a.label, recipientName: a.recipientName, phone: a.phone, line1: a.line1, city: a.city, state: a.state, instructions: a.instructions, isDefault: a.isDefault })
  }
  const set = (k: keyof typeof blank) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value })

  return (
    <>
      <PageHeading title="Addresses" text="Saved places make checkout quicker.">
        {editing === null && <button type="button" className="ui-btn ui-btn-primary" onClick={() => { setError(''); setEditing('') }}><Icon name="plus" />Add address</button>}
      </PageHeading>
      {editing !== null && (
        <form key={editing} className="ui-card jg-form" onSubmit={save}>
          <h2>{editing ? 'Edit address' : 'New address'}</h2>
          <div className="ui-fields">
            <label>Label<input autoFocus value={f.label} onChange={set('label')} placeholder="Home, Office…" /></label>
            <label>Recipient name<input required value={f.recipientName} onChange={set('recipientName')} autoComplete="name" /></label>
            <label className="ui-wide">Address<input required minLength={5} value={f.line1} onChange={set('line1')} autoComplete="street-address" /></label>
            <label>City<input required value={f.city} onChange={set('city')} autoComplete="address-level2" /></label>
            <label>State<input required value={f.state} onChange={set('state')} autoComplete="address-level1" /></label>
            <label>Phone<input required type="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" /></label>
            <label className="ui-wide">Delivery instructions (optional)<textarea maxLength={500} value={f.instructions} onChange={set('instructions')} /></label>
          </div>
          <label className="jg-check"><input type="checkbox" checked={f.isDefault} onChange={(e) => setF({ ...f, isDefault: e.target.checked })} /> Use as my default address</label>
          <div className="ui-form-foot">
            <button className="ui-btn ui-btn-primary" type="submit">{editing ? 'Update address' : 'Save address'}</button>
            <button type="button" className="ui-btn" onClick={close}>Cancel</button>
          </div>
        </form>
      )}
      {error && <p role="alert" className="jg-err">{error}</p>}
      {items === null && <div className="address-grid" role="status" aria-label="Loading your addresses"><div className="ui-skeleton" /><div className="ui-skeleton" /></div>}
      {items && !items.length && editing === null && !error && <section className="ui-card"><EmptyState icon="pin" title="No saved addresses" text="Add the place you want your gadgets delivered to." /></section>}
      {items && items.length > 0 && (
        <ul className="address-grid">
          {items.map((a) => (
            <li key={a.id} className="ui-card">
              <div className="ui-card-head"><h2>{a.label}</h2>{a.isDefault && <span className="jg-badge jg-ok">Default</span>}</div>
              <address><strong>{a.recipientName}</strong>{a.line1}<br />{a.city}, {a.state}<br />{a.phone}</address>
              <div className="ui-form-foot">
                <button type="button" className="ui-btn ui-btn-small" aria-label={`Edit ${a.label}`} onClick={() => edit(a)}>Edit</button>
                <button type="button" className="ui-btn ui-btn-small ui-btn-danger" aria-label={`Delete ${a.label}`} onClick={() => remove(a)}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
