import { ViewTransition } from 'react'

/** Remounts on navigation, so every page change plays the "panel" transition from motion.css. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <ViewTransition enter="panel" exit="panel" default="none"><div className="route-view">{children}</div></ViewTransition>
}
