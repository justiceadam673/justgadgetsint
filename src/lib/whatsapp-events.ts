import type { Document } from 'mongodb'

export type WhatsAppEventStatus =
  | 'queued'
  | 'processing'
  | 'completed'
  | 'ignored'
  | 'failed'

export interface WhatsAppQueuedMessage extends Document {
  _id: string
  sender: string
  /** Videos are queued only for their caption: products show photos. */
  messageType: 'text' | 'image' | 'video'
  text: string
  mediaId?: string
  status: WhatsAppEventStatus
  attempts: number
  receivedAt: Date
  /** When it was sent, to the second. Webhooks can arrive out of order. */
  sentAt?: Date
  lockedAt?: Date
  processedAt?: Date
  lastError?: string
}
