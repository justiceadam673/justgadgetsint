'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const items = [
  ['/admin', 'Overview'], ['/admin/products', 'Products'], ['/admin/orders', 'Orders'], ['/admin/customers', 'Customers'],
  ['/admin/categories', 'Categories'], ['/admin/inventory', 'Inventory'], ['/admin/payments', 'Payments'],
  ['/admin/whatsapp', 'WhatsApp'], ['/admin/analytics', 'Analytics'], ['/admin/settings', 'Settings'],
] as const

export function AdminNav() {
  const path = usePathname()
  return (
    <nav className="jg-adminnav" aria-label="Admin">
      {items.map(([href, label]) => (
        <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>{label}</Link>
      ))}
      <Link href="/">View store ↗</Link>
    </nav>
  )
}
