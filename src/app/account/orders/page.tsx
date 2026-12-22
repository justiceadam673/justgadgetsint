import { OrderRow } from '@/components/account/order-row'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeading } from '@/components/ui/page-heading'
import { requirePageUser } from '@/lib/auth'
import { listOrdersForUser } from '@/lib/orders'

export default async function OrdersPage() {
  const user = await requirePageUser('/account/orders')
  const orders = await listOrdersForUser(user._id)
  return (
    <>
      <PageHeading title="Orders" text="Track deliveries and look back at what you have bought." />
      <section className="ui-card">
        {orders.length
          ? <div className="order-rows">{orders.map((o) => <OrderRow key={o._id.toHexString()} order={o} />)}</div>
          : <EmptyState icon="box" title="No orders yet" text="When you buy something, you can follow it here from payment to delivery." href="/products" action="Start shopping" />}
      </section>
    </>
  )
}
