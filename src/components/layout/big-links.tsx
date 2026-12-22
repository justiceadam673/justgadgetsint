import Link from 'next/link'
import { Icon } from '@/components/ui/icon'

interface Props { links: { title: string; note: string; href: string }[] }

/** Oversized list of links that slide in from alternating sides. */
export function BigLinks({ links }: Props) {
  return (
    <ul className="big-links">
      {links.map(({ title, note, href }) => {
        const inside = <><strong>{title}</strong><span>{note}</span><Icon name="arrow" /></>
        return (
          <li key={title}>
            {href.startsWith('/')
              ? <Link href={href}>{inside}</Link>
              : <a href={href} {...(href.startsWith('http') ? { target: '_blank', rel: 'noreferrer' } : {})}>{inside}</a>}
          </li>
        )
      })}
    </ul>
  )
}
