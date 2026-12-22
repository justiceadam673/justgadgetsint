import type { Metadata } from 'next'
import Link from 'next/link'
import { ContactList, LegalPage } from '@/components/layout/legal-page'
import { defaultSettings, getSettings } from '@/lib/settings'
import { getSupportWhatsApp, safely } from '@/lib/store-info'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Privacy Policy | JUSTGadget', description: 'What personal information JUSTGadget collects, why, who receives it, and how to have it deleted.', alternates: { canonical: '/privacy' } }

export default async function PrivacyPage() {
  const [whatsapp, settings] = await Promise.all([getSupportWhatsApp(), safely(getSettings, defaultSettings)])
  return (
    <LegalPage title="Privacy Policy" kicker="Your information" updated="22 December 2026" whatsapp={whatsapp}>
      <p>JUSTGadget is an online gadget store based in Bauchi, Nigeria. This policy explains what personal information we collect when you use our website or message us on WhatsApp, why we need it, who receives it, and the choices you have.</p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Your account:</strong> your name, email address, phone number and password. We store the password only in a scrambled form that we cannot read. We also record when you last signed in.</li>
        <li><strong>Your orders:</strong> your name, email address, phone number and delivery address, any delivery instructions, what you bought, what you paid, and what happened to the order.</li>
        <li><strong>Things you save:</strong> delivery addresses, your wishlist and your cart.</li>
        <li><strong>Reviews:</strong> your rating and comments, shown publicly with your first name.</li>
        <li><strong>WhatsApp messages:</strong> your phone number, the messages you send to our store number and the time you sent them. If you order on WhatsApp, we also ask for your name, email address and delivery address.</li>
        <li><strong>Newsletter:</strong> your email address, if you subscribe.</li>
        <li><strong>Technical information:</strong> your IP address, which we use for a short time to limit repeated requests and prevent abuse. Our hosting company also keeps standard server logs.</li>
      </ul>
      <p>You enter your card or bank details on Paystack&apos;s own payment page. We never see or store them.</p>

      <h2>Why we use it</h2>
      <ul>
        <li><strong>To provide what you ask for:</strong> to run your account, take payment, deliver your order, send order updates and answer your messages.</li>
        <li><strong>Because you agreed:</strong> to send the newsletter. You can withdraw your agreement at any time.</li>
        <li><strong>To protect the store and its customers:</strong> to prevent fraud and abuse, and to fix problems.</li>
        <li><strong>To meet legal duties:</strong> to keep records of sales where the law requires it.</li>
      </ul>
      <p>We do not sell your personal information, and we do not use advertising trackers.</p>

      <h2>Who receives it</h2>
      <p>We share only what each of these needs to do its job:</p>
      <ul>
        <li><strong>Paystack</strong> processes payments. It receives your email address, the amount and your order number, and the payment details you enter on its page.</li>
        <li><strong>Meta (WhatsApp)</strong> carries the messages between you and our store number, including order updates.</li>
        <li><strong>Email services (Google or Resend)</strong> deliver order updates and password reset emails.</li>
        <li><strong>Vercel</strong> hosts our website, and <strong>MongoDB</strong> hosts our database.</li>
        <li><strong>AI services (Vercel, Groq or OpenAI)</strong> help our shopping assistant to answer. They receive your chat messages and, if you are signed in, your first name and a summary of your recent orders. They do not receive your address, phone number or email address unless you type them in the chat.</li>
        <li><strong>Delivery companies</strong> receive the name, phone number and address needed to bring you your order.</li>
      </ul>
      <p>Some of these companies store or process information outside Nigeria. We may also share information when the law requires it.</p>

      <h2>The shopping assistant</h2>
      <p>The assistant on our website is automated. Your conversation is saved in your own browser, not in our database. If you ask for a product that we do not have, your message may be sent to the store owner on WhatsApp so that we know what customers want. Please do not share passwords or payment details in the chat.</p>

      <h2>Cookies and browser storage</h2>
      <p>We use only what the store needs to work: a cookie that keeps you signed in for up to 30 days, a cookie that remembers a guest cart for up to 60 days, and browser storage for your assistant chat and your most recent order.</p>

      <h2>How long we keep it</h2>
      <ul>
        <li>Password reset links expire after 1 hour.</li>
        <li>An unfinished WhatsApp order is deleted after 7 days without activity.</li>
        <li>Carts are deleted after 60 days without changes.</li>
        <li>We keep your account, saved details, reviews, newsletter subscription and WhatsApp messages until you ask us to delete them.</li>
        <li>We keep order and payment records for as long as we need them for accounting, disputes and the law.</li>
      </ul>

      <h2>Your rights</h2>
      <p>Under the Nigeria Data Protection Act 2023, you can ask us for a copy of your information, ask us to correct or delete it, object to how we use it, ask us to limit its use, or withdraw your agreement. See <Link href="/data-deletion">how to delete your data</Link>, or contact us using the details below.</p>
      <p>If you are not happy with our answer, you can complain to the <a href="https://ndpc.gov.ng" target="_blank" rel="noreferrer">Nigeria Data Protection Commission</a>.</p>

      <h2>Children</h2>
      <p>Our store is meant for adults. If you are under 18, please ask a parent or guardian to order for you.</p>

      <h2>Changes to this policy</h2>
      <p>If we change this policy, we will update this page and the date at the top.</p>

      <h2>Contact us</h2>
      <ContactList email={settings.supportEmail} whatsapp={whatsapp} subject="Privacy question" />
    </LegalPage>
  )
}
