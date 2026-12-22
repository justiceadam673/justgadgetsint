'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCurrentInView } from '@/hooks/use-current-in-view'
import { Icon, type IconName } from '@/components/ui/icon'
import { LogoutButton } from '@/components/account/logout-button'

const items: [string, string, IconName][] = [
  ['/account', 'Overview', 'home'],
  ['/account/orders', 'Orders', 'box'],
  ['/account/wishlist', 'Wishlist', 'heart'],
  ['/account/addresses', 'Addresses', 'pin'],
  ['/account/profile', 'Profile', 'user'],
]

export function AccountNav({ isAdmin }: { isAdmin: boolean }) {
  const path = usePathname()
  const nav = useCurrentInView(path)
  return (
    <nav ref={nav} className="side-nav" aria-label="Account">
      {items.map(([href, label, icon]) => {
        const current = href === '/account' ? path === href : path.startsWith(href)
        return <Link key={href} href={href} aria-current={current ? 'page' : undefined}><Icon name={icon} />{label}</Link>
      })}
      {isAdmin && <Link href="/admin"><Icon name="shield" />Admin</Link>}
      <LogoutButton />
    </nav>
  )
}
