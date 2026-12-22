import { cache } from 'react'
import type { ObjectId } from 'mongodb'
import { col } from '@/lib/collections'
import { publishedFilter } from '@/lib/catalog-queries'
import type { ProductDocument } from '@/lib/products'
import type { OrderDocument, OrderStatus } from '@/types/order'
import type { AddressDocument } from '@/types/user'

const activeStatuses: OrderStatus[] = ['PENDING', 'AWAITING_PAYMENT', 'PAID', 'PROCESSING', 'READY_FOR_DISPATCH', 'SHIPPED']

/** Everything the account overview needs besides the order list itself. Shared by the layout and the page. */
export const getAccountSummary = cache(async (userId: ObjectId) => {
  const [orders, addresses, wishlists, products] = await Promise.all([
    col<OrderDocument>('orders'),
    col<AddressDocument>('addresses'),
    col<{ userId: ObjectId; productIds: ObjectId[] }>('wishlists'),
    col<ProductDocument>('products'),
  ])
  const active = { userId, status: { $in: activeStatuses } }
  const [orderCount, activeCount, activeOrder, address, wishlist] = await Promise.all([
    orders.countDocuments({ userId }),
    orders.countDocuments(active),
    orders.findOne(active, { sort: { createdAt: -1 } }),
    addresses.findOne({ userId }, { sort: { isDefault: -1, createdAt: -1 } }),
    wishlists.findOne({ userId }),
  ])
  const saved = wishlist?.productIds ?? []
  // Same filter as the wishlist page, so the number matches what the customer sees there.
  const wished = saved.length ? await products.find({ _id: { $in: saved }, ...publishedFilter }).toArray() : []
  return {
    orderCount,
    activeCount,
    activeOrder,
    address,
    wishlistCount: wished.length,
    wishlistPhotos: wished.map((p) => p.image).filter(Boolean).slice(0, 3),
  }
})
