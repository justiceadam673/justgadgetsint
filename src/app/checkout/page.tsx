import type { Metadata } from 'next'
import { PageShell } from '@/components/ui/page-shell'
import { CheckoutForm } from '@/components/checkout/checkout-form'

export const metadata: Metadata = { title: 'Checkout | JUSTGadget', robots: { index: false } }

export default function CheckoutPage() {
  return (
    <PageShell title="Checkout" kicker="Secure payment by Paystack">
      <CheckoutForm />
    </PageShell>
  )
}
