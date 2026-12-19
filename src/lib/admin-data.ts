import { col } from '@/lib/collections'
import type { ProductDocument } from '@/lib/products'
import type { OrderDocument, PaymentDocument } from '@/types/order'
import type { UserDocument } from '@/types/user'

const REVENUE_STATUSES = ['PAID', 'PROCESSING', 'READY_FOR_DISPATCH', 'SHIPPED', 'DELIVERED']

export async function getOverview() {
  const [products, orders, users, payments] = await Promise.all([
    col<ProductDocument>('products'),
    col<OrderDocument>('orders'),
    col<UserDocument>('users'),
    col<PaymentDocument>('payments'),
  ])
  const [
    totalProducts,
    publishedProducts,
    pendingProducts,
    totalOrders,
    pendingOrders,
    paidOrders,
    totalCustomers,
    revenueAgg,
    recentOrders,
    recentProducts,
    recentPayments,
    lowStock,
  ] = await Promise.all([
    products.countDocuments({}),
    products.countDocuments({ status: 'published' }),
    products.countDocuments({ status: { $in: ['draft', 'pending'] } }),
    orders.countDocuments({}),
    orders.countDocuments({ status: { $in: ['PENDING', 'AWAITING_PAYMENT'] } }),
    orders.countDocuments({ paymentStatus: 'PAID' }),
    users.countDocuments({ role: 'CUSTOMER' }),
    orders
      .aggregate<{ _id: null; total: number }>([
        { $match: { paymentStatus: 'PAID', status: { $in: REVENUE_STATUSES } } },
        { $group: { _id: null, total: { $sum: '$total' } } },
      ])
      .toArray(),
    orders.find({}).sort({ createdAt: -1 }).limit(8).toArray(),
    products.find({}).sort({ createdAt: -1 }).limit(6).toArray(),
    payments.find({}).sort({ createdAt: -1 }).limit(8).toArray(),
    products
      .find({
        trackInventory: true,
        $expr: { $lte: ['$stockQuantity', { $ifNull: ['$lowStockThreshold', 3] }] },
      })
      .limit(10)
      .toArray(),
  ])
  return {
    totals: {
      totalProducts,
      publishedProducts,
      pendingProducts,
      totalOrders,
      pendingOrders,
      paidOrders,
      totalCustomers,
      totalSales: revenueAgg[0]?.total ?? 0,
    },
    recentOrders: recentOrders.map((o) => ({
      id: o._id.toHexString(),
      orderNumber: o.orderNumber,
      customer: o.customer.name,
      total: o.total,
      status: o.status,
      paymentStatus: o.paymentStatus,
      channel: o.channel,
      createdAt: o.createdAt.toISOString(),
    })),
    recentProducts: recentProducts.map((p) => ({
      id: p._id.toHexString(),
      name: p.name,
      status: p.status,
      source: p.source,
      createdAt: p.createdAt.toISOString(),
    })),
    recentPayments: recentPayments.map((p) => ({
      id: p._id.toHexString(),
      reference: p.reference,
      amount: p.amount,
      status: p.status,
      createdAt: p.createdAt.toISOString(),
    })),
    lowStock: lowStock.map((p) => ({
      id: p._id.toHexString(),
      name: p.name,
      stockQuantity: p.stockQuantity ?? 0,
    })),
  }
}

export async function getAnalytics(days = 30) {
  const since = new Date(Date.now() - days * 86_400_000)
  const orders = await col<OrderDocument>('orders')
  const users = await col<UserDocument>('users')
  const paidMatch = { paidAt: { $gte: since }, paymentStatus: 'PAID', status: { $in: REVENUE_STATUSES } }

  const [salesByDay, bestSellers, byStatus, byChannel, signups] = await Promise.all([
    orders
      .aggregate<{ _id: string; revenue: number; orders: number }>([
        { $match: paidMatch },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$paidAt' } }, revenue: { $sum: '$total' }, orders: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ])
      .toArray(),
    orders
      .aggregate<{ _id: string; name: string; units: number; revenue: number }>([
        { $match: paidMatch },
        { $unwind: '$items' },
        { $group: { _id: '$items.productId', name: { $first: '$items.name' }, units: { $sum: '$items.quantity' }, revenue: { $sum: '$items.lineTotal' } } },
        { $sort: { units: -1 } },
        { $limit: 10 },
      ])
      .toArray(),
    orders
      .aggregate<{ _id: string; count: number }>([
        { $match: { createdAt: { $gte: since } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ])
      .toArray(),
    orders
      .aggregate<{ _id: string; count: number; revenue: number }>([
        { $match: paidMatch },
        { $group: { _id: '$channel', count: { $sum: 1 }, revenue: { $sum: '$total' } } },
      ])
      .toArray(),
    users
      .aggregate<{ _id: string; count: number }>([
        { $match: { createdAt: { $gte: since }, role: 'CUSTOMER' } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ])
      .toArray(),
  ])

  const revenue = salesByDay.reduce((n, d) => n + d.revenue, 0)
  const paidCount = salesByDay.reduce((n, d) => n + d.orders, 0)
  return {
    days,
    revenue,
    paidOrders: paidCount,
    averageOrderValue: paidCount ? Math.round(revenue / paidCount) : 0,
    salesByDay: salesByDay.map((d) => ({ date: d._id, revenue: d.revenue, orders: d.orders })),
    bestSellers: bestSellers.map((b) => ({ productId: String(b._id), name: b.name, units: b.units, revenue: b.revenue })),
    ordersByStatus: byStatus.map((s) => ({ status: s._id, count: s.count })),
    revenueByChannel: byChannel.map((c) => ({ channel: c._id, orders: c.count, revenue: c.revenue })),
    customerSignups: signups.map((s) => ({ date: s._id, count: s.count })),
  }
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
export { escapeRegex }
