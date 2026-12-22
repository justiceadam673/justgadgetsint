'use client'

/** Leans its content towards the pointer. Purely decorative; touch and reduced-motion users see it flat. */
export function Tilt({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  function move(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== 'mouse') return
    const box = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--tx', String((e.clientX - box.left) / box.width - 0.5))
    e.currentTarget.style.setProperty('--ty', String((e.clientY - box.top) / box.height - 0.5))
  }
  function reset(e: React.PointerEvent<HTMLDivElement>) {
    e.currentTarget.style.setProperty('--tx', '0')
    e.currentTarget.style.setProperty('--ty', '0')
  }
  return <div className={`tilt ${className}`} onPointerMove={move} onPointerLeave={reset}>{children}</div>
}
