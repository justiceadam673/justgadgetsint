import { ConfirmReceivedButton } from '@/components/account/confirm-received-button'
import { Icon } from '@/components/ui/icon'
import { formatDateTime } from '@/lib/dates'
import type { OrderStatus } from '@/types/order'
import '@/app/orders.css'

interface Props { orderId: string; status: OrderStatus; shippedAt: string | null; receivedAt: string | null; token?: string }

/** The two confirmations an order needs: the store says it shipped, the buyer says it arrived. */
export function OrderConfirmations({ orderId, status, shippedAt, receivedAt, token }: Props) {
  const rows = [
    { who: 'JUSTGadget', at: shippedAt, done: 'Shipped', waiting: 'Not shipped yet' },
    { who: 'You', at: receivedAt, done: 'Received', waiting: shippedAt ? 'Waiting for you to confirm' : 'You confirm once it reaches you' },
  ]
  return (
    <>
      <ul className="order-confirms">
        {rows.map((r) => (
          <li key={r.who} className={r.at ? 'done' : undefined}>
            <span className="order-confirm-mark">{r.at && <Icon name="check" />}</span>
            <span><strong>{r.who}</strong><small>{r.at ? `${r.done} ${formatDateTime(r.at)}` : r.waiting}</small></span>
          </li>
        ))}
      </ul>
      {status === 'SHIPPED' && (
        <div className="order-pay">
          <p><strong>Has your order arrived?</strong>Confirm only when you have it with you.</p>
          <ConfirmReceivedButton orderId={orderId} token={token} />
        </div>
      )}
    </>
  )
}
