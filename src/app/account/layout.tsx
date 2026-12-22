import { AccountNav } from '@/components/account/account-nav'
import { SiteFooter } from '@/components/layout/site-footer'
import { SiteHeader } from '@/components/layout/site-header'
import { getAccountSummary } from '@/lib/account'
import { requirePageUser, toPublicUser } from '@/lib/auth'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'My account | JUSTGadget', robots: { index: false } }

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser('/account')
  const { activeCount, wishlistCount } = await getAccountSummary(user._id)
  return (
    <div className="store-page">
      <SiteHeader initialUser={toPublicUser(user)} initialCounts={{ activeCount, wishlistCount }} />
      <div className="account-shell">
        <aside className="account-side">
          <div className="account-id">
            <span className="ui-avatar" aria-hidden="true">{user.name.trim().charAt(0).toUpperCase()}</span>
            <div><strong>{user.name}</strong><small>{user.email}</small></div>
          </div>
          <AccountNav isAdmin={user.role === 'ADMIN'} />
        </aside>
        <main className="account-main">{children}</main>
      </div>
      <SiteFooter />
    </div>
  )
}
