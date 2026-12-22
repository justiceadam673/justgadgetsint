import { createHmac, timingSafeEqual } from 'node:crypto'

const BASE = 'https://api.paystack.co'

/**
 * A pasted key can carry a space or line break. API calls still work, because
 * fetch trims header values, but webhook signatures would never match.
 */
function configuredKey() {
  return process.env.PAYSTACK_SECRET_KEY?.trim() || ''
}

export function isPaystackConfigured() {
  return Boolean(configuredKey())
}

function secret() {
  const key = configuredKey()
  if (!key) throw new Error('PAYSTACK_SECRET_KEY is not configured')
  return key
}

export interface PaystackInitData {
  authorization_url: string
  access_code: string
  reference: string
}

export interface PaystackTransaction {
  id: number
  status: string // success | failed | abandoned | ongoing | pending | reversed
  reference: string
  amount: number // kobo
  currency: string
  gateway_response?: string
  channel?: string
  paid_at?: string | null
  customer?: { email?: string }
  metadata?: Record<string, unknown> | null
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${secret()}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(15_000),
    cache: 'no-store',
  })
  const body = (await response.json().catch(() => null)) as
    | { status?: boolean; message?: string; data?: T }
    | null
  if (!response.ok || !body?.status || body.data === undefined) {
    throw new Error(`Paystack error (${response.status}): ${body?.message || 'unknown error'}`)
  }
  return body.data
}

export function initializeTransaction(input: {
  email: string
  amountKobo: number
  reference: string
  callbackUrl: string
  metadata?: Record<string, unknown>
}) {
  return request<PaystackInitData>('/transaction/initialize', {
    method: 'POST',
    body: JSON.stringify({
      email: input.email,
      amount: input.amountKobo,
      currency: 'NGN',
      reference: input.reference,
      callback_url: input.callbackUrl,
      metadata: input.metadata,
    }),
  })
}

export function verifyTransaction(reference: string) {
  return request<PaystackTransaction>(`/transaction/verify/${encodeURIComponent(reference)}`)
}

/** Paystack signs the raw request body with HMAC-SHA512 using the secret key. */
export function verifyPaystackSignature(rawBody: string, signature: string | null) {
  const key = configuredKey()
  if (!key || !signature || !/^[a-f\d]{128}$/i.test(signature)) return false
  const expected = createHmac('sha512', key).update(rawBody).digest()
  const provided = Buffer.from(signature, 'hex')
  return expected.length === provided.length && timingSafeEqual(expected, provided)
}
