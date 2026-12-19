'use client'

import { useCallback, useEffect, useState } from 'react'
import type { PricedLine } from '@/lib/cart'

export interface CartState {
  lines: PricedLine[]
  itemCount: number
  subtotal: number
  hasIssues: boolean
}

const EVENT = 'justgadget:cart'
const empty: CartState = { lines: [], itemCount: 0, subtotal: 0, hasIssues: false }

async function call(method: string, body?: unknown): Promise<CartState> {
  const response = await fetch('/api/cart', {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Cart update failed')
  return data
}

function broadcast(state: CartState) {
  window.dispatchEvent(new CustomEvent<CartState>(EVENT, { detail: state }))
}

export async function addToCartRequest(productId: string, quantity = 1) {
  const state = await call('POST', { productId, quantity })
  broadcast(state)
  return state
}

/** Cart state is always the server's view; prices are never computed in the browser. */
export function useCart() {
  const [cart, setCart] = useState<CartState>(empty)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    call('GET')
      .then((state) => active && setCart(state))
      .catch(() => undefined)
      .finally(() => active && setLoading(false))
    const onChange = (event: Event) => setCart((event as CustomEvent<CartState>).detail)
    window.addEventListener(EVENT, onChange)
    return () => {
      active = false
      window.removeEventListener(EVENT, onChange)
    }
  }, [])

  const setQuantity = useCallback(async (productId: string, quantity: number) => {
    const state = await call('PATCH', { productId, quantity })
    setCart(state)
    broadcast(state)
  }, [])

  const clear = useCallback(async () => {
    const state = await call('DELETE')
    setCart(state)
    broadcast(state)
  }, [])

  return { cart, loading, setQuantity, clear }
}
