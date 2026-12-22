import Image from 'next/image'
import Link from 'next/link'
import { Icon } from '@/components/ui/icon'
import { StatusBadge } from '@/components/ui/status-badge'
import { formatNaira } from '@/lib/catalog'
import { formatDate } from '@/lib/dates'
import type { OrderDocument } from '@/types/order'

export function orderTitle(order: OrderDocument) {
  const more = order.items.length - 1
  return `${order.items[0]?.name ?? 'Order'}${more > 0 ? ` + ${more} more` : ''}`
}

export function OrderRow({ order }: { order: OrderDocument }) {
  const image = order.items.find((i) => i.image)?.image
  return (
    <Link className="order-row" href={`/account/orders/${order._id.toHexString()}`}>
      <span className="ui-thumb">{image ? <Image src={image} alt="" fill sizes="64px" unoptimized /> : <Icon name="box" />}</span>
      <span className="order-row-main">
        <strong>{orderTitle(order)}</strong>
        <small>{order.orderNumber} · {formatDate(order.createdAt)}</small>
      </span>
      <StatusBadge status={order.status} />
      <strong className="order-row-total">{formatNaira(order.total)}</strong>
      <Icon name="arrow" />
    </Link>
  )
}
