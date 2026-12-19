'use client'

import { useCallback, useEffect, useState } from 'react'

interface State<T> {
  url: string | null
  data: T | null
  error: string
}

/** Fetches an admin API endpoint; surfaces 401/403 as an explicit sign-in hint. */
export function useAdminData<T>(url: string | null) {
  const [state, setState] = useState<State<T>>({ url: null, data: null, error: '' })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!url) return
    let active = true
    fetch(url, { cache: 'no-store' })
      .then(async (r) => {
        const d = await r.json()
        if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'Please sign in as an administrator.' : d.error || 'Request failed')
        return d as T
      })
      .then((data) => active && setState({ url, data, error: '' }))
      .catch((e) => active && setState((s) => ({ url, data: s.data, error: e instanceof Error ? e.message : 'Request failed' })))
    return () => {
      active = false
    }
  }, [url, tick])

  const reload = useCallback(async () => setTick((t) => t + 1), [])
  return { data: state.data, error: state.error, loading: state.url !== url, reload }
}

export async function adminRequest(url: string, method: string, body?: unknown) {
  const r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error || 'Request failed')
  return d
}
