import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { OrderConfirmations } from '@/components/account/order-confirmations'
import { SiteFooter } from '@/components/layout/site-footer'
import { SiteHeader } from '@/components/layout/site-header'
import { PageHeading } from '@/components/ui/page-heading'
import { StatusBadge } from '@/components/ui/status-badge'
import { getOrderByReceiptToken, orderConfirmations } from '@/lib/orders'

export const metadata: Metadata = { title: 'Confirm your order | JUSTGadget', robots: { index: false }, referrer: 'no-referrer' }

type Props = { params: Promise<{ token: string }> }

/** Where buyers without an account confirm receipt. Opening the link changes nothing; only the button does. */
export default async function ReceivedPage({ params }: Props) {
  const { token } = await params
  const order = await getOrderByReceiptToken(token)
  if (!order) notFound()
  return (
    <main className="store-page">
      <SiteHeader />
      <div className="receipt-page">
        <PageHeading title={`Order ${order.orderNumber}`}><StatusBadge status={order.status} /></PageHeading>
        <section className="ui-card">
          <ul className="receipt-items">{order.items.map((i) => <li key={i.productId.toHexString()}>{i.quantity} × {i.name}</li>)}</ul>
          {order.status === 'REFUNDED'
            ? <p>This order was refunded.</p>
            : <OrderConfirmations orderId={order._id.toHexString()} status={order.status} token={token} {...orderConfirmations(order)} />}
        </section>
      </div>
      <SiteFooter />
    </main>
  )
}
