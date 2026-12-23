import { createHash, timingSafeEqual } from 'node:crypto'
import { getDb } from '@/lib/db'
import { ensurePublishingIndexes } from '@/lib/publishing-db'
import type { WhatsAppQueuedMessage } from '@/lib/whatsapp-events'
import { isAuthorizedWhatsAppSender, verifyWhatsAppSignature } from '@/lib/whatsapp'
import { processWhatsAppQueue } from '@/lib/whatsapp-pipeline'
import { MongoServerError } from 'mongodb'
import { after } from 'next/server'

export const runtime = 'nodejs'
export const maxDuration = 60

const maximumWebhookBytes = 1_000_000

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function safeTokenMatch(expected: string, provided: string) {
  const expectedDigest = createHash('sha256').update(expected).digest()
  const providedDigest = createHash('sha256').update(provided).digest()
  return timingSafeEqual(expectedDigest, providedDigest)
}

export async function GET(request: Request) {
  const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN
  if (!expectedToken) {
    return new Response('Webhook verification is not configured', {
      status: 503,
    })
  }

  const url = new URL(request.url)
  const mode = url.searchParams.get('hub.mode') || ''
  const token = url.searchParams.get('hub.verify_token') || ''
  const challenge = url.searchParams.get('hub.challenge') || ''
  if (
    mode !== 'subscribe' ||
    !token ||
    !challenge ||
    !safeTokenMatch(expectedToken, token)
  ) {
    return new Response('Forbidden', { status: 403 })
  }

  console.info('WhatsApp webhook address verified by Meta')
  return new Response(challenge, {
    status: 200,
    headers: { 'Content-Type': 'text/plain' },
  })
}

export async function POST(request: Request) {
  if (!process.env.WHATSAPP_APP_SECRET) {
    return Response.json(
      { error: 'WhatsApp webhook signature validation is not configured' },
      { status: 503 },
    )
  }

  const contentLength = Number(request.headers.get('content-length') || 0)
  if (contentLength > maximumWebhookBytes) {
    return Response.json({ error: 'Webhook payload is too large' }, { status: 413 })
  }

  let rawBody: string
  try {
    rawBody = await request.text()
  } catch (error) {
    console.error('Unable to read WhatsApp webhook body:', error)
    return Response.json({ error: 'Unable to read webhook payload' }, { status: 400 })
  }
  if (Buffer.byteLength(rawBody, 'utf8') > maximumWebhookBytes) {
    return Response.json({ error: 'Webhook payload is too large' }, { status: 413 })
  }

  const signature = request.headers.get('x-hub-signature-256') || ''
  if (!verifyWhatsAppSignature(rawBody, signature)) {
    console.warn(
      signature
        ? 'WhatsApp webhook rejected: the signature does not match WHATSAPP_APP_SECRET'
        : 'WhatsApp webhook rejected: the request has no signature',
    )
    return Response.json({ error: 'Invalid webhook signature' }, { status: 401 })
  }

  let payload: unknown
  try {
    payload = JSON.parse(rawBody)
  } catch {
    return Response.json({ error: 'Webhook body must be valid JSON' }, { status: 400 })
  }

  if (!isRecord(payload) || !Array.isArray(payload.entry)) {
    return Response.json({ accepted: 0, queued: 0, duplicates: 0 })
  }

  let accepted = 0
  let queued = 0
  let duplicates = 0

  try {
    await ensurePublishingIndexes()
    const collection = (await getDb()).collection<WhatsAppQueuedMessage>(
      'whatsapp_events',
    )

    for (const entry of payload.entry) {
      if (!isRecord(entry) || !Array.isArray(entry.changes)) continue
      for (const change of entry.changes) {
        if (!isRecord(change) || !isRecord(change.value)) continue
        const messages = change.value.messages
        if (!Array.isArray(messages)) continue

        for (const message of messages) {
          if (!isRecord(message)) continue
          accepted += 1
          if (
            typeof message.id !== 'string' ||
            message.id.length > 200 ||
            typeof message.from !== 'string' ||
            !/^\d{6,20}$/.test(message.from)
          ) {
            continue
          }

          let messageType: 'text' | 'image' | 'video'
          let text = ''
          let mediaId: string | undefined
          if (message.type === 'text' && isRecord(message.text)) {
            if (typeof message.text.body !== 'string') continue
            messageType = 'text'
            text = message.text.body.trim().slice(0, 4000)
            if (!text) continue
          } else if (message.type === 'image' && isRecord(message.image)) {
            if (
              typeof message.image.id !== 'string' ||
              message.image.id.length > 200
            ) {
              continue
            }
            messageType = 'image'
            mediaId = message.image.id
            text =
              typeof message.image.caption === 'string'
                ? message.image.caption.trim().slice(0, 4000)
                : ''
          } else if (
            message.type === 'video' &&
            isRecord(message.video) &&
            isAuthorizedWhatsAppSender(message.from)
          ) {
            // An album's only caption can be on its video.
            messageType = 'video'
            text =
              typeof message.video.caption === 'string'
                ? message.video.caption.trim().slice(0, 4000)
                : ''
          } else {
            // Meta sends "unsupported" for files it cannot pass on, such as large videos.
            console.info(`WhatsApp message skipped: type ${String(message.type).slice(0, 40)}`)
            continue
          }

          const receivedAt = new Date()
          const sentSeconds = Number(message.timestamp)
          const queuedMessage: WhatsAppQueuedMessage = {
            _id: message.id,
            sender: message.from,
            messageType,
            text,
            ...(mediaId ? { mediaId } : {}),
            status: 'queued',
            attempts: 0,
            receivedAt,
            sentAt: sentSeconds > 0 ? new Date(sentSeconds * 1000) : receivedAt,
          }

          try {
            await collection.insertOne(queuedMessage)
            queued += 1
          } catch (error) {
            if (error instanceof MongoServerError && error.code === 11000) {
              duplicates += 1
              continue
            }
            throw error
          }
        }
      }
    }

    if (queued > 0) {
      // Reply to customers right away, after WhatsApp has its response. The
      // daily cron only picks up messages that this run could not finish.
      after(async () => {
        try {
          await processWhatsAppQueue(10)
        } catch (error) {
          console.error('WhatsApp queue processing after webhook failed:', error)
        }
      })
    }

    console.info(
      `WhatsApp webhook accepted: ${accepted} messages, ${queued} queued, ${duplicates} duplicates`,
    )
    return Response.json({ accepted, queued, duplicates })
  } catch (error) {
    console.error('Failed to queue WhatsApp webhook messages:', error)
    return Response.json(
      { error: 'Unable to queue WhatsApp messages' },
      { status: 503 },
    )
  }
}
