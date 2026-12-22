import { getDb } from '@/lib/db'

const globalForPublishingIndexes = globalThis as typeof globalThis & {
  publishingIndexesPromise?: Promise<void>
}

export async function ensurePublishingIndexes() {
  if (!globalForPublishingIndexes.publishingIndexesPromise) {
    const promise = (async () => {
      const db = await getDb()
      await Promise.all([
        db.collection('products').createIndex(
          { slug: 1 },
          {
            unique: true,
            partialFilterExpression: { slug: { $type: 'string' } },
          },
        ),
        db.collection('products').createIndex({ status: 1, createdAt: -1 }),
        db.collection('products').createIndex({ source: 1, status: 1 }),
        db.collection('products').createIndex(
          { whatsappMessageId: 1 },
          {
            unique: true,
            partialFilterExpression: {
              whatsappMessageId: { $type: 'string' },
            },
          },
        ),
        db.collection('whatsapp_events').createIndex({
          status: 1,
          receivedAt: 1,
        }),
        db.collection('whatsapp_events').createIndex({ sender: 1, status: 1 }),
        db.collection('whatsapp_sessions').createIndex({ updatedAt: -1 }),
      ])
    })()

    globalForPublishingIndexes.publishingIndexesPromise = promise
    void promise.catch(() => {
      if (globalForPublishingIndexes.publishingIndexesPromise === promise) {
        delete globalForPublishingIndexes.publishingIndexesPromise
      }
    })
  }

  await globalForPublishingIndexes.publishingIndexesPromise
}
