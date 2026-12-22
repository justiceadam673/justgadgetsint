import { getVercelOidcToken } from '@vercel/oidc'

/**
 * One place for AI calls. Free services come first, then OpenAI if it has
 * credit. All of them speak the same chat-completions format.
 */
export type AIProvider = 'vercel' | 'groq' | 'openai'

export type AIFailure =
  | 'not_configured'
  | 'invalid_key'
  | 'needs_card'
  | 'no_credit'
  | 'rate_limited'
  | 'request_rejected'
  | 'unavailable'
  | 'bad_response'

export interface AIMessage {
  role: 'system' | 'user' | 'assistant'
  content: string | Record<string, unknown>[]
}

interface Provider {
  id: AIProvider
  endpoint: string
  getKey: () => Promise<string>
  models: () => { id: string; readsImages: boolean }[]
}

const providers: Provider[] = [
  {
    id: 'vercel',
    endpoint: 'https://ai-gateway.vercel.sh/v1/chat/completions',
    // Vercel signs each deployment in by itself, so there is no key to manage.
    getKey: async () =>
      process.env.AI_GATEWAY_API_KEY || (process.env.VERCEL ? await getVercelOidcToken() : ''),
    models: () => [
      { id: 'openai/gpt-6-luna', readsImages: true },
      { id: 'openai/gpt-oss-120b', readsImages: false },
    ],
  },
  {
    id: 'groq',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    getKey: async () => process.env.GROQ_API_KEY?.trim() || '',
    // Each model has its own daily allowance.
    models: () => [
      { id: 'openai/gpt-oss-120b', readsImages: false },
      { id: 'openai/gpt-oss-20b', readsImages: false },
    ],
  },
  {
    id: 'openai',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    getKey: async () => process.env.OPENAI_API_KEY?.trim() || '',
    models: () =>
      [...new Set([process.env.OPENAI_MODEL?.trim() || '', 'gpt-6-luna', 'gpt-4o-mini'])]
        .filter(Boolean)
        .map((id) => ({ id, readsImages: true })),
  },
]

export class AIError extends Error {
  constructor(public failures: { provider: AIProvider; reason: AIFailure }[]) {
    super(`No AI service answered: ${failures.map((f) => `${f.provider} ${f.reason}`).join(', ')}`)
  }
}

/** These affect the whole account, so other models of the same service fail too. */
const accountFailures = new Set<AIFailure>(['not_configured', 'invalid_key', 'needs_card', 'no_credit'])

/** Remembers account failures briefly so shoppers don't wait for a service known to be off. */
const pauseMs = 5 * 60_000
const paused = new Map<AIProvider, { until: number; reason: AIFailure }>()
export function clearPausedProviders() {
  paused.clear()
}

/** Newer models think before answering; keep that short so chat stays quick. */
export function isReasoningModel(model: string) {
  const name = model.split('/').at(-1) ?? ''
  return /^(gpt-([5-9]|\d{2,}|oss)|o\d)/.test(name) && !name.includes('chat')
}

export function classifyFailure(status: number, code: string): AIFailure {
  if (status === 401) return 'invalid_key'
  if (code === 'customer_verification_required') return 'needs_card'
  if (
    status === 402 ||
    ['credit_balance_exhausted', 'insufficient_quota', 'billing_hard_limit_reached'].includes(code)
  ) {
    return 'no_credit'
  }
  if (status === 429) return 'rate_limited'
  if (status >= 500) return 'unavailable'
  return 'request_rejected'
}

/** Sends a chat and returns the parsed JSON object matching `schema`. */
export async function aiJson({
  messages,
  schemaName,
  schema,
  maxTokens,
  timeoutMs,
}: {
  messages: AIMessage[]
  schemaName: string
  schema: Record<string, unknown>
  maxTokens: number
  timeoutMs: number
}): Promise<unknown> {
  const deadline = Date.now() + timeoutMs
  const hasImages = messages.some(
    ({ content }) => Array.isArray(content) && content.some((part) => part.type === 'image_url'),
  )
  const failures: AIError['failures'] = []

  async function ask(provider: Provider, key: string, model: string) {
    try {
      const response = await fetch(provider.endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages,
          max_completion_tokens: maxTokens,
          ...(isReasoningModel(model) ? { reasoning_effort: 'low' } : {}),
          response_format: {
            type: 'json_schema',
            json_schema: { name: schemaName, strict: true, schema },
          },
        }),
        signal: AbortSignal.timeout(Math.max(1, deadline - Date.now())),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok) {
        const detail = (
          body as { error?: { code?: string; type?: string; message?: string } } | null
        )?.error
        const reason = classifyFailure(response.status, detail?.code || detail?.type || '')
        const failure = [detail?.code, detail?.type, detail?.message].filter(Boolean).join(' ')
        console.error(`AI ${provider.id} ${model} returned ${response.status} (${reason}): ${failure}`)
        return { reason }
      }
      const choice = (body as { choices?: { message?: { content?: unknown } }[] } | null)?.choices?.[0]
      try {
        return { answer: JSON.parse(String(choice?.message?.content)) as unknown }
      } catch {
        console.error(`AI ${provider.id} ${model} returned no usable answer`)
        return { reason: 'bad_response' as const }
      }
    } catch (error) {
      console.error(`AI ${provider.id} ${model} request failed: ${String(error)}`)
      return { reason: 'unavailable' as const }
    }
  }

  for (const provider of providers) {
    const pause = paused.get(provider.id)
    if (pause && pause.until > Date.now()) {
      failures.push({ provider: provider.id, reason: pause.reason })
      continue
    }
    const key = await provider.getKey().catch(() => '')
    let reason: AIFailure = key ? 'request_rejected' : 'not_configured'
    if (key) {
      for (const model of provider.models()) {
        if (hasImages && !model.readsImages) continue
        if (Date.now() >= deadline) {
          reason = 'unavailable'
          break
        }
        const result = await ask(provider, key, model.id)
        if ('answer' in result) return result.answer
        reason = result.reason
        if (accountFailures.has(reason)) {
          paused.set(provider.id, { until: Date.now() + pauseMs, reason })
          break
        }
      }
    }
    failures.push({ provider: provider.id, reason })
  }
  throw new AIError(failures)
}
