'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { PasswordField } from '@/components/ui/password-field'

export function AdminResetForm() {
  const router = useRouter()
  const token = useSearchParams().get('token') || ''
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (password !== confirm) {
      setMsg({ ok: false, text: 'The two passwords do not match' })
      return
    }
    setBusy(true)
    setMsg(null)
    const r = await fetch('/api/admin/password/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, password }),
    })
    const d = await r.json().catch(() => ({}))
    setBusy(false)
    if (!r.ok) {
      setMsg({ ok: false, text: d.error || 'Unable to change the password' })
      return
    }
    setMsg({ ok: true, text: d.message })
    setTimeout(() => router.push('/admin/login'), 1500)
  }

  if (!token) {
    return (
      <div className="admin-panel login-panel">
        <h1>Link incomplete</h1>
        <p className="admin-error" role="alert">This reset link is incomplete. <Link href="/admin/forgot-password">Ask for a new link</Link>.</p>
      </div>
    )
  }

  return (
    <form className="admin-panel login-panel" onSubmit={submit}>
      <h1>New admin password</h1>
      <PasswordField label="New password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
      <PasswordField label="Type it again" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
      <p className="jg-muted">At least 8 characters, with a letter and a number.</p>
      <button className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button>
      {msg && <p className={msg.ok ? 'admin-notice' : 'admin-error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
    </form>
  )
}
