import Image from 'next/image'
import Link from 'next/link'
import { OrderRow, orderTitle } from '@/components/account/order-row'
import { Tilt } from '@/components/motion/tilt'
import { ProductCard } from '@/components/products/product-card'
import { EmptyState } from '@/components/ui/empty-state'
import { Icon } from '@/components/ui/icon'
import { StatusBadge } from '@/components/ui/status-badge'
import { getAccountSummary } from '@/lib/account'
import { requirePageUser } from '@/lib/auth'
import { getFeaturedProducts } from '@/lib/catalog-queries'
import { formatDate, storeGreeting } from '@/lib/dates'
import { listOrdersForUser } from '@/lib/orders'

const step = (i: number) => ({ '--i': i }) as React.CSSProperties
const count = (n: number) => <span className="count-up" style={{ '--to': n } as React.CSSProperties}><span className="visually-hidden">{n}</span></span>

export default async function AccountPage() {
  const user = await requirePageUser('/account')
  const [orders, summary, picks] = await Promise.all([
    listOrdersForUser(user._id, 3),
    getAccountSummary(user._id),
    getFeaturedProducts(6),
  ])
  const firstName = user.name.trim().split(/\s+/)[0]
  const active = summary.activeOrder
  const unpaid = active ? ['PENDING', 'AWAITING_PAYMENT'].includes(active.status) : false

  return (
    <div className="dash">
      <section className="dash-hero" style={step(0)}>
        <Tilt className="dash-stage">
          <div className="dash-photo"><Image src="/premium-phone.jpg" alt="" fill sizes="(max-width: 760px) 92vw, 460px" priority /></div>
          <div className="dash-hello">
            <h1><span>{storeGreeting()},</span> <span>{firstName}</span></h1>
            <p>{summary.orderCount ? 'What are you upgrading next?' : 'Your account is ready. Let’s find your first gadget.'}</p>
            <Link className="ui-btn ui-btn-primary" href="/products">Shop gadgets<Icon name="arrow" /></Link>
          </div>
        </Tilt>
        {active && (
          <Link className="dash-latest" href={`/account/orders/${active._id.toHexString()}`}>
            <StatusBadge status={active.status} />
            <strong>{orderTitle(active)}</strong>
            <span>{unpaid ? 'Complete payment' : active.status === 'SHIPPED' ? 'Received it? Let us know' : 'View order'}<Icon name="arrow" /></span>
          </Link>
        )}
      </section>

      <Link className="dash-tile dash-ask" href="/assistant" style={step(1)}>
        <h2>Ask AI</h2>
        <p>Not sure which phone or laptop fits you? Ask before you buy.</p>
        <span className="dash-ask-bubbles" aria-hidden="true"><i>Which phone has the best camera?</i><i>Is 8GB RAM enough?</i></span>
        <span className="dash-go"><Icon name="arrow" /></span>
      </Link>

      <Link className="dash-tile dash-wish" href="/account/wishlist" style={step(2)}>
        <h2>Wishlist</h2>
        <p>{summary.wishlistCount ? `${summary.wishlistCount} saved for later` : 'Save what you love'}</p>
        <span className="dash-fan">
          {summary.wishlistPhotos.length
            ? summary.wishlistPhotos.map((src, i) => <span key={src + i}><Image src={src} alt="" fill sizes="130px" unoptimized /></span>)
            : <span className="dash-fan-empty"><Icon name="heart" /></span>}
        </span>
      </Link>

      <Link className="dash-tile dash-number" href="/account/orders" style={step(3)}>
        <h2>Orders</h2>
        <strong>{count(summary.orderCount)}</strong>
        <p>{summary.activeCount ? `${summary.activeCount} in progress` : 'None in progress'}</p>
      </Link>

      <Link className="dash-tile dash-place" href="/account/addresses" style={step(4)}>
        <h2>Delivering to</h2>
        {summary.address
          ? <p><strong>{summary.address.city}</strong>{summary.address.line1}, {summary.address.state}</p>
          : <p><strong>No address yet</strong>Add one for faster checkout.</p>}
        <span className="dash-pin"><Icon name="pin" /></span>
      </Link>

      <section className="ui-card dash-wide" style={step(5)}>
        <div className="ui-card-head">
          <h2>Recent orders</h2>
          {orders.length > 0 && <Link className="ui-link" href="/account/orders">View all<Icon name="arrow" /></Link>}
        </div>
        {orders.length
          ? <div className="order-rows">{orders.map((o) => <OrderRow key={o._id.toHexString()} order={o} />)}</div>
          : <EmptyState icon="box" title="No orders yet" text="Everything you buy will be listed here." href="/products" action="Start shopping" />}
      </section>

      {picks.length > 0 && (
        <section className="dash-wide dash-picks" style={step(6)}>
          <div className="ui-card-head">
            <h2>Popular right now</h2>
            <Link className="ui-link" href="/products">See all<Icon name="arrow" /></Link>
          </div>
          <div className="compact-products dash-rail">{picks.map((p) => <ProductCard key={p.id} product={p} />)}</div>
        </section>
      )}
      <p className="dash-wide dash-since">With JUSTGadget since {formatDate(user.createdAt)}</p>
    </div>
  )
}
