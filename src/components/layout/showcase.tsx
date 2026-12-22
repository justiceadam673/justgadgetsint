import Image from 'next/image'

/** Full-screen scene that plays as the visitor scrolls (see motion.css). Without scroll animation it is a still banner. */
export function Showcase() {
  return (
    <section className="showcase" aria-label="How we sell">
      <div className="showcase-stage">
        <div className="showcase-photo"><Image src="/premium-phone.jpg" alt="" fill sizes="100vw" /></div>
        <div className="showcase-words">
          <p>Tested.</p>
          <p>Graded.</p>
          <p>Yours.</p>
        </div>
      </div>
    </section>
  )
}
