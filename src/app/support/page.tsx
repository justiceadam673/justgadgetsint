import type { Metadata } from 'next'
import { BigLinks } from '@/components/layout/big-links'
import { SiteHeader } from '@/components/layout/site-header'
import { SiteFooter } from '@/components/layout/site-footer'
import { getSupportWhatsApp, whatsappLink } from '@/lib/store-info'
import { getSettings } from '@/lib/settings'
import { safely } from '@/lib/store-info'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Support | JUSTGadget', description: 'Get help with orders, payments and gadgets.', alternates: { canonical: '/support' } }

export default async function SupportPage() {
  const whatsapp = await getSupportWhatsApp()
  const settings = await safely(getSettings, null)
  const link = whatsappLink(whatsapp, 'Hello JUSTGadget, I need help.')
  return (
    <main className="store-page">
      <SiteHeader />
      <header className="page-title"><p className="section-kicker">We are here to help</p><h1><span>Support</span></h1></header>
      <section className="deals support-links">
        <BigLinks links={[
          ...(link ? [{ title: 'WhatsApp', note: 'Ask about a product, availability or an order.', href: link }] : []),
          { title: 'Ask AI', note: 'Describe what you need and get matched with products in stock.', href: '/assistant' },
          { title: 'Your orders', note: 'See your orders, and confirm when one reaches you.', href: '/account/orders' },
          ...(settings?.supportEmail ? [{ title: 'Email', note: settings.supportEmail, href: `mailto:${settings.supportEmail}` }] : []),
        ]} />
      </section>
      <SiteFooter whatsapp={whatsapp} />
    </main>
  )
}
