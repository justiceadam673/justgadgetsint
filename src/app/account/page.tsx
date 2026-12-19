import Link from 'next/link'
import { requirePageUser } from '@/lib/auth'
import { listOrdersForUser } from '@/lib/orders'
import { formatNaira } from '@/lib/catalog'
import { StatusBadge } from '@/components/ui/status-badge'

export default async function AccountPage() {
  const user = await requirePageUser('/account')
  const orders = await listOrdersForUser(user._id, 3)
  return (
    <div className="jg-stack">
      <p>{user.email}{user.phone ? ` · ${user.phone}` : ''}</p>
      <h2>Recent orders</h2>
      {orders.length ? (
        <ul className="jg-list">
          {orders.map((o) => (
            <li key={o._id.toHexString()}>
              <Link href={`/account/orders/${o._id.toHexString()}`}>{o.orderNumber}</Link>
              <span>{formatNaira(o.total)}</span>
              <StatusBadge status={o.status} />
            </li>
          ))}
        </ul>
      ) : <p>No orders yet. <Link href="/products">Start shopping</Link></p>}
      <Link href="/account/orders">View all orders →</Link>
    </div>
  )
}
