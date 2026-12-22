'use client'

import { useEffect, useRef } from 'react'

/** On phones the side menu becomes a swipeable row: keep the current page's tab visible in it. */
export function useCurrentInView(path: string) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const nav = ref.current
    const tab = nav?.querySelector<HTMLElement>('[aria-current="page"]')
    if (nav && tab) nav.scrollLeft = tab.offsetLeft - nav.offsetLeft - (nav.clientWidth - tab.offsetWidth) / 2
  }, [path])
  return ref
}
