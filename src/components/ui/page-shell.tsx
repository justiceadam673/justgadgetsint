import { SiteHeader } from '@/components/layout/site-header'
import { SiteFooter } from '@/components/layout/site-footer'

export function PageShell({ title, kicker, children, narrow }: { title: string; kicker?: string; children: React.ReactNode; narrow?: boolean }) {
  return (
    <main className="store-page">
      <SiteHeader />
      <section className={`jg-page ${narrow ? 'jg-narrow' : ''}`}>
        {kicker && <p className="section-kicker">{kicker}</p>}
        <h1>{title}</h1>
        {children}
      </section>
      <SiteFooter />
    </main>
  )
}
