import Link from 'next/link'
import { PageShell } from '@/components/ui/page-shell'
import { LogoutButton } from '@/components/account/logout-button'
import { requirePageUser } from '@/lib/auth'

export const dynamic = 'force-dynamic'
export const metadata = { robots: { index: false } }

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser('/account')
  return (
    <PageShell title={`Hi, ${user.name.split(' ')[0]}`} kicker="My account">
      <nav className="jg-tabs" aria-label="Account">
        <Link href="/account">Overview</Link>
        <Link href="/account/orders">Orders</Link>
        <Link href="/account/profile">Profile</Link>
        <Link href="/account/addresses">Addresses</Link>
        <Link href="/account/wishlist">Wishlist</Link>
        {user.role === 'ADMIN' && <Link href="/admin">Admin</Link>}
        <LogoutButton />
      </nav>
      {children}
    </PageShell>
  )
}
