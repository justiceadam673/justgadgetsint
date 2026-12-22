import type { Metadata } from 'next'
import Link from 'next/link'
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
      <section className="jg-why">
        <div className="section-heading"><div><p className="section-kicker">We are here to help</p><h1>Support</h1></div></div>
        <div className="jg-why-grid">
          {link && <div><h3>WhatsApp</h3><p>Ask about a product, availability or an order.</p><a className="primary-button" href={link} target="_blank" rel="noreferrer">Chat with us</a></div>}
          <div><h3>Shopping assistant</h3><p>Describe what you need and get matched with products in stock.</p><Link className="primary-button" href="/assistant">Open assistant</Link></div>
          <div><h3>Your orders</h3><p>See your orders, and confirm when one reaches you.</p><Link className="primary-button" href="/account/orders">View orders</Link></div>
          {settings?.supportEmail && <div><h3>Email</h3><p><a href={`mailto:${settings.supportEmail}`}>{settings.supportEmail}</a></p></div>}
        </div>
      </section>
      <SiteFooter whatsapp={whatsapp} />
    </main>
  )
}
