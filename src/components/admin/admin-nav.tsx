'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { forgetUser } from '@/hooks/use-auth'
import { useCurrentInView } from '@/hooks/use-current-in-view'
import { Icon, type IconName } from '@/components/ui/icon'

const items: [string, string, IconName][] = [
  ['/admin', 'Overview', 'home'], ['/admin/products', 'Products', 'phone'], ['/admin/price-list', 'Price list', 'list'], ['/admin/orders', 'Orders', 'box'], ['/admin/customers', 'Customers', 'users'],
  ['/admin/categories', 'Categories', 'tag'], ['/admin/inventory', 'Inventory', 'layers'], ['/admin/payments', 'Payments', 'card'],
  ['/admin/whatsapp', 'WhatsApp', 'chat'], ['/admin/analytics', 'Analytics', 'chart'], ['/admin/settings', 'Settings', 'gear'],
]

export function AdminNav() {
  const path = usePathname()
  const nav = useCurrentInView(path)
  const router = useRouter()
  async function signOut() {
    // An admin can be signed in with the admin password, a staff account, or both.
    await Promise.all([fetch('/api/admin/session', { method: 'DELETE' }), fetch('/api/auth/logout', { method: 'POST' })])
    forgetUser()
    router.push('/admin/login')
    router.refresh()
  }
  return (
    <aside className="admin-side">
      <Link className="brand" href="/admin">JUSTGadget<small>Admin</small></Link>
      <nav ref={nav} className="side-nav" aria-label="Admin">
        {items.map(([href, label, icon]) => {
          const current = href === '/admin' ? path === href : path.startsWith(href)
          return <Link key={href} href={href} aria-current={current ? 'page' : undefined}><Icon name={icon} />{label}</Link>
        })}
        <Link href="/"><Icon name="store" />View store</Link>
        <button type="button" className="side-nav-out" onClick={signOut}><Icon name="logout" />Sign out</button>
      </nav>
    </aside>
  )
}
