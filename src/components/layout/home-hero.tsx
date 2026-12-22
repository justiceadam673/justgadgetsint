'use client'

import Image from 'next/image'
import Link from 'next/link'
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'

const heroMessages = [
  'Premium phones, thoroughly tested and clearly graded—so you know exactly what you are buying.',
  'JUSTGadget — trusted devices, honest guidance, confidence in every choice.',
]

function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  )
}


export function HomeHero() {
  const [heroMessageIndex, setHeroMessageIndex] = useState(0)
  const [heroMessageLength, setHeroMessageLength] = useState(heroMessages[0].length)
  const [isDeletingHeroMessage, setIsDeletingHeroMessage] = useState(false)
  const [showHeroVideo, setShowHeroVideo] = useState(false)
  const prefersReducedMotion = useReducedMotion()
  const heroVideoRef = useRef<HTMLVideoElement>(null)
  const currentHeroMessage = heroMessages[heroMessageIndex]
  const visibleHeroMessage = currentHeroMessage.slice(0, heroMessageLength)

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
    <MotionConfig reducedMotion="user">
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
          <h1 aria-label="Smart gadgets. Honest prices.">
            {[['Smart', false], ['gadgets.', false], ['Honest', true], ['prices.', true]].map(([word, red], i) => (
              <span key={String(word)} className={red ? 'hero-word hero-word-red' : 'hero-word'} aria-hidden="true">
                <motion.span
                  initial={{ y: '115%', rotate: 7 }}
                  animate={{ y: 0, rotate: 0 }}
                  transition={{ delay: 0.12 + i * 0.1, duration: 0.95, ease: [0.16, 1, 0.3, 1] }}
                >{word}</motion.span>
              </span>
            ))}
          </h1>
          <motion.p
            className="hero-lead"
            aria-label={currentHeroMessage}
            aria-live="off"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6, duration: 0.65 }}
          >
            <span aria-hidden="true">{visibleHeroMessage}</span>
            <span className="typewriter-cursor" aria-hidden="true" />
          </motion.p>
          <motion.div
            className="hero-actions"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.72 }}
          >
            <Link className="primary-button" href="/products">
              Shop now <ArrowIcon />
            </Link>
            <a className="text-button" href="#why-us">Why shop with us</a>
          </motion.div>
          <motion.div
            className="hero-proof"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.9 }}
          >
            <div><strong>10-point</strong><span>device checks</span></div>
            <div><strong>Clear</strong><span>grade & battery</span></div>
            <div><strong>Local</strong><span>pickup support</span></div>
          </motion.div>
        </div>

        <motion.div
          className="hero-visual"
          initial={{ clipPath: 'inset(100% 0% 0% 0% round 34px)' }}
          animate={{ clipPath: 'inset(0% 0% 0% 0% round 34px)' }}
          transition={{ delay: 0.2, duration: 1.15, ease: [0.76, 0, 0.24, 1] }}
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

    </MotionConfig>
  )
}
