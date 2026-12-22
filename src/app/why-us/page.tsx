import type { Metadata } from 'next'
import { Deck } from '@/components/layout/deck'
import { Showcase } from '@/components/layout/showcase'
import { SiteHeader } from '@/components/layout/site-header'
import { SiteFooter } from '@/components/layout/site-footer'

export const metadata: Metadata = { title: 'Why Us | JUSTGadget', description: 'How JUSTGadget tests, grades and supports every device.', alternates: { canonical: '/why-us' } }

export default function WhyUsPage() {
  return (
    <main className="store-page">
      <SiteHeader />
      <header className="page-title"><p className="section-kicker">Why JUSTGadget</p><h1><span>Tested gadgets.</span> <span>Honest prices.</span></h1></header>
      <Showcase label="How we work" photo="/new-phone.jpg" focus="40% 40%" words={['Checked.', 'Described.', 'Supported.']} />
      <section className="jg-why">
        <div className="section-heading"><h2>What you get with every device</h2></div>
        <Deck cards={[
          { title: 'Full test record', text: 'Each device is checked before listing and the condition is described plainly.' },
          { title: 'Honest grading', text: 'We show grade, storage and battery health so you know what you are buying.' },
          { title: 'IMEI verification', text: 'Phones are checked so you are not buying a blocked or mismatched device.' },
          { title: 'After-sales support', text: 'Reach us on WhatsApp or through the assistant whenever you need help.' },
          { title: 'Secure checkout', text: 'Payments run through Paystack. Orders are only confirmed after the payment is verified with Paystack.' },
          { title: 'Confirmed on both sides', text: 'We confirm when your order ships, and you confirm when it reaches you.' },
        ]} />
      </section>
      <SiteFooter />
    </main>
  )
}
