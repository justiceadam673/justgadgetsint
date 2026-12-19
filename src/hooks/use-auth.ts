'use client'

import { useEffect, useState } from 'react'
import type { PublicUser } from '@/types/user'

export function useAuth() {
  const [user, setUser] = useState<PublicUser | null>(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let active = true
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((d) => active && setUser(d.user))
      .catch(() => undefined)
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [])
  return { user, loading }
}
