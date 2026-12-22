'use client'

import { useEffect, useState } from 'react'
import type { PublicUser } from '@/types/user'

// Remembered between pages so the signed-in menu does not flicker on every navigation. Always re-checked.
let known: PublicUser | null = null

export function useAuth() {
  const [user, setUser] = useState<PublicUser | null>(known)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let active = true
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((d) => {
        known = d.user
        if (active) setUser(d.user)
      })
      .catch(() => undefined)
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [])
  return { user, loading }
}

export function forgetUser() {
  known = null
}
