import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requirePageUser } from '@/lib/auth'
import { customerOrderView, getOrderForUser } from '@/lib/orders'
import { formatNaira } from '@/lib/catalog'
import { StatusBadge } from '@/components/ui/status-badge'
import { PayNowButton } from '@/components/account/pay-now-button'

type Props = { params: Promise<{ id: string }> }

export default async function OrderPage({ params }: Props) {
  const { id } = await params
  const user = await requirePageUser(`/account/orders/${id}`)
  // userId is part of the query: another customer's order simply does not exist for this user.
  const doc = await getOrderForUser(id, user._id)
  if (!doc) notFound()
  const order = customerOrderView(doc)
  const canPay = ['PENDING', 'AWAITING_PAYMENT'].includes(order.status) && order.paymentStatus !== 'PAID'

  return (
    <div className="jg-stack">
      <p><Link href="/account/orders">← All orders</Link></p>
      <h2>Order {order.orderNumber}</h2>
      <p><StatusBadge status={order.status} /> <StatusBadge status={order.paymentStatus} /> · placed {new Date(order.createdAt).toLocaleString('en-NG')}</p>
      {canPay && <PayNowButton orderId={order.id} />}
      <ul className="jg-lines">
        {order.items.map((i) => (
          <li key={i.productId}>
            <div className="jg-thumb">{i.image && <Image src={i.image} alt="" fill sizes="96px" unoptimized />}</div>
            <div><Link href={`/products/${i.slug}`}><strong>{i.name}</strong></Link><p>{formatNaira(i.unitPrice)} × {i.quantity}</p></div>
            <strong>{formatNaira(i.lineTotal)}</strong>
          </li>
        ))}
      </ul>
      <p>Subtotal: {formatNaira(order.subtotal)} · Delivery: {formatNaira(order.deliveryFee)} · <strong>Total: {formatNaira(order.total)}</strong></p>
      <h3>Delivery</h3>
      <p>{order.delivery.recipientName}, {order.delivery.address}, {order.delivery.city}, {order.delivery.state} · {order.delivery.phone}</p>
      <h3>Progress</h3>
      <ol className="jg-timeline">
        {order.timeline.map((t, i) => <li key={i}><StatusBadge status={t.status} /> {new Date(t.at).toLocaleString('en-NG')}</li>)}
      </ol>
    </div>
  )
}
