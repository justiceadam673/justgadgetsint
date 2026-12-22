import Image from 'next/image'

interface Props { label: string; photo: string; words: string[]; focus?: string }

/** Full-screen scene that plays as the visitor scrolls (see motion.css). Without scroll animation it is a still banner. */
export function Showcase({ label, photo, words, focus }: Props) {
  return (
    <section className="showcase" aria-label={label}>
      <div className="showcase-stage">
        <div className="showcase-photo"><Image src={photo} alt="" fill sizes="100vw" style={focus ? { objectPosition: focus } : undefined} /></div>
        <div className="showcase-words">{words.map((w) => <p key={w}>{w}</p>)}</div>
      </div>
    </section>
  )
}
