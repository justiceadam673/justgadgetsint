import { Icon } from '@/components/ui/icon'
import type { OrderStatus } from '@/types/order'

const steps = ['Placed', 'Paid', 'Preparing', 'Shipped', 'Delivered']
const reached: Partial<Record<OrderStatus, number>> = {
  PENDING: 0, AWAITING_PAYMENT: 0, PAID: 1, PROCESSING: 2, READY_FOR_DISPATCH: 2, SHIPPED: 3, DELIVERED: 4,
}

/** Where an order is on its way to the customer. Cancelled and refunded orders have no progress to show. */
export function OrderProgress({ status }: { status: OrderStatus }) {
  const at = reached[status]
  if (at === undefined) return null
  return (
    <ol className="order-steps" aria-label="Order progress">
      {steps.map((label, i) => (
        <li key={label} className={i <= at ? 'done' : undefined} aria-current={i === at ? 'step' : undefined}>
          <span className="order-dot">{i <= at && <Icon name="check" />}</span>
          {label}
        </li>
      ))}
    </ol>
  )
}
