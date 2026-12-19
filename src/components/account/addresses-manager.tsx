'use client'

import { useCallback, useEffect, useState } from 'react'

interface Address { id: string; label: string; recipientName: string; phone: string; line1: string; city: string; state: string; instructions: string; isDefault: boolean }
const blank = { label: 'Home', recipientName: '', phone: '', line1: '', city: '', state: '', instructions: '', isDefault: false }

export function AddressesManager() {
  const [items, setItems] = useState<Address[]>([])
  const [f, setF] = useState(blank)
  const [editing, setEditing] = useState<string | null>(null)
  const [error, setError] = useState('')

  const [tick, setTick] = useState(0)
  const load = useCallback(async () => setTick((t) => t + 1), [])
  useEffect(() => {
    let active = true
    fetch('/api/customers/addresses')
      .then((r) => (r.ok ? r.json() : { addresses: [] }))
      .then((d) => active && setItems(d.addresses))
      .catch(() => undefined)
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
    setF(blank); setEditing(null); await load()
  }
  async function remove(id: string) {
    await fetch(`/api/customers/addresses/${id}`, { method: 'DELETE' })
    await load()
  }
  const set = (k: keyof typeof blank) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value })

  return (
    <div className="jg-stack">
      <ul className="jg-list">
        {items.map((a) => (
          <li key={a.id}>
            <span><strong>{a.label}</strong>{a.isDefault ? ' (default)' : ''}<br />{a.recipientName}, {a.line1}, {a.city}, {a.state}<br />{a.phone}</span>
            <button className="text-button" onClick={() => { setEditing(a.id); setF({ label: a.label, recipientName: a.recipientName, phone: a.phone, line1: a.line1, city: a.city, state: a.state, instructions: a.instructions, isDefault: a.isDefault }) }}>Edit</button>
            <button className="text-button" onClick={() => remove(a.id)}>Delete</button>
          </li>
        ))}
        {!items.length && <li>No saved addresses.</li>}
      </ul>
      <form className="jg-form" onSubmit={save}>
        <h3>{editing ? 'Edit address' : 'Add an address'}</h3>
        <label>Label<input value={f.label} onChange={set('label')} /></label>
        <label>Recipient name<input required value={f.recipientName} onChange={set('recipientName')} /></label>
        <label>Phone<input required type="tel" value={f.phone} onChange={set('phone')} /></label>
        <label>Address<input required minLength={5} value={f.line1} onChange={set('line1')} /></label>
        <label>City<input required value={f.city} onChange={set('city')} /></label>
        <label>State<input required value={f.state} onChange={set('state')} /></label>
        <label>Delivery instructions<textarea maxLength={500} value={f.instructions} onChange={set('instructions')} /></label>
        <label className="jg-check"><input type="checkbox" checked={f.isDefault} onChange={(e) => setF({ ...f, isDefault: e.target.checked })} /> Make default</label>
        <button className="primary-button" type="submit">{editing ? 'Update address' : 'Save address'}</button>
        {editing && <button type="button" className="text-button" onClick={() => { setEditing(null); setF(blank) }}>Cancel edit</button>}
        {error && <p role="alert" className="jg-err">{error}</p>}
      </form>
    </div>
  )
}
