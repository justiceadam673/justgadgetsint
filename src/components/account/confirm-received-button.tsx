'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Icon } from '@/components/ui/icon'

/** Lets the buyer confirm a shipped order arrived. Buyers without an account pass the token from their link. */
export function ConfirmReceivedButton({ orderId, token }: { orderId: string; token?: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function confirm() {
    if (!window.confirm('Confirm that this order has reached you?')) return
    setBusy(true)
    setError('')
    try {
      const r = await fetch(`/api/orders/${orderId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'received', ...(token ? { token } : {}) }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error || 'Could not confirm this order. Please try again.')
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not confirm this order. Please try again.')
      setBusy(false)
    }
  }

  return (
    <div>
      <button type="button" className="ui-btn ui-btn-primary" onClick={confirm} disabled={busy}><Icon name="check" />{busy ? 'Confirming…' : 'I have received it'}</button>
      {error && <p role="alert" className="jg-err">{error}</p>}
    </div>
  )
}
