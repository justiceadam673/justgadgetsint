'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useAuth } from '@/hooks/use-auth'

export function ReviewForm({ productId }: { productId: string }) {
  const { user, loading } = useAuth()
  const router = useRouter()
  const [rating, setRating] = useState(5)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  if (loading) return null
  if (!user) return <p><a href={`/login?next=${encodeURIComponent(`/products`)}`}>Sign in</a> to write a review.</p>

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const r = await fetch(`/api/products/${productId}/reviews`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rating, title, body }) })
    const d = await r.json()
    setMsg({ ok: r.ok, text: r.ok ? 'Thank you for your review!' : d.error })
    if (r.ok) router.refresh()
  }

  return (
    <form className="jg-form" onSubmit={submit}>
      <label>Rating
        <select value={rating} onChange={(e) => setRating(Number(e.target.value))}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} star{n > 1 ? 's' : ''}</option>)}</select>
      </label>
      <label>Title <input value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} /></label>
      <label>Review <textarea required minLength={5} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} /></label>
      <button className="primary-button" type="submit">Submit review</button>
      {msg && <p role="status" className={msg.ok ? 'jg-ok' : 'jg-err'}>{msg.text}</p>}
    </form>
  )
}
