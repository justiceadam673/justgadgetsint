'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'

type State = { kind: 'checking' } | { kind: 'paid'; orderNumber?: string } | { kind: 'pending' } | { kind: 'failed'; message: string }

export function PaymentResult() {
  const params = useSearchParams()
  const reference = params.get('reference') || params.get('trxref') || ''
  const [state, setState] = useState<State>({ kind: 'checking' })

  useEffect(() => {
    if (!reference) return
    let cancelled = false
    let attempts = 0
    async function check() {
      attempts += 1
      try {
        // The server asks Paystack directly; this page never decides success on its own.
        const r = await fetch(`/api/payments/verify/${encodeURIComponent(reference)}`)
        const d = await r.json()
        if (cancelled) return
        if (!r.ok) return setState({ kind: 'failed', message: d.error || 'We could not verify this payment.' })
        if (d.status === 'paid') return setState({ kind: 'paid', orderNumber: d.orderNumber })
        if (d.status === 'failed' || d.status === 'abandoned') return setState({ kind: 'failed', message: d.status === 'abandoned' ? 'The payment was not completed.' : 'The payment did not go through.' })
        if (d.status === 'mismatch') return setState({ kind: 'failed', message: 'The payment amount did not match your order. Please contact support.' })
        if (attempts < 6) setTimeout(check, 3000)
        else setState({ kind: 'pending' })
      } catch {
        if (!cancelled) setState({ kind: 'failed', message: 'Network problem while verifying. Your order is safe: check your account for its status.' })
      }
    }
    void check()
    return () => { cancelled = true }
  }, [reference])

  if (!reference) return <p className="jg-err" role="alert">No payment reference was provided.</p>
  if (state.kind === 'checking') return <p role="status">Confirming your payment with Paystack…</p>
  if (state.kind === 'paid') return (
    <div className="jg-stack" role="status">
      <p className="jg-ok">✅ Payment confirmed{state.orderNumber ? ` for order ${state.orderNumber}` : ''}. Thank you!</p>
      <p>We have started preparing your order. We will let you know when it ships, and ask you to confirm once you receive it.</p>
      <p><Link className="primary-button" href="/account/orders">View my order</Link> <Link className="text-button" href="/products">Continue shopping</Link></p>
    </div>
  )
  if (state.kind === 'pending') return (
    <div className="jg-stack" role="status">
      <p>Your payment is still being processed. This can take a few minutes.</p>
      <p>We will confirm your order automatically once Paystack reports success. <Link href="/account/orders">Check order status</Link></p>
    </div>
  )
  return (
    <div className="jg-stack" role="alert">
      <p className="jg-err">{state.message}</p>
      <p><Link className="primary-button" href="/account/orders">View my orders</Link> <Link className="text-button" href="/cart">Back to cart</Link></p>
    </div>
  )
}
