'use client'

import { useState } from 'react'
import { useAdminData } from '@/components/admin/use-admin-data'
import { formatNaira } from '@/lib/catalog'

interface Analytics {
  days: number; revenue: number; paidOrders: number; averageOrderValue: number
  salesByDay: { date: string; revenue: number; orders: number }[]
  bestSellers: { productId: string; name: string; units: number; revenue: number }[]
  ordersByStatus: { status: string; count: number }[]
  revenueByChannel: { channel: string; orders: number; revenue: number }[]
  customerSignups: { date: string; count: number }[]
}

function Bars({ rows, label }: { rows: { key: string; value: number }[]; label: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  if (!rows.length) return <p>No data in this period.</p>
  return (
    <div className="jg-bars" role="img" aria-label={label}>
      {rows.map((r) => <div key={r.key} title={`${r.key}: ${r.value}`} style={{ height: `${Math.max(4, (r.value / max) * 100)}%` }} />)}
    </div>
  )
}

export default function AdminAnalyticsPage() {
  const [days, setDays] = useState(30)
  const { data, error } = useAdminData<Analytics>(`/api/admin/analytics?days=${days}`)
  return (
    <main className="admin-shell">
      <header className="admin-header"><h1>Analytics</h1>
        <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Period">{[7, 30, 90, 365].map((d) => <option key={d} value={d}>Last {d} days</option>)}</select></header>
      {error && <p className="admin-error" role="alert">{error}</p>}
      {data && (
        <>
          <div className="jg-cards">
            <div className="admin-panel"><small>Revenue</small><strong>{formatNaira(data.revenue)}</strong></div>
            <div className="admin-panel"><small>Paid orders</small><strong>{data.paidOrders}</strong></div>
            <div className="admin-panel"><small>Average order</small><strong>{formatNaira(data.averageOrderValue)}</strong></div>
          </div>
          <section className="admin-panel"><h2>Revenue by day</h2><Bars label="Revenue by day" rows={data.salesByDay.map((d) => ({ key: d.date, value: d.revenue }))} /></section>
          <section className="admin-panel"><h2>Best-selling products</h2>
            <ul className="jg-list">{data.bestSellers.map((b) => <li key={b.productId}><span>{b.name}</span><span>{b.units} sold</span><strong>{formatNaira(b.revenue)}</strong></li>)}{!data.bestSellers.length && <li>No sales yet.</li>}</ul></section>
          <section className="admin-panel"><h2>Order trends</h2>
            <ul className="jg-list">{data.ordersByStatus.map((s) => <li key={s.status}><span>{s.status.replace(/_/g, ' ').toLowerCase()}</span><strong>{s.count}</strong></li>)}</ul>
            <h3>Sales channels</h3>
            <ul className="jg-list">{data.revenueByChannel.map((c) => <li key={c.channel}><span>{c.channel}</span><span>{c.orders} orders</span><strong>{formatNaira(c.revenue)}</strong></li>)}{!data.revenueByChannel.length && <li>No paid orders yet.</li>}</ul></section>
          <section className="admin-panel"><h2>Customer acquisition</h2><Bars label="New customers by day" rows={data.customerSignups.map((d) => ({ key: d.date, value: d.count }))} /></section>
        </>
      )}
    </main>
  )
}
