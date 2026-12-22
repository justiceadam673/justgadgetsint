'use client'

import { useRouter } from 'next/navigation'
import { Icon } from '@/components/ui/icon'

export function LogoutButton() {
  const router = useRouter()
  return (
    <button type="button" className="side-nav-out" onClick={async () => {
      await fetch('/api/auth/logout', { method: 'POST' })
      router.push('/')
      router.refresh()
    }}><Icon name="logout" />Sign out</button>
  )
}
