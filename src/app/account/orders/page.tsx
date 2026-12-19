import Link from 'next/link'
import { requirePageUser } from '@/lib/auth'
import { listOrdersForUser } from '@/lib/orders'
import { formatNaira } from '@/lib/catalog'
import { StatusBadge } from '@/components/ui/status-badge'

export default async function OrdersPage() {
  const user = await requirePageUser('/account/orders')
  const orders = await listOrdersForUser(user._id)
  if (!orders.length) return <p>No orders yet. <Link href="/products">Start shopping</Link></p>
  return (
    <ul className="jg-list">
      {orders.map((o) => (
        <li key={o._id.toHexString()}>
          <Link href={`/account/orders/${o._id.toHexString()}`}><strong>{o.orderNumber}</strong></Link>
          <span>{o.createdAt.toLocaleDateString('en-NG')}</span>
          <span>{o.items.reduce((n, i) => n + i.quantity, 0)} item(s)</span>
          <span>{formatNaira(o.total)}</span>
          <StatusBadge status={o.status} />
          <StatusBadge status={o.paymentStatus} />
        </li>
      ))}
    </ul>
  )
}
