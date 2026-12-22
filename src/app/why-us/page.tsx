import type { Metadata } from 'next'
import { SiteHeader } from '@/components/layout/site-header'
import { SiteFooter } from '@/components/layout/site-footer'

export const metadata: Metadata = { title: 'Why Us | JUSTGadget', description: 'How JUSTGadget tests, grades and supports every device.', alternates: { canonical: '/why-us' } }

export default function WhyUsPage() {
  return (
    <main className="store-page">
      <SiteHeader />
      <section className="jg-why">
        <div className="section-heading"><div><p className="section-kicker">Why JUSTGadget</p><h1>Tested gadgets. Honest prices.</h1></div></div>
        <div className="jg-why-grid">
          <div><h3>Full test record</h3><p>Each device is checked before listing and the condition is described plainly.</p></div>
          <div><h3>Honest grading</h3><p>We show grade, storage and battery health so you know what you are buying.</p></div>
          <div><h3>IMEI verification</h3><p>Phones are checked so you are not buying a blocked or mismatched device.</p></div>
          <div><h3>After-sales support</h3><p>Reach us on WhatsApp or through the assistant whenever you need help.</p></div>
          <div><h3>Secure checkout</h3><p>Payments run through Paystack. Orders are only confirmed after the payment is verified with Paystack.</p></div>
          <div><h3>Confirmed on both sides</h3><p>We confirm when your order ships, and you confirm when it reaches you.</p></div>
        </div>
      </section>
      <SiteFooter />
    </main>
  )
}
