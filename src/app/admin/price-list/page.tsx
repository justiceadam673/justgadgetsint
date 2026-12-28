'use client'

import { useEffect, useState } from 'react'
import { adminRequest, useAdminData } from '@/components/admin/use-admin-data'
import type { PriceList, PriceListItem, PriceListSection } from '@/lib/price-list'

const newItem: PriceListItem = { name: '', price: null, andAbove: false, note: '' }

function replaceAt<T>(list: T[], index: number, value: T) {
  return list.map((entry, i) => (i === index ? value : entry))
}

function ItemRow({ item, label, onChange, onRemove }: { item: PriceListItem; label: string; onChange: (item: PriceListItem) => void; onRemove: () => void }) {
  return (
    <li className="price-edit-row">
      <input value={item.name} aria-label={`Name of ${label}`} placeholder="Item, e.g. iPhone 13 (128GB)" maxLength={120} required onChange={(e) => onChange({ ...item, name: e.target.value })} />
      <input
        value={item.price === null ? '' : item.price.toLocaleString('en-NG')}
        aria-label={`Price of ${label} in naira`}
        placeholder="Ask for price"
        inputMode="numeric"
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '').slice(0, 9)
          onChange({ ...item, price: digits ? Number(digits) : null })
        }}
      />
      <input value={item.note} aria-label={`Note for ${label}`} placeholder="Note (optional)" maxLength={80} onChange={(e) => onChange({ ...item, note: e.target.value })} />
      <label><input type="checkbox" checked={item.andAbove} onChange={(e) => onChange({ ...item, andAbove: e.target.checked })} /> and above</label>
      <button type="button" className="admin-secondary-button" aria-label={`Remove ${label}`} onClick={onRemove}>Remove</button>
    </li>
  )
}

function SectionEditor({ section, onChange, onRemove }: { section: PriceListSection; onChange: (section: PriceListSection) => void; onRemove: () => void }) {
  return (
    <details className="admin-panel price-edit" open={!section.title}>
      <summary><strong>{section.title || 'New section'}</strong><span>{section.items.length} item{section.items.length === 1 ? '' : 's'}</span></summary>
      <div className="price-edit-heading">
        <label>Title<input value={section.title} maxLength={80} required onChange={(e) => onChange({ ...section, title: e.target.value })} /></label>
        <label>Brand button<input value={section.brand} maxLength={40} required onChange={(e) => onChange({ ...section, brand: e.target.value })} /></label>
        <label>Note (optional)<input value={section.note} maxLength={160} onChange={(e) => onChange({ ...section, note: e.target.value })} /></label>
      </div>
      <ul>
        {section.items.map((item, index) => (
          <ItemRow
            key={index}
            item={item}
            label={item.name || `item ${index + 1}`}
            onChange={(next) => onChange({ ...section, items: replaceAt(section.items, index, next) })}
            onRemove={() => onChange({ ...section, items: section.items.filter((_, i) => i !== index) })}
          />
        ))}
      </ul>
      <div className="price-edit-actions">
        <button type="button" className="admin-secondary-button" onClick={() => onChange({ ...section, items: [...section.items, newItem] })}>Add item</button>
        <button type="button" className="admin-secondary-button" onClick={onRemove}>Remove section</button>
      </div>
    </details>
  )
}

function PriceListForm({ initial }: { initial: PriceList }) {
  const [sections, setSections] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const changed = sections !== saved

  useEffect(() => {
    if (!changed) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [changed])

  async function save() {
    // Closed sections hide their inputs, so the browser's own "required" message can't be relied on.
    const unnamed = sections.find((section) => !section.title.trim() || !section.brand.trim() || section.items.some((item) => !item.name.trim()))
    if (unnamed) return setMessage({ ok: false, text: `Fill in or remove the empty names in “${unnamed.title.trim() || 'New section'}” first.` })
    setSaving(true)
    setMessage(null)
    try {
      await adminRequest('/api/admin/price-list', 'PUT', sections)
      setSaved(sections)
      setMessage({ ok: true, text: 'Saved. Shoppers see the new prices now.' })
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : 'The list could not be saved.' })
    }
    setSaving(false)
  }

  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); void save() }}>
      {sections.map((section, index) => (
        <SectionEditor
          key={index}
          section={section}
          onChange={(next) => setSections((current) => replaceAt(current, index, next))}
          onRemove={() => { if (window.confirm(`Remove “${section.title || 'this section'}” and its items?`)) setSections((current) => current.filter((_, i) => i !== index)) }}
        />
      ))}
      <button type="button" className="admin-secondary-button" onClick={() => setSections((current) => [...current, { brand: '', title: '', note: '', items: [newItem] }])}>Add section</button>
      <div className="price-edit-save">
        <button className="primary-button" disabled={saving || !changed}>{saving ? 'Saving…' : 'Save price list'}</button>
        <p role="status" className={message ? (message.ok ? 'jg-ok' : 'jg-err') : 'jg-muted'}>{message?.text ?? (changed ? 'You have changes that are not saved yet.' : '')}</p>
      </div>
    </form>
  )
}

export default function AdminPriceListPage() {
  const { data, error } = useAdminData<{ sections: PriceList }>('/api/admin/price-list')
  return (
    <main className="admin-shell">
      <header className="admin-header"><div><h1>Price list</h1><p>Open a section, change a price, then save. Leave a price empty to show “Ask for price”.</p></div></header>
      {error && <p className="admin-error" role="alert">{error}</p>}
      {data && <PriceListForm initial={data.sections} />}
    </main>
  )
}
