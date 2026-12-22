'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { LogoutButton } from '@/components/account/logout-button'
import { Icon } from '@/components/ui/icon'
import type { PublicUser } from '@/types/user'

export function UserMenu({ user }: { user: PublicUser }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const firstName = user.name.trim().split(/\s+/)[0]

  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  return (
    <div className="user-menu" ref={root}>
      <button type="button" className="user-chip" aria-expanded={open} aria-label={`${firstName}'s menu`} onClick={() => setOpen((o) => !o)}>
        <span className="ui-avatar ui-avatar-small" aria-hidden="true">{firstName.charAt(0).toUpperCase()}</span>
        <span className="user-chip-name">{firstName}</span>
      </button>
      {open && (
        <div className="user-panel side-nav" onClick={(e) => { if ((e.target as Element).closest('a')) setOpen(false) }}>
          <p><strong>{user.name}</strong><small>{user.email}</small></p>
          <Link href="/account/profile"><Icon name="user" />Profile</Link>
          <Link href="/account/addresses"><Icon name="pin" />Addresses</Link>
          <Link href="/"><Icon name="store" />Store home</Link>
          <Link href="/support"><Icon name="help" />Support</Link>
          {user.role === 'ADMIN' && <Link href="/admin"><Icon name="shield" />Admin</Link>}
          <LogoutButton />
        </div>
      )}
    </div>
  )
}
