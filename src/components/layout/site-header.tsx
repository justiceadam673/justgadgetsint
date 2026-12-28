'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { UserMenu } from '@/components/account/user-menu'
import { useCart } from '@/hooks/use-cart'
import { useAuth } from '@/hooks/use-auth'
import type { PublicUser } from '@/types/user'

const links = [
  { href: '/', label: 'Home' },
  { href: '/products', label: 'Products' },
  { href: '/price-list', label: 'Price list' },
  { href: '/deals', label: 'Deals' },
  { href: '/why-us', label: 'Why Us' },
  { href: '/support', label: 'Support' },
]

/** Once signed in, the menu belongs to the customer: their things first, the store second. */
const personalLinks = [
  { href: '/account', label: 'Dashboard' },
  { href: '/account/orders', label: 'My orders', count: 'activeCount' },
  { href: '/account/wishlist', label: 'Wishlist', count: 'wishlistCount' },
  { href: '/products', label: 'Shop' },
  { href: '/price-list', label: 'Price list' },
  { href: '/assistant', label: 'Ask AI' },
] as const

type Counts = { activeCount: number; wishlistCount: number }

/** `initialUser` lets signed-in pages render the personal menu straight away. */
export function SiteHeader({ initialUser = null, initialCounts }: { initialUser?: PublicUser | null; initialCounts?: Counts }) {
  const [open, setOpen] = useState(false)
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const router = useRouter()
  const { cart } = useCart()
  const { user: currentUser, loading } = useAuth()
  const user = currentUser ?? (loading ? initialUser : null)
  const signedIn = Boolean(user)
  const path = usePathname()
  const [counts, setCounts] = useState<Counts | undefined>(initialCounts)

  useEffect(() => {
    if (!signedIn) return
    let active = true
    fetch('/api/customers/summary')
      .then((r) => (r.ok ? r.json() : undefined))
      .then((d) => active && d && setCounts(d))
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [signedIn, path])

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const q = query.trim()
    if (q) router.push(`/products?q=${encodeURIComponent(q)}`)
    setSearching(false)
    setOpen(false)
  }

  return (
    <header className="nav-wrap">
      <nav className="navbar" aria-label="Main navigation">
        <Link className="brand" href="/" aria-label="JUSTGadget home">
          <span className="brand-mark">
            <Image src="/justgadgets-logo-transparent.png" alt="" width={44} height={24} />
          </span>
          <span>JUSTGadget</span>
        </Link>
        <button className="menu-button" type="button" aria-label="Toggle navigation" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <span />
          <span />
        </button>
        <div className={`nav-links ${user ? 'nav-personal' : ''} ${open ? 'open' : ''}`}>
          {user ? personalLinks.map((l) => {
            const count = 'count' in l ? counts?.[l.count] : 0
            const current = l.href === '/account' ? path === l.href : path.startsWith(l.href)
            return (
              <Link key={l.href} href={l.href} aria-current={current ? 'page' : undefined} onClick={() => setOpen(false)}>
                {l.label}{count ? <span className="nav-count">{count}</span> : null}
              </Link>
            )
          }) : links.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)}>{l.label}</Link>
          ))}
          {!user && <Link className="jg-mobile-only" href="/login" onClick={() => setOpen(false)}>Sign in</Link>}
        </div>
        <div className="nav-actions">
          <button className="icon-button" type="button" aria-label="Search gadgets" onClick={() => setSearching((s) => !s)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6" /><path d="m16 16 4 4" /></svg>
          </button>
          {!user && (
            <Link className="icon-button jg-desktop-only" href="/login" aria-label="Sign in">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4-6 8-6s7 2 8 6" /></svg>
            </Link>
          )}
          <Link className="icon-button jg-cart-link" href="/cart" aria-label={`Shopping cart, ${cart.itemCount} items`}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.4 11h10.2L20 7H6.2" /><circle cx="9" cy="19" r="1.4" /><circle cx="17" cy="19" r="1.4" /></svg>
            {cart.itemCount > 0 && <span key={cart.itemCount} className="jg-cart-badge">{cart.itemCount}</span>}
          </Link>
          {user && <UserMenu user={user} />}
        </div>
        {searching && (
          <form className="search-panel" onSubmit={submit} role="search">
            <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search iPhone, laptops, earbuds..." aria-label="Search gadgets" />
          </form>
        )}
      </nav>
    </header>
  )
}
