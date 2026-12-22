'use client'

import { useRouter } from 'next/navigation'
import { forgetUser } from '@/hooks/use-auth'
import { Icon } from '@/components/ui/icon'

export function LogoutButton() {
  const router = useRouter()
  return (
    <button type="button" className="side-nav-out" onClick={async () => {
      await fetch('/api/auth/logout', { method: 'POST' })
      forgetUser()
      router.push('/')
      router.refresh()
    }}><Icon name="logout" />Sign out</button>
  )
}
