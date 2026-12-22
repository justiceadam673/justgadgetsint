'use client'

import Image from 'next/image'
import Link from 'next/link'
import { formatNaira } from '@/lib/catalog'
import {
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'

type SuggestedProduct = {
  slug: string
  name: string
  price: number | null
  inStock: boolean
}

type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
  requestedProducts?: string[]
  products?: SuggestedProduct[]
  alertStatus?: 'sent' | 'not_configured' | 'failed'
}

type StoredChat = {
  conversationId: string
  messages: ChatMessage[]
  storageError: boolean
}

const storageKey = 'justgadget-assistant-chat-v1'
const quickQuestions = [
  'What gadgets do you have in stock?',
  'Help me choose a phone for my budget',
  'How do I check a used phone’s battery health?',
  'How do ordering and delivery work?',
]

const subscribeToHydration = () => () => {}
const getHydrationSnapshot = () => true
const getServerHydrationSnapshot = () => false

function createId() {
  return globalThis.crypto?.randomUUID?.() ??
    `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function loadStoredChat(): StoredChat {
  const emptyChat = {
    conversationId: '',
    messages: [],
    storageError: false,
  }
  if (typeof window === 'undefined') return emptyChat

  try {
    const saved = localStorage.getItem(storageKey)
    if (!saved) return { ...emptyChat, conversationId: createId() }

    const parsed: unknown = JSON.parse(saved)
    if (
      parsed &&
      typeof parsed === 'object' &&
      'conversationId' in parsed &&
      typeof parsed.conversationId === 'string' &&
      /^[a-zA-Z0-9_-]{1,80}$/.test(parsed.conversationId) &&
      'messages' in parsed &&
      Array.isArray(parsed.messages) &&
      parsed.messages.every(isChatMessage)
    ) {
      return {
        conversationId: parsed.conversationId,
        messages: parsed.messages.slice(-40),
        storageError: false,
      }
    }

    console.warn('Saved assistant conversation was invalid; starting a new chat.')
    return { ...emptyChat, conversationId: createId() }
  } catch (error) {
    console.error('Unable to restore the saved assistant conversation:', error)
    return {
      ...emptyChat,
      conversationId: createId(),
      storageError: true,
    }
  }
}

function isSuggestedProduct(value: unknown): value is SuggestedProduct {
  if (!value || typeof value !== 'object') return false
  const product = value as Record<string, unknown>
  return (
    typeof product.slug === 'string' &&
    typeof product.name === 'string' &&
    (product.price === null || typeof product.price === 'number') &&
    typeof product.inStock === 'boolean'
  )
}

function isChatMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== 'object') return false
  const message = value as Record<string, unknown>
  return (
    typeof message.id === 'string' &&
    (message.role === 'user' || message.role === 'assistant') &&
    typeof message.content === 'string' &&
    (message.requestedProducts === undefined ||
      (Array.isArray(message.requestedProducts) &&
        message.requestedProducts.every(
          (product) => typeof product === 'string',
        ))) &&
    (message.products === undefined ||
      (Array.isArray(message.products) &&
        message.products.every(isSuggestedProduct))) &&
    (message.alertStatus === undefined ||
      message.alertStatus === 'sent' ||
      message.alertStatus === 'not_configured' ||
      message.alertStatus === 'failed')
  )
}

function parseAssistantResponse(value: unknown): {
  reply: string
  missingProducts: string[]
  products: SuggestedProduct[]
  notice: string
  alertStatus?: ChatMessage['alertStatus']
} | null {
  if (!value || typeof value !== 'object') return null
  const result = value as Record<string, unknown>
  if (
    typeof result.reply !== 'string' ||
    !Array.isArray(result.missingProducts)
  ) {
    return null
  }

  return {
    reply: result.reply,
    missingProducts: result.missingProducts.filter(
      (product): product is string => typeof product === 'string',
    ),
    products: Array.isArray(result.products)
      ? result.products.filter(isSuggestedProduct)
      : [],
    notice: typeof result.notice === 'string' ? result.notice : '',
    alertStatus:
      result.alertStatus === 'sent' ||
      result.alertStatus === 'not_configured' ||
      result.alertStatus === 'failed'
        ? result.alertStatus
        : undefined,
  }
}

export default function AssistantChat() {
  const [initialChat] = useState(loadStoredChat)
  const [messages, setMessages] = useState(initialChat.messages)
  const [conversationId] = useState(initialChat.conversationId)
  const [draft, setDraft] = useState('')
  const isReady = useSyncExternalStore(
    subscribeToHydration,
    getHydrationSnapshot,
    getServerHydrationSnapshot,
  )
  const [isSending, setIsSending] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [storageError, setStorageError] = useState(initialChat.storageError)
  const endOfMessagesRef = useRef<HTMLDivElement>(null)

  function persistMessages(nextMessages: ChatMessage[]) {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          conversationId,
          messages: nextMessages.slice(-40),
        }),
      )
      setStorageError(false)
    } catch (error) {
      console.error('Unable to save the assistant conversation:', error)
      setStorageError(true)
    }
  }

  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isSending])

  async function sendMessage(messageText: string) {
    const content = messageText.trim()
    if (!content || isSending || !isReady) return

    const userMessage: ChatMessage = {
      id: createId(),
      role: 'user',
      content,
    }
    const history = messages.slice(-10).map(({ role, content: text }) => ({
      role,
      content: text,
    }))

    const messagesWithUser = [...messages, userMessage].slice(-40)
    setMessages(messagesWithUser)
    persistMessages(messagesWithUser)
    setDraft('')
    setErrorMessage('')
    setIsSending(true)

    try {
      const response = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: content,
          history,
          conversationId,
        }),
      })
      const responseBody: unknown = await response.json().catch(() => null)
      const result = parseAssistantResponse(responseBody)

      if (!response.ok || !result) {
        const error =
          responseBody &&
          typeof responseBody === 'object' &&
          'error' in responseBody &&
          typeof responseBody.error === 'string'
            ? responseBody.error
            : 'The assistant is temporarily unavailable.'
        throw new Error(error)
      }

      const updatedMessages = [
        ...messagesWithUser,
        {
          id: createId(),
          role: 'assistant' as const,
          content: result.reply,
          requestedProducts: result.missingProducts,
          products: result.products,
          alertStatus: result.alertStatus,
        },
      ].slice(-40)
      setMessages(updatedMessages)
      persistMessages(updatedMessages)
      setErrorMessage(result.notice)
    } catch (error) {
      console.error('Assistant chat request failed:', error)
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'The assistant is temporarily unavailable. Please try again.',
      )
    } finally {
      setIsSending(false)
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void sendMessage(draft)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void sendMessage(draft)
    }
  }

  return (
    <main className="assistant-page">
      <section className="assistant-shell" aria-label="JUSTGadget AI assistant">
        <header className="assistant-header">
          <Link className="assistant-back" href="/">
            <span aria-hidden="true">←</span> Back to store
          </Link>
          <div className="assistant-brand">
            <span className="brand-mark">
              <Image
                src="/justgadgets-logo-transparent.png"
                alt=""
                width={40}
                height={24}
                priority
              />
            </span>
            <div>
              <strong>JUSTGadget assistant</strong>
              <span><i /> Here to help you choose</span>
            </div>
          </div>
          <span className="assistant-saved-label">
            {!isReady
              ? 'Loading conversation…'
              : storageError
                ? 'Conversation not saved'
                : 'Conversation saved'}
          </span>
        </header>

        <div className="assistant-intro">
          <p className="assistant-kicker">JUSTGadget · Smart shopping support</p>
          <h1>What gadget can we help you find?</h1>
          <p>
            Ask anything about phones, laptops, gadgets and tech, or about our
            stock, prices, delivery and your orders.
          </p>
        </div>

        <div className="assistant-messages" aria-live="polite">
          <div className="assistant-message assistant-message-bot">
            <span className="assistant-message-label">JUSTGadget assistant</span>
            <p>
              Hi! I can explain and compare gadgets, help fix tech problems,
              and check what we have in stock. What do you need today?
            </p>
          </div>

          {isReady && messages.map((message) => (
            <div
              className={`assistant-message ${
                message.role === 'user'
                  ? 'assistant-message-user'
                  : 'assistant-message-bot'
              }`}
              key={message.id}
            >
              {message.role === 'assistant' && (
                <span className="assistant-message-label">
                  JUSTGadget assistant
                </span>
              )}
              <p>{message.content}</p>
              {message.products && message.products.length > 0 && (
                <div className="assistant-products">
                  {message.products.map((product) => (
                    <Link key={product.slug} href={`/products/${product.slug}`}>
                      <strong>{product.name}</strong>
                      <span>
                        {product.price !== null && formatNaira(product.price)}
                        {product.inStock ? ' · In stock' : ' · Out of stock'}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
              {message.requestedProducts &&
                message.requestedProducts.length > 0 &&
                message.alertStatus !== 'sent' && (
                  <span className="assistant-alert-status">
                    We couldn’t send this request to our team just now. Please
                    try again later.
                  </span>
                )}
              {message.requestedProducts &&
                message.requestedProducts.length > 0 &&
                message.alertStatus === 'sent' && (
                  <span className="assistant-alert-status">
                    Your request has been sent to our team.
                  </span>
                )}
            </div>
          ))}

          {isSending && (
            <div className="assistant-message assistant-message-bot assistant-typing">
              <span className="assistant-message-label">JUSTGadget assistant</span>
              <p>Thinking…</p>
            </div>
          )}
          <div ref={endOfMessagesRef} />
        </div>

        {isReady && messages.length === 0 && (
          <div className="assistant-quick-questions" aria-label="Suggested questions">
            {quickQuestions.map((question) => (
              <button
                key={question}
                type="button"
                disabled={!isReady || isSending}
                onClick={() => void sendMessage(question)}
              >
                {question}
              </button>
            ))}
          </div>
        )}

        {errorMessage && (
          <p className="assistant-error" role="alert">{errorMessage}</p>
        )}

        <form className="assistant-composer" onSubmit={handleSubmit}>
          <label className="visually-hidden" htmlFor="assistant-message">
            Your message
          </label>
          <textarea
            id="assistant-message"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about any gadget, or tell us what you need…"
            maxLength={1500}
            rows={2}
            disabled={!isReady || isSending}
          />
          <button
            type="submit"
            disabled={!isReady || isSending || !draft.trim()}
            aria-label="Send message"
          >
            <span>Send</span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 12h15m-6-6 6 6-6 6" />
            </svg>
          </button>
        </form>
        <p className="assistant-privacy">
          Your chat is saved on this device. Messages may be sent to an AI service to
          generate replies, along with your first name and recent orders if you
          are signed in. Unlisted product requests may also be sent to our
          team on WhatsApp.
          {isReady && storageError && ' This browser could not save the conversation.'}
        </p>
      </section>
    </main>
  )
}
