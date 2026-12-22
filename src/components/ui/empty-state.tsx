import Link from 'next/link'
import { Icon, type IconName } from '@/components/ui/icon'

export function EmptyState({ icon, title, text, href, action }: { icon: IconName; title: string; text: string; href?: string; action?: string }) {
  return (
    <div className="ui-empty">
      <span className="ui-empty-icon"><Icon name={icon} /></span>
      <h2>{title}</h2>
      <p>{text}</p>
      {href && <Link className="ui-btn ui-btn-primary" href={href}>{action}</Link>}
    </div>
  )
}
