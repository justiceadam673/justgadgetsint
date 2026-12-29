export type Intent =
  | { type: 'help' }
  | { type: 'cart' }
  | { type: 'checkout' }
  | { type: 'confirm' }
  | { type: 'cancel' }
  | { type: 'add'; index: number; quantity: number }
  | { type: 'remove'; index: number }
  | { type: 'search'; query: string }

/** Deterministic command parsing: money-affecting actions never depend on an AI guess. */
export function parseIntent(raw: string): Intent {
  const text = raw.trim().toLowerCase().replace(/\s+/g, ' ')
  if (/^(hi|hello|hey|menu|help|start|\?|((hi|hello|hey),? )?good (day|morning|afternoon|evening))[.!]*$/.test(text)) return { type: 'help' }
  if (/^(cart|basket|my cart)$/.test(text)) return { type: 'cart' }
  if (/^(checkout|order|buy|buy now|place order)$/.test(text)) return { type: 'checkout' }
  if (/^(confirm|yes confirm|confirm order)$/.test(text)) return { type: 'confirm' }
  if (/^(cancel|reset|clear|stop)$/.test(text)) return { type: 'cancel' }
  const add = text.match(/^(?:add|buy|order)\s+(\d{1,2})(?:\s*(?:x|qty|quantity)?\s*(\d{1,2}))?$/)
  if (add) return { type: 'add', index: Number(add[1]), quantity: Math.min(Number(add[2] || 1), 5) }
  const remove = text.match(/^remove\s+(\d{1,2})$/)
  if (remove) return { type: 'remove', index: Number(remove[1]) }
  return { type: 'search', query: text.slice(0, 80) }
}

/** The words our data deletion page tells customers to send. */
export function isDataDeletionRequest(raw: string) {
  return /^(please )?(delete|remove|erase) (all )?my (personal )?(data|information|info|account)( please)?[.!]*$/i.test(raw.trim().replace(/\s+/g, ' '))
}

const STOP_WORDS = new Set(['do', 'you', 'have', 'any', 'the', 'a', 'an', 'i', 'want', 'need', 'looking', 'for', 'is', 'are', 'there', 'price', 'of', 'how', 'much', 'show', 'me', 'please', 'available', 'in', 'stock', 'got', 'buy', 'get', 'it', 'its', 'this', 'sell', 'cost', 'hi', 'hello', 'good', 'morning', 'afternoon', 'evening', 'justgadget', 'abeg', 'nawa', 'ne'])

export function searchTerms(query: string) {
  return query
    .toLowerCase()
    .replace(/[^a-z0-9\s+]/g, ' ')
    .split(' ')
    .filter((w) => w && !STOP_WORDS.has(w))
    .join(' ')
}
