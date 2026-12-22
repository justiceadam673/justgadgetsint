'use client'

import { useState } from 'react'
import { PasswordField } from '@/components/ui/password-field'

export function ProfileForm({ name, phone, email }: { name: string; phone: string; email: string }) {
  const [f, setF] = useState({ name, phone })
  const [p, setP] = useState({ currentPassword: '', newPassword: '' })
  const [m1, setM1] = useState<{ ok: boolean; text: string } | null>(null)
  const [m2, setM2] = useState<{ ok: boolean; text: string } | null>(null)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const r = await fetch('/api/customers/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) })
    const d = await r.json()
    setM1({ ok: r.ok, text: r.ok ? 'Profile updated.' : d.error })
  }
  async function changePassword(e: React.FormEvent) {
    e.preventDefault()
    const r = await fetch('/api/customers/password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) })
    const d = await r.json()
    setM2({ ok: r.ok, text: r.ok ? 'Password changed. Other devices were signed out.' : d.error })
    if (r.ok) setP({ currentPassword: '', newPassword: '' })
  }
  return (
    <div className="ui-stack">
      <form className="ui-card jg-form" onSubmit={save}>
        <h2>Personal details</h2>
        <div className="ui-fields">
          <label>Full name<input required minLength={2} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" /></label>
          <label>Phone<input type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} autoComplete="tel" /></label>
          <label className="ui-wide">Email<input value={email} disabled /></label>
        </div>
        <div className="ui-form-foot">
          <button className="ui-btn ui-btn-primary" type="submit">Save changes</button>
          {m1 && <p role="status" className={m1.ok ? 'jg-ok' : 'jg-err'}>{m1.text}</p>}
        </div>
      </form>
      <form className="ui-card jg-form" onSubmit={changePassword}>
        <h2>Change password</h2>
        <div className="ui-fields">
          <PasswordField label="Current password" required value={p.currentPassword} onChange={(e) => setP({ ...p, currentPassword: e.target.value })} autoComplete="current-password" />
          <PasswordField label="New password" required minLength={8} value={p.newPassword} onChange={(e) => setP({ ...p, newPassword: e.target.value })} autoComplete="new-password" />
        </div>
        <p className="jg-muted">At least 8 characters, with a letter and a number. Your other devices will be signed out.</p>
        <div className="ui-form-foot">
          <button className="ui-btn ui-btn-dark" type="submit">Change password</button>
          {m2 && <p role="status" className={m2.ok ? 'jg-ok' : 'jg-err'}>{m2.text}</p>}
        </div>
      </form>
    </div>
  )
}
