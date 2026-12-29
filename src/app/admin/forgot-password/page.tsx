'use client'

import Link from 'next/link'
import { useState } from 'react'

export default function AdminForgotPasswordPage() {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    const r = await fetch('/api/admin/password/forgot', { method: 'POST' })
    const d = await r.json().catch(() => ({}))
    setMsg({ ok: r.ok, text: r.ok ? d.message : d.error || 'Unable to send the reset email' })
    setBusy(false)
  }

  return (
    <main className="admin-shell admin-login">
      <form className="admin-panel login-panel" onSubmit={submit}>
        <h1>Forgot admin password</h1>
        <p className="jg-muted">We will email a reset link to the store owner&apos;s email address. Open it to choose a new admin password.</p>
        <button className="primary-button" disabled={busy}>{busy ? 'Sending…' : 'Email me a reset link'}</button>
        {msg && <p className={msg.ok ? 'admin-notice' : 'admin-error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
        <p className="jg-muted"><Link href="/admin/login">Back to admin sign in</Link></p>
      </form>
    </main>
  )
}
