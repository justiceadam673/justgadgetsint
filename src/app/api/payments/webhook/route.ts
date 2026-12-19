import { verifyPaystackSignature } from '@/lib/paystack'
import { handlePaystackEvent } from '@/lib/payments'

export const runtime = 'nodejs'

const MAX_BYTES = 200_000

export async function POST(request: Request) {
  const rawBody = await request.text()
  if (Buffer.byteLength(rawBody, 'utf8') > MAX_BYTES) {
    return Response.json({ error: 'Payload too large' }, { status: 413 })
  }
  if (!verifyPaystackSignature(rawBody, request.headers.get('x-paystack-signature'))) {
    return Response.json({ error: 'Invalid signature' }, { status: 401 })
  }
  let event: { event?: string; data?: { id?: number; reference?: string } }
  try {
    event = JSON.parse(rawBody)
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 })
  }
  try {
    const result = await handlePaystackEvent(event)
    return Response.json({ received: true, duplicate: result.duplicate })
  } catch (error) {
    console.error('Paystack webhook processing failed:', error)
    // Non-2xx makes Paystack retry later; our handling is idempotent.
    return Response.json({ error: 'Processing failed' }, { status: 500 })
  }
}
