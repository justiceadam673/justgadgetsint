'use client'

import { useState } from 'react'
import { adminRequest, useAdminData } from '@/components/admin/use-admin-data'

interface Category { id: string; name: string; slug: string; description: string; sortOrder: number; active: boolean }
const blank = { name: '', description: '', sortOrder: 100, active: true }

export default function AdminCategoriesPage() {
  const { data, error, reload } = useAdminData<{ categories: Category[] }>('/api/admin/categories')
  const [f, setF] = useState(blank)
  const [editing, setEditing] = useState<string | null>(null)
  const [msg, setMsg] = useState('')

  async function save(e: React.FormEvent) {
    e.preventDefault(); setMsg('')
    try {
      await adminRequest(editing ? `/api/admin/categories/${editing}` : '/api/admin/categories', editing ? 'PUT' : 'POST', f)
      setF(blank); setEditing(null); await reload()
    } catch (err) { setMsg(err instanceof Error ? err.message : 'Failed') }
  }
  async function remove(c: Category) {
    if (!window.confirm(`Delete category "${c.name}"?`)) return
    try { await adminRequest(`/api/admin/categories/${c.id}`, 'DELETE'); await reload() }
    catch (err) { setMsg(err instanceof Error ? err.message : 'Failed') }
  }

  return (
    <main className="admin-shell">
      <header className="admin-header"><h1>Categories</h1></header>
      <section className="admin-panel">
        <p className="jg-muted">Categories you create here appear in the store filters. Products can also use any category name typed on the product form; it will appear automatically once published.</p>
        {(error || msg) && <p className="admin-error" role="alert">{error || msg}</p>}
        <ul className="jg-list">
          {data?.categories.map((c) => (
            <li key={c.id}><strong>{c.name}</strong><span>{c.description}</span><span>order {c.sortOrder}</span><span>{c.active ? 'active' : 'hidden'}</span>
              <button className="admin-secondary-button" onClick={() => { setEditing(c.id); setF({ name: c.name, description: c.description, sortOrder: c.sortOrder, active: c.active }) }}>Edit</button>
              <button className="admin-danger-button" onClick={() => remove(c)}>Delete</button></li>
          ))}
          {data && !data.categories.length && <li>No managed categories yet.</li>}
        </ul>
        <form className="jg-form" onSubmit={save}>
          <h3>{editing ? 'Edit category' : 'Add category'}</h3>
          <label>Name<input required minLength={2} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label>Description<input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
          <label>Sort order<input type="number" min={0} value={f.sortOrder} onChange={(e) => setF({ ...f, sortOrder: Number(e.target.value) })} /></label>
          <label className="jg-check"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Active</label>
          <button className="primary-button">{editing ? 'Update' : 'Add category'}</button>
          {editing && <button type="button" className="text-button" onClick={() => { setEditing(null); setF(blank) }}>Cancel</button>}
        </form>
      </section>
    </main>
  )
}
