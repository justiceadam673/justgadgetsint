/**
 * One place for OpenAI calls. Tries the configured model first, then known-good
 * ones, so a retired or mistyped OPENAI_MODEL does not take a feature down.
 */
const endpoint = 'https://api.openai.com/v1/chat/completions'
const fallbackModels = ['gpt-6-luna', 'gpt-4o-mini']

export type OpenAIFailure =
  | 'not_configured'
  | 'invalid_key'
  | 'no_credit'
  | 'rate_limited'
  | 'request_rejected'
  | 'unavailable'
  | 'bad_response'

export class OpenAIError extends Error {
  constructor(
    public reason: OpenAIFailure,
    message: string,
  ) {
    super(message)
  }
}

export interface OpenAIMessage {
  role: 'system' | 'user' | 'assistant'
  content: string | Record<string, unknown>[]
}

export function modelsToTry(configured = process.env.OPENAI_MODEL) {
  return [...new Set([configured?.trim() || '', ...fallbackModels])].filter(Boolean)
}

/** Newer models think before answering; keep that short so chat stays quick. */
export function isReasoningModel(model: string) {
  return /^(gpt-([5-9]|\d{2,})|o\d)/.test(model) && !model.includes('chat')
}

const noCreditCodes = new Set([
  'credit_balance_exhausted',
  'insufficient_quota',
  'billing_hard_limit_reached',
])

export function classifyFailure(status: number, code: string): OpenAIFailure {
  if (status === 401) return 'invalid_key'
  if (noCreditCodes.has(code)) return 'no_credit'
  if (status === 429) return 'rate_limited'
  if (status >= 500) return 'unavailable'
  return 'request_rejected'
}

/** Sends a chat and returns the parsed JSON object matching `schema`. */
export async function openAIJson({
  messages,
  schemaName,
  schema,
  maxTokens,
  timeoutMs,
}: {
  messages: OpenAIMessage[]
  schemaName: string
  schema: Record<string, unknown>
  maxTokens: number
  timeoutMs: number
}): Promise<unknown> {
  const apiKey = process.env.OPENAI_API_KEY?.trim()
  if (!apiKey) throw new OpenAIError('not_configured', 'Missing OPENAI_API_KEY')

  const signal = AbortSignal.timeout(timeoutMs)
  let lastError = new OpenAIError('unavailable', 'OpenAI was not reached')

  for (const model of modelsToTry()) {
    let response: Response
    let body: unknown
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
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
        signal,
      })
      body = await response.json().catch(() => null)
    } catch (error) {
      throw new OpenAIError('unavailable', `OpenAI request failed: ${String(error)}`)
    }

    if (!response.ok) {
      const detail = (body as { error?: { code?: string; message?: string } } | null)?.error
      const reason = classifyFailure(response.status, detail?.code || '')
      lastError = new OpenAIError(
        reason,
        `OpenAI ${model} returned ${response.status} ${detail?.code || ''}: ${detail?.message || 'no details'}`,
      )
      console.error(lastError.message)
      // Only a rejected request (unknown model, unsupported setting) can succeed on another model.
      if (reason === 'request_rejected') continue
      throw lastError
    }

    const choice = (
      body as { choices?: { finish_reason?: string; message?: { content?: unknown } }[] } | null
    )?.choices?.[0]
    try {
      if (typeof choice?.message?.content !== 'string') throw new Error('no content')
      return JSON.parse(choice.message.content)
    } catch {
      throw new OpenAIError(
        'bad_response',
        `OpenAI ${model} returned no usable answer (finish reason: ${choice?.finish_reason || 'unknown'})`,
      )
    }
  }
  throw lastError
}
