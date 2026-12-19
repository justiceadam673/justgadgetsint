import type { Metadata } from 'next'
import Link from 'next/link'
import { PageShell } from '@/components/ui/page-shell'

export const metadata: Metadata = { title: 'Payment failed | JUSTGadget', robots: { index: false } }

export default function PaymentFailedPage() {
  return (
    <PageShell title="Payment not completed" narrow>
      <p className="jg-err">Your payment was not completed and you have not been charged for this attempt.</p>
      <p>Your order is held for a short time. You can retry from your account.</p>
      <p><Link className="primary-button" href="/account/orders">Go to my orders</Link> <Link className="text-button" href="/support">Contact support</Link></p>
    </PageShell>
  )
}
