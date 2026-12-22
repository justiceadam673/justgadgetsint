import { SiteFooter } from '@/components/layout/site-footer'
import { SiteHeader } from '@/components/layout/site-header'

export function LegalPage({ title, kicker, updated, whatsapp, children }: {
  title: string
  kicker: string
  updated: string
  whatsapp: string
  children: React.ReactNode
}) {
  return (
    <main className="store-page">
      <SiteHeader />
      <header className="page-title legal-title"><p className="section-kicker">{kicker}</p><h1>{title}</h1></header>
      <article className="legal">
        <p className="legal-updated">Last updated: {updated}</p>
        {children}
      </article>
      <SiteFooter whatsapp={whatsapp} />
    </main>
  )
}

/** The store's own contact details, as set by the administrator. */
export function ContactList({ email, whatsapp, subject }: { email: string; whatsapp: string; subject: string }) {
  return (
    <ul>
      {email && <li>Email: <a href={`mailto:${email}?subject=${encodeURIComponent(subject)}`}>{email}</a></li>}
      {whatsapp && <li>WhatsApp: <a href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(subject)}`} target="_blank" rel="noreferrer">+{whatsapp}</a></li>}
    </ul>
  )
}
