import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { OrderProgress } from '@/components/account/order-progress'
import { PayNowButton } from '@/components/account/pay-now-button'
import { Icon } from '@/components/ui/icon'
import { PageHeading } from '@/components/ui/page-heading'
import { StatusBadge } from '@/components/ui/status-badge'
import { requirePageUser } from '@/lib/auth'
import { formatNaira } from '@/lib/catalog'
import { formatDateTime } from '@/lib/dates'
import { customerOrderView, getOrderForUser } from '@/lib/orders'

type Props = { params: Promise<{ id: string }> }

export default async function OrderPage({ params }: Props) {
  const { id } = await params
  const user = await requirePageUser(`/account/orders/${id}`)
  // userId is part of the query: another customer's order simply does not exist for this user.
  const doc = await getOrderForUser(id, user._id)
  if (!doc) notFound()
  const order = customerOrderView(doc)
  const canPay = ['PENDING', 'AWAITING_PAYMENT'].includes(order.status) && order.paymentStatus !== 'PAID'
  const closed = order.status === 'CANCELLED' || order.status === 'REFUNDED'

  return (
    <>
      <Link className="ui-link ui-back" href="/account/orders"><Icon name="back" />All orders</Link>
      <PageHeading title={`Order ${order.orderNumber}`} text={`Placed ${formatDateTime(order.createdAt)}`}>
        <StatusBadge status={order.status} />
      </PageHeading>

      <section className="ui-card">
        {closed
          ? <p>{order.status === 'CANCELLED' ? 'This order was cancelled.' : 'This order was refunded.'} <Link className="ui-link" href="/support">Contact support</Link> if you have a question about it.</p>
          : <OrderProgress status={order.status} />}
        {canPay && (
          <div className="order-pay">
            <p><strong>Payment needed</strong>Pay {formatNaira(order.total)} to confirm this order.</p>
            <PayNowButton orderId={order.id} />
          </div>
        )}
      </section>

      <div className="order-layout">
        <section className="ui-card">
          <div className="ui-card-head"><h2>Items</h2></div>
          <ul className="order-items">
            {order.items.map((i) => (
              <li key={i.productId}>
                <span className="ui-thumb">{i.image ? <Image src={i.image} alt="" fill sizes="64px" unoptimized /> : <Icon name="box" />}</span>
                <span className="order-row-main">
                  <Link href={`/products/${i.slug}`}><strong>{i.name}</strong></Link>
                  <small>{formatNaira(i.unitPrice)} × {i.quantity}</small>
                </span>
                <strong>{formatNaira(i.lineTotal)}</strong>
              </li>
            ))}
          </ul>
          <dl className="ui-totals">
            <div><dt>Subtotal</dt><dd>{formatNaira(order.subtotal)}</dd></div>
            <div><dt>Delivery</dt><dd>{formatNaira(order.deliveryFee)}</dd></div>
            {order.discount > 0 && <div><dt>Discount</dt><dd>−{formatNaira(order.discount)}</dd></div>}
            <div className="ui-total"><dt>Total</dt><dd>{formatNaira(order.total)}</dd></div>
          </dl>
        </section>

        <div className="ui-stack">
          <section className="ui-card">
            <div className="ui-card-head"><h2>Delivery</h2></div>
            <address>
              <strong>{order.delivery.recipientName}</strong>
              {order.delivery.address}<br />{order.delivery.city}, {order.delivery.state}<br />{order.delivery.phone}
            </address>
          </section>
          <section className="ui-card">
            <div className="ui-card-head"><h2>Payment</h2><StatusBadge status={order.paymentStatus} /></div>
            <p>{order.paidAt ? `Paid ${formatDateTime(order.paidAt)} with Paystack.` : 'Payments are handled securely by Paystack.'}</p>
          </section>
          <section className="ui-card">
            <div className="ui-card-head"><h2>History</h2></div>
            <ol className="order-history">
              {order.timeline.map((t, i) => (
                <li key={i}><strong>{t.status.replace(/_/g, ' ').toLowerCase()}</strong><small>{formatDateTime(t.at)}</small></li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </>
  )
}
