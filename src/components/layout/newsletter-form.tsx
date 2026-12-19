'use client'

import { useState } from 'react'

export function NewsletterForm() {
  const [email, setEmail] = useState('')
  const [state, setState] = useState<{ ok: boolean; message: string } | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      const r = await fetch('/api/newsletter', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) })
      const d = await r.json()
      setState({ ok: r.ok, message: r.ok ? d.message : d.error })
      if (r.ok) setEmail('')
    } catch {
      setState({ ok: false, message: 'Network error. Please try again.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="jg-newsletter" onSubmit={submit}>
      <label className="visually-hidden" htmlFor="nl-email">Email address</label>
      <input id="nl-email" type="email" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
      <button type="submit" disabled={busy}>{busy ? 'Subscribing…' : 'Subscribe'}</button>
      {state && <p role="status" className={state.ok ? 'jg-ok' : 'jg-err'}>{state.message}</p>}
    </form>
  )
}
