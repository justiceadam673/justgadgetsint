'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { PasswordField } from '@/components/ui/password-field'

export default function AdminLoginPage() {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const r = await fetch('/api/admin/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) {
      setError(d.error || 'Unable to sign in')
      setBusy(false)
      return
    }
    router.push('/admin')
    router.refresh()
  }

  return (
    <main className="admin-shell admin-login">
      <form className="admin-panel login-panel" onSubmit={submit}>
        <h1>Admin sign in</h1>
        <PasswordField label="Admin password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        <p className="admin-forgot"><Link href="/admin/forgot-password">Forgot password?</Link></p>
        <button className="primary-button" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        {error && <p className="admin-error" role="alert">{error}</p>}
        <p className="jg-muted">Staff accounts with the ADMIN role can also <Link href="/login?next=/admin">sign in here</Link>.</p>
      </form>
    </main>
  )
}
