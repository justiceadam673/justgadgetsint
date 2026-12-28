import type { Metadata } from 'next'
import Link from 'next/link'
import { SiteHeader } from '@/components/layout/site-header'
import { SiteFooter } from '@/components/layout/site-footer'
import { PriceListView } from '@/components/price-list/price-list-view'
import { formatDate } from '@/lib/dates'
import { getPriceList } from '@/lib/price-list-store'
import { getSupportWhatsApp, safely, whatsappLink } from '@/lib/store-info'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: 'Phone & Laptop Price List in Nigeria | JUSTGadget',
  description: 'Current prices in Naira for iPhone, Samsung, Tecno, Infinix, Redmi, Google Pixel and laptops at JUSTGadget, Nigeria.',
  alternates: { canonical: '/price-list' },
}

export default async function PriceListPage() {
  const [list, whatsapp] = await Promise.all([safely(getPriceList, null), getSupportWhatsApp()])
  const help = whatsappLink(whatsapp, 'Hello JUSTGadget, please send me your price list.')
  return (
    <main className="store-page">
      <SiteHeader />
      <section className="product-catalog">
        <header className="page-title">
          <p className="section-kicker">Phones, tablets and laptops</p>
          <h1><span>Price list</span></h1>
        </header>
        {list ? (
          <>
            <p className="price-list-intro">
              {whatsapp ? 'Tap an item to ask for it on WhatsApp. ' : ''}Prices may change, so we confirm the price and availability before you pay.
              {list.updatedAt && ` Updated ${formatDate(list.updatedAt)}.`}
            </p>
            <PriceListView sections={list.sections} whatsapp={whatsapp} />
          </>
        ) : (
          <div className="no-results" role="alert">
            <p>The price list is unavailable right now. Please try again shortly.</p>
            {help ? <a href={help} target="_blank" rel="noreferrer">Ask on WhatsApp</a> : <Link href="/products">Browse all products</Link>}
          </div>
        )}
      </section>
      <SiteFooter whatsapp={whatsapp} />
    </main>
  )
}
