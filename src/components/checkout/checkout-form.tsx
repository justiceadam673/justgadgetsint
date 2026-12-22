'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { useCart } from '@/hooks/use-cart'
import { useAuth } from '@/hooks/use-auth'
import { EmptyState } from '@/components/ui/empty-state'
import { formatNaira } from '@/lib/catalog'

interface Address { id: string; label: string; recipientName: string; phone: string; line1: string; city: string; state: string; instructions: string; isDefault: boolean }

export function CheckoutForm() {
  const { cart, loading } = useCart()
  const { user } = useAuth()
  const [form, setForm] = useState({ name: '', email: '', phone: '', address: '', city: '', state: '', instructions: '' })
  const [addresses, setAddresses] = useState<Address[]>([])
  const [fee, setFee] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // One key per checkout attempt: a double-click or retry returns the same order.
  const idempotencyKey = useMemo(() => crypto.randomUUID().replace(/-/g, '') + Date.now().toString(36), [])

  useEffect(() => {
    if (!user) return
    fetch('/api/customers/addresses')
      .then((r) => r.json())
      .catch(() => ({ addresses: [] }))
      .then((d) => {
        setForm((f) => ({ ...f, name: f.name || user.name, email: f.email || user.email, phone: f.phone || user.phone }))
        const list: Address[] = d.addresses || []
        setAddresses(list)
        const def = list.find((a) => a.isDefault)
        if (def) applyAddress(def)
      })
  }, [user])

  useEffect(() => {
    if (!form.state.trim()) return
    const t = setTimeout(() => {
      fetch(`/api/checkout?state=${encodeURIComponent(form.state)}`).then((r) => r.json()).then((d) => setFee(typeof d.deliveryFee === 'number' ? d.deliveryFee : null)).catch(() => undefined)
    }, 400)
    return () => clearTimeout(t)
  }, [form.state, cart.subtotal])

  function applyAddress(a: Address) {
    setForm((f) => ({ ...f, name: a.recipientName, phone: a.phone, address: a.line1, city: a.city, state: a.state, instructions: a.instructions }))
  }
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value })

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const checkout = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer: { name: form.name, email: form.email, phone: form.phone },
          delivery: { address: form.address, city: form.city, state: form.state, instructions: form.instructions },
          idempotencyKey,
        }),
      })
      const created = await checkout.json()
      if (!checkout.ok) throw new Error(created.error || 'Could not create your order')
      const pay = await fetch('/api/payments/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: created.order.id, accessToken: created.accessToken || undefined }),
      })
      const payment = await pay.json()
      if (!pay.ok) throw new Error(payment.error || 'Could not start payment')
      if (created.accessToken) sessionStorage.setItem(`jg-order-${created.order.orderNumber}`, created.accessToken)
      window.location.href = payment.authorizationUrl
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong')
      setBusy(false)
    }
  }

  if (loading) return <p>Loading…</p>
  if (!cart.lines.length) return <section className="ui-card"><EmptyState icon="cart" title="Your cart is empty" text="Add a gadget first, then come back to check out." href="/products" action="Browse gadgets" /></section>

  const total = cart.subtotal + (fee ?? 0)
  return (
    <form className="jg-cart" onSubmit={submit}>
      <div className="jg-form ui-card">
        {!user && <p className="jg-muted">Have an account? <Link href="/login?next=/checkout">Sign in</Link> to keep this order in your account. Or continue as a guest.</p>}
        {addresses.length > 0 && (
          <label>Saved addresses
            <select onChange={(e) => { const a = addresses.find((x) => x.id === e.target.value); if (a) applyAddress(a) }} defaultValue="">
              <option value="" disabled>Choose an address</option>
              {addresses.map((a) => <option key={a.id} value={a.id}>{a.label} — {a.line1}</option>)}
            </select>
          </label>
        )}
        <h2>Contact</h2>
        <div className="ui-fields">
        <label>Full name<input required minLength={2} value={form.name} onChange={set('name')} autoComplete="name" /></label>
        <label>Email<input required type="email" value={form.email} onChange={set('email')} autoComplete="email" /></label>
        <label>Phone number<input required type="tel" value={form.phone} onChange={set('phone')} autoComplete="tel" /></label>
        </div>
        <h2>Delivery</h2>
        <div className="ui-fields">
        <label className="ui-wide">Delivery address<input required minLength={5} value={form.address} onChange={set('address')} autoComplete="street-address" /></label>
        <label>City<input required value={form.city} onChange={set('city')} autoComplete="address-level2" /></label>
        <label>State<input required value={form.state} onChange={set('state')} autoComplete="address-level1" /></label>
        <label className="ui-wide">Delivery instructions (optional)<textarea maxLength={500} value={form.instructions} onChange={set('instructions')} /></label>
        </div>
      </div>
      <aside className="jg-summary">
        <h2>Review your order</h2>
        <ul className="jg-mini">
          {cart.lines.map((l) => <li key={l.productId}><span>{l.name} × {l.quantity}</span><strong>{formatNaira(l.lineTotal)}</strong></li>)}
        </ul>
        <p><span>Subtotal</span><strong>{formatNaira(cart.subtotal)}</strong></p>
        <p><span>Delivery</span><strong>{fee === null ? 'Enter your state' : fee === 0 ? 'Free / to be confirmed' : formatNaira(fee)}</strong></p>
        <p className="jg-total"><span>Total</span><strong>{formatNaira(total)}</strong></p>
        <p className="jg-muted">The final amount is recalculated and confirmed on our server before you pay.</p>
        {error && <p role="alert" className="jg-err">{error}</p>}
        <button className="primary-button" type="submit" disabled={busy || cart.hasIssues}>{busy ? 'Redirecting to Paystack…' : 'Pay with Paystack'}</button>
      </aside>
    </form>
  )
}
