'use client'

import { useState } from 'react'

export function PayNowButton({ orderId }: { orderId: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function pay() {
    setBusy(true)
    setError('')
    const r = await fetch('/api/payments/initialize', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderId }) })
    const d = await r.json()
    if (!r.ok) {
      setError(d.error || 'Could not start payment')
      setBusy(false)
      return
    }
    window.location.href = d.authorizationUrl
  }
  return (
    <div>
      <button className="ui-btn ui-btn-primary" onClick={pay} disabled={busy}>{busy ? 'Redirecting…' : 'Pay now'}</button>
      {error && <p role="alert" className="jg-err">{error}</p>}
    </div>
  )
}
