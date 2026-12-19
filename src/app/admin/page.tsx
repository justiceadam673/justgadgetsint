import Link from 'next/link'
import { redirect } from 'next/navigation'
import { isAdminRequestContext } from '@/lib/auth'
import { getOverview } from '@/lib/admin-data'
import { formatNaira } from '@/lib/catalog'
import { StatusBadge } from '@/components/ui/status-badge'

export const dynamic = 'force-dynamic'

export default async function AdminOverviewPage() {
  if (!(await isAdminRequestContext())) redirect('/admin/login')
  const o = await getOverview()
  const t = o.totals
  const cards: [string, string | number][] = [
    ['Total products', t.totalProducts], ['Published', t.publishedProducts], ['Pending / draft', t.pendingProducts],
    ['Total orders', t.totalOrders], ['Pending orders', t.pendingOrders], ['Paid orders', t.paidOrders],
    ['Customers', t.totalCustomers], ['Total sales', formatNaira(t.totalSales)],
  ]
  return (
    <main className="admin-shell">
      <header className="admin-header"><h1>Dashboard</h1></header>
      <div className="jg-cards">
        {cards.map(([label, value]) => <div key={label} className="admin-panel"><small>{label}</small><strong>{value}</strong></div>)}
      </div>
      {o.lowStock.length > 0 && (
        <section className="admin-panel"><h2>Low stock</h2>
          <ul className="jg-list">{o.lowStock.map((p) => <li key={p.id}><span>{p.name}</span><strong>{p.stockQuantity} left</strong></li>)}</ul>
          <Link href="/admin/inventory">Manage inventory →</Link>
        </section>
      )}
      <section className="admin-panel"><h2>Recent orders</h2>
        {o.recentOrders.length ? (
          <ul className="jg-list">{o.recentOrders.map((r) => (
            <li key={r.id}><Link href={`/admin/orders/${r.id}`}>{r.orderNumber}</Link><span>{r.customer}</span><span>{formatNaira(r.total)}</span><span>{r.channel}</span><StatusBadge status={r.status} /><StatusBadge status={r.paymentStatus} /></li>
          ))}</ul>
        ) : <p>No orders yet.</p>}
      </section>
      <section className="admin-panel"><h2>Recent transactions</h2>
        {o.recentPayments.length ? (
          <ul className="jg-list">{o.recentPayments.map((p) => <li key={p.id}><span>{p.reference}</span><span>{formatNaira(p.amount)}</span><StatusBadge status={p.status} /></li>)}</ul>
        ) : <p>No payments yet.</p>}
      </section>
      <section className="admin-panel"><h2>Recent product uploads</h2>
        {o.recentProducts.length ? (
          <ul className="jg-list">{o.recentProducts.map((p) => <li key={p.id}><span>{p.name || 'Unnamed'}</span><span>{p.source}</span><StatusBadge status={p.status.toUpperCase()} /></li>)}</ul>
        ) : <p>No products yet.</p>}
        <Link href="/admin/products">Manage products →</Link>
      </section>
    </main>
  )
}
