'use client'

import Image from 'next/image'
import Link from 'next/link'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { formatNaira } from '@/lib/catalog'
import type { ProductResponse } from '@/lib/products'

const heroMessages = [
  'Premium phones, thoroughly tested and clearly graded—so you know exactly what you are buying.',
  'JUSTGadget — trusted devices, honest guidance, confidence in every choice.',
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
  const [heroMessageIndex, setHeroMessageIndex] = useState(0)
  const [heroMessageLength, setHeroMessageLength] = useState(heroMessages[0].length)
  const [isDeletingHeroMessage, setIsDeletingHeroMessage] = useState(false)
  const [showHeroVideo, setShowHeroVideo] = useState(false)
  const [storeProducts, setStoreProducts] = useState<ProductResponse[]>([])
  const [productsLoaded, setProductsLoaded] = useState(false)
  const [productsError, setProductsError] = useState(false)
  const prefersReducedMotion = useReducedMotion()
  const heroVideoRef = useRef<HTMLVideoElement>(null)
  const currentHeroMessage = heroMessages[heroMessageIndex]
  const visibleHeroMessage = currentHeroMessage.slice(0, heroMessageLength)

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/products?sort=newest&limit=4', {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('Unable to load featured products')
        const result: unknown = await response.json()
        if (
          result &&
          typeof result === 'object' &&
          'products' in result &&
          Array.isArray(result.products)
        ) {
          setStoreProducts(result.products as ProductResponse[])
        }
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return
        setProductsError(true)
        console.error('Unable to load featured products:', error)
      })
      .finally(() => {
        if (!controller.signal.aborted) setProductsLoaded(true)
      })
    return () => controller.abort()
  }, [])

  const filteredProducts = storeProducts.filter((product) =>
    `${product.name} ${product.storage} ${product.colour} ${product.brand}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  )

  useEffect(() => {
    if (prefersReducedMotion) return

    let timeoutId: number
    if (
      !isDeletingHeroMessage &&
      heroMessageLength === currentHeroMessage.length
    ) {
      timeoutId = window.setTimeout(() => setIsDeletingHeroMessage(true), 2400)
    } else if (isDeletingHeroMessage && heroMessageLength === 0) {
      timeoutId = window.setTimeout(() => {
        setHeroMessageIndex((index) => (index + 1) % heroMessages.length)
        setIsDeletingHeroMessage(false)
      }, 300)
    } else {
      timeoutId = window.setTimeout(
        () =>
          setHeroMessageLength((length) =>
            length + (isDeletingHeroMessage ? -1 : 1),
          ),
        isDeletingHeroMessage ? 18 : 32,
      )
    }

    return () => window.clearTimeout(timeoutId)
  }, [
    currentHeroMessage,
    heroMessageLength,
    isDeletingHeroMessage,
    prefersReducedMotion,
  ])

  useEffect(() => {
    if (prefersReducedMotion !== false) return

    const video = heroVideoRef.current
    if (!video) return

    let active = true
    const intervalId = window.setInterval(
      () => setShowHeroVideo((visible) => !visible),
      3000,
    )
    void video.play().catch((error: unknown) => {
      if (!active) return
      window.clearInterval(intervalId)
      setShowHeroVideo(false)
      console.warn('Hero video could not play; keeping the still image.', error)
    })

    return () => {
      active = false
      window.clearInterval(intervalId)
      video.pause()
    }
  }, [prefersReducedMotion])

  return (
    <main>
      <header className="nav-wrap">
        <nav className="navbar" aria-label="Main navigation">
          <a className="brand" href="#" aria-label="JUSTGadget home">
            <span className="brand-mark">
              <Image src="/justgadgets-logo-transparent.png" alt="" width={44} height={24} />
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
            <Link href="/products" onClick={() => setMenuOpen(false)}>Products</Link>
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
            <Link className="nav-cta" href="/products">View products</Link>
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
            Verified devices · Nigeria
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
            aria-label={currentHeroMessage}
            aria-live="off"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.16, duration: 0.65 }}
          >
            <span aria-hidden="true">{visibleHeroMessage}</span>
            <span className="typewriter-cursor" aria-hidden="true" />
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
          <div className="visual-label">JUSTGadget · Device spotlight</div>
          <video
            ref={heroVideoRef}
            className="hero-video"
            muted
            loop
            playsInline
            preload="auto"
            poster="/new-phone.jpg"
            aria-hidden="true"
            tabIndex={-1}
          >
            <source src="/hero-phone-spotlight.mp4" type="video/mp4" />
          </video>
          <AnimatePresence initial={false}>
            {!showHeroVideo && (
              <motion.div
                key="hero-still"
                className="hero-image-layer"
                initial={{ opacity: 0, scale: 1.035 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.035 }}
                transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
              >
                <Image
                  src="/new-phone.jpg"
                  alt="A premium phone on display"
                  fill
                  sizes="(max-width: 900px) 94vw, 46vw"
                  priority
                />
              </motion.div>
            )}
          </AnimatePresence>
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
                key={product.id}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ delay: index * 0.08 }}
                exit={{ opacity: 0, scale: 0.96 }}
              >
                <div className="product-image">
                  <span className="deal-tag">{product.category} deal</span>
                  {product.image && (
                    <Image
                      src={product.image}
                      alt={product.name}
                      fill
                      sizes="(max-width: 700px) 92vw, 48vw"
                      unoptimized
                    />
                  )}
                </div>
                <div className="product-info">
                  <div>
                    <p className="product-category">{product.category} collection</p>
                    <h3>{product.name}</h3>
                  </div>
                  <p className="product-price">
                    {product.price === null
                      ? 'Contact us'
                      : formatNaira(product.price)}
                  </p>
                </div>
                <div className="spec-row">
                  <span><small>Storage</small>{product.storage || '—'}</span>
                  <span><small>Battery health</small>{product.battery || '—'}</span>
                  <span><small>Colour</small>{product.colour || '—'}</span>
                </div>
                <Link
                  className="card-button"
                  href={`/products/${encodeURIComponent(product.slug)}`}
                >
                  Enquire Product <ArrowIcon />
                </Link>
              </motion.article>
            ))}
          </AnimatePresence>
        </motion.div>

        {productsLoaded && filteredProducts.length === 0 && (
          <div className="no-results">
            <p>
              {query
                ? `No gadgets match “${query}”.`
                : productsError
                  ? 'Products are temporarily unavailable. Please try again shortly.'
                  : 'No products are currently published.'}
            </p>
            {query && (
              <button type="button" onClick={() => setQuery('')}>Clear search</button>
            )}
            <Link href="/products">Browse all products</Link>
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
          href="/assistant"
        >
          Start a conversation <ArrowIcon />
        </a>
      </section>

      <footer>
        <a className="brand footer-brand" href="#">
          <span className="brand-mark">
            <Image src="/justgadgets-logo-transparent.png" alt="" width={44} height={24} />
          </span>
          <span>JUSTGadget</span>
        </a>
        <p>Tested · Trusted · Transparent</p>
        {/* <a href="/JUSTGadget-Professional-Study-Handout.pdf" target="_blank" rel="noreferrer">
          Study guide
        </a> */}
        <p>© 2026 JUSTGadget</p>
      </footer>
    </main>
  )
}
