'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useCart } from '@/hooks/use-cart'
import { useAuth } from '@/hooks/use-auth'

const links = [
  { href: '/', label: 'Home' },
  { href: '/products', label: 'Products' },
  { href: '/deals', label: 'Deals' },
  { href: '/why-us', label: 'Why Us' },
  { href: '/support', label: 'Support' },
]

export function SiteHeader() {
  const [open, setOpen] = useState(false)
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const router = useRouter()
  const { cart } = useCart()
  const { user } = useAuth()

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
        <div className={`nav-links ${open ? 'open' : ''}`}>
          {links.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)}>{l.label}</Link>
          ))}
          <Link className="jg-mobile-only" href={user ? '/account' : '/login'} onClick={() => setOpen(false)}>
            {user ? 'My account' : 'Sign in'}
          </Link>
        </div>
        <div className="nav-actions">
          <button className="icon-button" type="button" aria-label="Search gadgets" onClick={() => setSearching((s) => !s)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6" /><path d="m16 16 4 4" /></svg>
          </button>
          <Link className="icon-button jg-desktop-only" href={user ? '/account' : '/login'} aria-label={user ? 'My account' : 'Sign in'}>
            {user
              ? <span className="ui-avatar ui-avatar-small" aria-hidden="true">{user.name.trim().charAt(0).toUpperCase()}</span>
              : <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4-6 8-6s7 2 8 6" /></svg>}
          </Link>
          <Link className="icon-button jg-cart-link" href="/cart" aria-label={`Shopping cart, ${cart.itemCount} items`}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.4 11h10.2L20 7H6.2" /><circle cx="9" cy="19" r="1.4" /><circle cx="17" cy="19" r="1.4" /></svg>
            {cart.itemCount > 0 && <span className="jg-cart-badge">{cart.itemCount}</span>}
          </Link>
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
