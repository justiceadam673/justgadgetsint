'use client'

import Image from 'next/image'
import { AnimatePresence, motion } from 'framer-motion'
import { useState } from 'react'

const products = [
  {
    name: 'iPhone 15 Pro Max',
    storage: '256GB',
    battery: '85%',
    colour: 'Natural Titanium',
    price: '₦830,000',
    image: '/premium-phone.jpg',
    category: 'Premium',
  },
  {
    name: 'iPhone 17 Air',
    storage: '256GB',
    battery: '91%',
    colour: 'White',
    price: '₦1,050,000',
    image: '/new-phone.jpg',
    category: 'New',
  },
]

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="11" cy="11" r="6" />
      <path d="m16 16 4 4" />
    </svg>
  )
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  )
}

export default function Page() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')

  const filteredProducts = products.filter((product) =>
    `${product.name} ${product.storage} ${product.colour}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  )

  return (
    <main>
      <header className="nav-wrap">
        <nav className="navbar" aria-label="Main navigation">
          <a className="brand" href="#" aria-label="JUSTGadget home">
            <span className="brand-mark">
              <Image src="/justgadget-logo.png" alt="" width={44} height={24} />
            </span>
            <span>JUSTGadget</span>
          </a>

          <button
            className="menu-button"
            type="button"
            aria-label="Toggle navigation"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span />
            <span />
          </button>

          <div className={`nav-links ${menuOpen ? 'open' : ''}`}>
            <a href="#shop" onClick={() => setMenuOpen(false)}>Shop</a>
            <a href="#why-us" onClick={() => setMenuOpen(false)}>Why us</a>
            <a href="#support" onClick={() => setMenuOpen(false)}>Support</a>
          </div>

          <div className="nav-actions">
            <button
              className="icon-button"
              type="button"
              aria-label="Search gadgets"
              onClick={() => setSearchOpen((open) => !open)}
            >
              <SearchIcon />
            </button>
            <a className="nav-cta" href="#shop">View deals</a>
          </div>

          <AnimatePresence>
            {searchOpen && (
              <motion.div
                className="search-panel"
                initial={{ opacity: 0, y: -8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.98 }}
              >
                <SearchIcon />
                <input
                  autoFocus
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search iPhone, storage..."
                  aria-label="Search gadgets"
                />
              </motion.div>
            )}
          </AnimatePresence>
        </nav>
      </header>

      <section className="hero" id="shop">
        <div className="hero-copy">
          <motion.div
            className="eyebrow"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <span className="pulse" />
            Verified devices · Bauchi, Nigeria
          </motion.div>
          <motion.h1
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08, duration: 0.65 }}
          >
            Smart gadgets.
            <span> Honest prices.</span>
          </motion.h1>
          <motion.p
            className="hero-lead"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.16, duration: 0.65 }}
          >
            Premium phones, thoroughly tested and clearly graded—so you know exactly what you are buying.
          </motion.p>
          <motion.div
            className="hero-actions"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.24 }}
          >
            <a className="primary-button" href="#deals">
              Shop current deals <ArrowIcon />
            </a>
            <a className="text-button" href="#why-us">How we verify devices</a>
          </motion.div>
          <motion.div
            className="hero-proof"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.45 }}
          >
            <div><strong>10-point</strong><span>device checks</span></div>
            <div><strong>Clear</strong><span>grade & battery</span></div>
            <div><strong>Local</strong><span>pickup support</span></div>
          </motion.div>
        </div>

        <motion.div
          className="hero-visual"
          initial={{ opacity: 0, x: 35, rotate: 1 }}
          animate={{ opacity: 1, x: 0, rotate: 0 }}
          transition={{ delay: 0.12, duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="visual-label">Just arrived</div>
          <Image
            src="/new-phone.jpg"
            alt="Premium iPhone on display"
            fill
            sizes="(max-width: 900px) 94vw, 46vw"
            priority
          />
        </motion.div>
      </section>

      <section className="trust-strip" id="why-us">
        <p>Every device comes with</p>
        <div className="trust-items">
          <span><b>01</b> Full test record</span>
          <span><b>02</b> Honest grading</span>
          <span><b>03</b> IMEI verification</span>
          <span><b>04</b> After-sales support</span>
        </div>
      </section>

      <section className="deals" id="deals">
        <div className="section-heading">
          <div>
            <p className="section-kicker">This week’s offers</p>
            <h2>Featured devices</h2>
          </div>
          <a href="#support">Request a device <ArrowIcon /></a>
        </div>

        <motion.div className="product-grid" layout>
          <AnimatePresence mode="popLayout">
            {filteredProducts.map((product, index) => (
              <motion.article
                layout
                className="product-card"
                key={product.name}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ delay: index * 0.08 }}
                exit={{ opacity: 0, scale: 0.96 }}
              >
                <div className="product-image">
                  <span className="deal-tag">{product.category} deal</span>
                  <Image
                    src={product.image}
                    alt={product.name}
                    fill
                    sizes="(max-width: 700px) 92vw, 48vw"
                  />
                </div>
                <div className="product-info">
                  <div>
                    <p className="product-category">{product.category} collection</p>
                    <h3>{product.name}</h3>
                  </div>
                  <p className="product-price">{product.price}</p>
                </div>
                <div className="spec-row">
                  <span><small>Storage</small>{product.storage}</span>
                  <span><small>Battery health</small>{product.battery}</span>
                  <span><small>Colour</small>{product.colour}</span>
                </div>
                <a
                  className="card-button"
                  href={`https://wa.me/?text=${encodeURIComponent(`Hello JUSTGadget, I'm interested in the ${product.name} for ${product.price}.`)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Enquire on WhatsApp <ArrowIcon />
                </a>
              </motion.article>
            ))}
          </AnimatePresence>
        </motion.div>

        {filteredProducts.length === 0 && (
          <div className="no-results">
            <p>No gadgets match “{query}”.</p>
            <button type="button" onClick={() => setQuery('')}>Clear search</button>
          </div>
        )}
      </section>

      <section className="support" id="support">
        <div>
          <p className="section-kicker">Need a specific gadget?</p>
          <h2>Tell us what you are looking for.</h2>
        </div>
        <a
          className="support-button"
          href="https://wa.me/?text=Hello%20JUSTGadget%2C%20I%20need%20help%20choosing%20a%20phone."
          target="_blank"
          rel="noreferrer"
        >
          Start a conversation <ArrowIcon />
        </a>
      </section>

      <footer>
        <a className="brand footer-brand" href="#">
          <span className="brand-mark">
            <Image src="/justgadget-logo.png" alt="" width={44} height={24} />
          </span>
          <span>JUSTGadget</span>
        </a>
        <p>Tested · Trusted · Transparent</p>
        <a href="/JUSTGadget-Professional-Study-Handout.pdf" target="_blank" rel="noreferrer">
          Study guide
        </a>
        <p>© 2026 JUSTGadget</p>
      </footer>
    </main>
  )
}
