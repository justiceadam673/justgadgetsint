import Image from 'next/image'
import Link from 'next/link'
import { OrderProgress } from '@/components/account/order-progress'
import { OrderRow, orderTitle } from '@/components/account/order-row'
import { ProductCard } from '@/components/products/product-card'
import { EmptyState } from '@/components/ui/empty-state'
import { Icon, type IconName } from '@/components/ui/icon'
import { StatusBadge } from '@/components/ui/status-badge'
import { getAccountSummary } from '@/lib/account'
import { requirePageUser } from '@/lib/auth'
import { getFeaturedProducts } from '@/lib/catalog-queries'
import { listOrdersForUser } from '@/lib/orders'

export default async function AccountPage() {
  const user = await requirePageUser('/account')
  const [orders, summary, picks] = await Promise.all([
    listOrdersForUser(user._id, 3),
    getAccountSummary(user._id),
    getFeaturedProducts(3),
  ])
  const firstName = user.name.trim().split(/\s+/)[0]
  const active = summary.activeOrder
  const unpaid = active ? ['PENDING', 'AWAITING_PAYMENT'].includes(active.status) : false
  const stats: [string, number, string, IconName][] = [
    ['Total orders', summary.orderCount, '/account/orders', 'box'],
    ['In progress', summary.activeCount, '/account/orders', 'truck'],
    ['Wishlist', summary.wishlistCount, '/account/wishlist', 'heart'],
    ['Addresses', summary.addressCount, '/account/addresses', 'pin'],
  ]

  return (
    <>
      <section className="welcome">
        <div className="welcome-copy">
          <h1>{summary.orderCount ? `Welcome back, ${firstName}` : `Welcome, ${firstName}`}</h1>
          <p>{active
            ? unpaid ? 'Your order is saved. Complete the payment and we will get it ready.' : 'Here is where your latest order is right now.'
            : summary.orderCount ? 'Ready for your next upgrade? Every device is tested before it reaches you.'
            : 'Your account is ready. Find a phone, laptop or accessory that has been tested before it reaches you.'}</p>
          <Link className="ui-btn ui-btn-primary" href="/products">Shop gadgets<Icon name="arrow" /></Link>
        </div>
        {active ? (
          <Link className="welcome-order" href={`/account/orders/${active._id.toHexString()}`}>
            <span className="welcome-order-top"><small>{active.orderNumber}</small><StatusBadge status={active.status} /></span>
            <strong>{orderTitle(active)}</strong>
            <OrderProgress status={active.status} />
            <span className="ui-link">{unpaid ? 'Complete payment' : 'Track order'}<Icon name="arrow" /></span>
          </Link>
        ) : (
          <div className="welcome-image"><Image src="/premium-phone.jpg" alt="" fill sizes="(max-width: 760px) 92vw, 400px" /></div>
        )}
      </section>

      <div className="stat-row">
        {stats.map(([label, value, href, icon]) => (
          <Link key={label} className="stat-tile" href={href}>
            <Icon name={icon} />
            <span><strong>{value}</strong>{label}</span>
          </Link>
        ))}
      </div>

      <section className="ui-card">
        <div className="ui-card-head">
          <h2>Recent orders</h2>
          {orders.length > 0 && <Link className="ui-link" href="/account/orders">View all<Icon name="arrow" /></Link>}
        </div>
        {orders.length
          ? <div className="order-rows">{orders.map((o) => <OrderRow key={o._id.toHexString()} order={o} />)}</div>
          : <EmptyState icon="box" title="No orders yet" text="When you buy something, you can follow it here from payment to delivery." href="/products" action="Start shopping" />}
      </section>

      {picks.length > 0 && (
        <section className="account-picks">
          <div className="ui-card-head">
            <h2>Popular in the store</h2>
            <Link className="ui-link" href="/products">See all<Icon name="arrow" /></Link>
          </div>
          <div className="compact-products">{picks.map((p) => <ProductCard key={p.id} product={p} />)}</div>
        </section>
      )}
    </>
  )
}
