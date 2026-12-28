import Image from 'next/image'
import Link from 'next/link'

export function SiteFooter({ whatsapp }: { whatsapp?: string }) {
  return (
    <footer className="jg-footer">
      <div className="jg-footer-grid">
        <div>
          <Link className="brand footer-brand" href="/">
            <span className="brand-mark"><Image src="/justgadgets-logo-transparent.png" alt="" width={44} height={24} /></span>
            <span>JUSTGadget</span>
          </Link>
          <p>Tested · Trusted · Transparent</p>
        </div>
        <div>
          <h3>Shop</h3>
          <Link href="/products">All products</Link>
          <Link href="/price-list">Price list</Link>
          <Link href="/deals">Deals</Link>
          <Link href="/cart">Cart</Link>
        </div>
        <div>
          <h3>Account</h3>
          <Link href="/account">My account</Link>
          <Link href="/account/orders">My orders</Link>
          <Link href="/account/wishlist">Wishlist</Link>
        </div>
        <div>
          <h3>Help</h3>
          <Link href="/support">Support</Link>
          <Link href="/assistant">Shopping assistant</Link>
          {whatsapp && <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noreferrer">WhatsApp us</a>}
          <Link href="/privacy">Privacy policy</Link>
          <Link href="/data-deletion">Delete your data</Link>
        </div>
      </div>
      <p className="footer-word" aria-hidden="true">{[...'JUSTGadget'].map((letter, i) => <span key={i} style={{ '--i': i } as React.CSSProperties}>{letter}</span>)}</p>
      <p className="jg-copy">© {new Date().getFullYear()} JUSTGadget. Secure payments by Paystack.</p>
    </footer>
  )
}
