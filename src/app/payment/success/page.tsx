import type { Metadata } from 'next'
import { Suspense } from 'react'
import { PageShell } from '@/components/ui/page-shell'
import { PaymentResult } from '@/components/payments/payment-result'

export const metadata: Metadata = { title: 'Payment | JUSTGadget', robots: { index: false } }

export default function PaymentSuccessPage() {
  return (
    <PageShell title="Payment status" narrow>
      <Suspense fallback={<p>Loading…</p>}><PaymentResult /></Suspense>
    </PageShell>
  )
}
