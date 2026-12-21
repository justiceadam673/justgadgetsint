'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { PasswordField } from '@/components/ui/password-field'

type Mode = 'login' | 'register' | 'forgot' | 'reset'

function safeNext(value: string | null) {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/account'
}

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter()
  const params = useSearchParams()
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '' })
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setMsg(null)
    const endpoint = { login: '/api/auth/login', register: '/api/auth/register', forgot: '/api/auth/forgot-password', reset: '/api/auth/reset-password' }[mode]
    const body =
      mode === 'login' ? { email: f.email, password: f.password }
      : mode === 'register' ? { name: f.name, email: f.email, password: f.password, phone: f.phone }
      : mode === 'forgot' ? { email: f.email }
      : { token: params.get('token') || '', password: f.password }
    try {
      const r = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'Request failed')
      if (mode === 'login' || mode === 'register') {
        router.push(safeNext(params.get('next')))
        router.refresh()
        return
      }
      setMsg({ ok: true, text: d.message })
      if (mode === 'reset') setTimeout(() => router.push('/login'), 1500)
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Something went wrong' })
    } finally {
      setBusy(false)
    }
  }

  const next = params.get('next') ? `?next=${encodeURIComponent(safeNext(params.get('next')))}` : ''
  if (mode === 'reset' && !params.get('token')) {
    return <p role="alert" className="jg-err">This reset link is incomplete. <Link href="/forgot-password">Request a new link</Link></p>
  }
  return (
    <form className="jg-form" onSubmit={submit}>
      {mode === 'register' && <label>Full name<input required minLength={2} value={f.name} onChange={set('name')} autoComplete="name" /></label>}
      {mode !== 'reset' && <label>Email<input required type="email" value={f.email} onChange={set('email')} autoComplete="email" /></label>}
      {mode === 'register' && <label>Phone (optional)<input type="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" /></label>}
      {mode !== 'forgot' && <PasswordField label={mode === 'reset' ? 'New password' : 'Password'} required minLength={mode === 'login' ? 1 : 8} value={f.password} onChange={set('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />}
      {mode !== 'login' && mode !== 'forgot' && <p className="jg-muted">At least 8 characters, with a letter and a number.</p>}
      <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Please wait…' : { login: 'Sign in', register: 'Create account', forgot: 'Send reset link', reset: 'Set new password' }[mode]}</button>
      {msg && <p role="status" className={msg.ok ? 'jg-ok' : 'jg-err'}>{msg.text}</p>}
      <p className="jg-muted">
        {mode === 'login' && <><Link href={`/register${next}`}>Create an account</Link> · <Link href="/forgot-password">Forgot password?</Link></>}
        {mode === 'register' && <>Already registered? <Link href={`/login${next}`}>Sign in</Link></>}
        {mode === 'reset' && <><Link href="/forgot-password">Request a new link</Link> · </>}
        {(mode === 'forgot' || mode === 'reset') && <Link href="/login">Back to sign in</Link>}
      </p>
    </form>
  )
}
