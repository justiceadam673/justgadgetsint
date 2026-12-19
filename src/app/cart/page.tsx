import type { Metadata } from 'next'
import { PageShell } from '@/components/ui/page-shell'
import { CartView } from '@/components/cart/cart-view'

export const metadata: Metadata = { title: 'Your cart | JUSTGadget', robots: { index: false } }

export default function CartPage() {
  return (
    <PageShell title="Shopping cart">
      <CartView />
    </PageShell>
  )
}
