import type { ObjectId } from 'mongodb'
import { col } from '@/lib/collections'
import { publishedFilter } from '@/lib/catalog-queries'
import type { ProductDocument } from '@/lib/products'
import type { OrderDocument, OrderStatus } from '@/types/order'
import type { AddressDocument } from '@/types/user'

const activeStatuses: OrderStatus[] = ['PENDING', 'AWAITING_PAYMENT', 'PAID', 'PROCESSING', 'READY_FOR_DISPATCH', 'SHIPPED']

/** Everything the account overview needs besides the order list itself. */
export async function getAccountSummary(userId: ObjectId) {
  const [orders, addresses, wishlists, products] = await Promise.all([
    col<OrderDocument>('orders'),
    col<AddressDocument>('addresses'),
    col<{ userId: ObjectId; productIds: ObjectId[] }>('wishlists'),
    col<ProductDocument>('products'),
  ])
  const active = { userId, status: { $in: activeStatuses } }
  const [orderCount, activeCount, activeOrder, addressCount, wishlist] = await Promise.all([
    orders.countDocuments({ userId }),
    orders.countDocuments(active),
    orders.findOne(active, { sort: { createdAt: -1 } }),
    addresses.countDocuments({ userId }),
    wishlists.findOne({ userId }),
  ])
  const saved = wishlist?.productIds ?? []
  // Same filter as the wishlist page, so the number matches what the customer sees there.
  const wishlistCount = saved.length ? await products.countDocuments({ _id: { $in: saved }, ...publishedFilter }) : 0
  return { orderCount, activeCount, activeOrder, addressCount, wishlistCount }
}
