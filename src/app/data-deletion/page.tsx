import type { Metadata } from 'next'
import Link from 'next/link'
import { ContactList, LegalPage } from '@/components/layout/legal-page'
import { defaultSettings, getSettings } from '@/lib/settings'
import { getSupportWhatsApp, safely } from '@/lib/store-info'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Delete your data | JUSTGadget', description: 'How to ask JUSTGadget to delete your account, WhatsApp messages and other personal information.', alternates: { canonical: '/data-deletion' } }

export default async function DataDeletionPage() {
  const [whatsapp, settings] = await Promise.all([getSupportWhatsApp(), safely(getSettings, defaultSettings)])
  return (
    <LegalPage title="Delete your data" kicker="Your information" updated="22 December 2026" whatsapp={whatsapp}>
      <p>You can ask JUSTGadget to delete the personal information we hold about you, including your WhatsApp messages to us. It is free, and you do not need an account.</p>

      <h2>How to ask</h2>
      <ol>
        <li>
          Send us a message that says &ldquo;Delete my data&rdquo;:
          <ContactList email={settings.supportEmail} whatsapp={whatsapp} subject="Delete my data" />
        </li>
        <li>Write from the email address or WhatsApp number you used with us, so that we can find your information and know the request is yours. If you used both, tell us the other one too.</li>
        <li>Say if you want everything deleted, or only one part, such as your WhatsApp messages or your newsletter subscription.</li>
      </ol>
      <p>We may ask a question to confirm that it is you. We will reply when the deletion is done.</p>

      <h2>What we delete</h2>
      <ul>
        <li>Your account, saved addresses, wishlist and cart</li>
        <li>The WhatsApp messages you sent us, and any unfinished WhatsApp order</li>
        <li>Your reviews</li>
        <li>Your newsletter subscription</li>
      </ul>

      <h2>What we may need to keep</h2>
      <p>If you bought something, we may keep the order and payment record for accounting, disputes or the law. We will tell you if this applies to you.</p>
      <p>Paystack and WhatsApp keep their own records. To delete those, contact them directly.</p>

      <h2>What you can remove yourself</h2>
      <ul>
        <li><strong>Addresses and wishlist:</strong> remove them in <Link href="/account">your account</Link>.</li>
        <li><strong>Assistant chat:</strong> it is saved only in your browser. Clear this site&apos;s data in your browser settings to remove it.</li>
        <li><strong>An unfinished WhatsApp order:</strong> send CANCEL in the chat.</li>
      </ul>

      <p>Read our <Link href="/privacy">Privacy Policy</Link> to see what we collect and why.</p>
    </LegalPage>
  )
}
