import type { Collection, Document } from 'mongodb'
import { getDb } from '@/lib/db'
import { ensurePublishingIndexes } from '@/lib/publishing-db'

const globalForIndexes = globalThis as typeof globalThis & {
  commerceIndexesPromise?: Promise<void>
}

/** Creates every index the commerce platform relies on (idempotent). */
export async function ensureCommerceIndexes() {
  if (!globalForIndexes.commerceIndexesPromise) {
    const promise = (async () => {
      await ensurePublishingIndexes()
      const db = await getDb()
      await Promise.all([
        db.collection('users').createIndex({ email: 1 }, { unique: true }),
        db.collection('users').createIndex({ phone: 1 }),
        db.collection('users').createIndex({ createdAt: -1 }),
        db.collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
        db.collection('sessions').createIndex({ userId: 1 }),
        db.collection('password_resets').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
        db.collection('admin_password_resets').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
        db.collection('orders').createIndex({ orderNumber: 1 }, { unique: true }),
        db.collection('orders').createIndex(
          { idempotencyKey: 1 },
          { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } },
        ),
        db.collection('orders').createIndex({ userId: 1, createdAt: -1 }),
        db.collection('orders').createIndex({ status: 1, createdAt: -1 }),
        db.collection('orders').createIndex({ paymentStatus: 1, createdAt: -1 }),
        db.collection('orders').createIndex({ paymentReference: 1 }, { sparse: true }),
        db.collection('orders').createIndex({ receiptToken: 1 }, { sparse: true }),
        db.collection('orders').createIndex({ stockState: 1, reservationExpiresAt: 1 }),
        db.collection('payments').createIndex({ reference: 1 }, { unique: true }),
        db.collection('payments').createIndex({ orderId: 1 }),
        db.collection('payment_events').createIndex({ eventKey: 1 }, { unique: true }),
        db.collection('carts').createIndex({ ownerKey: 1 }, { unique: true }),
        db.collection('carts').createIndex({ updatedAt: 1 }, { expireAfterSeconds: 60 * 86_400 }),
        db.collection('addresses').createIndex({ userId: 1 }),
        db.collection('wishlists').createIndex({ userId: 1 }, { unique: true }),
        db.collection('categories').createIndex({ slug: 1 }, { unique: true }),
        db.collection('reviews').createIndex({ productId: 1, createdAt: -1 }),
        db.collection('reviews').createIndex({ productId: 1, userId: 1 }, { unique: true }),
        db.collection('notifications').createIndex({ orderId: 1, createdAt: -1 }),
        db.collection('notifications').createIndex(
          { dedupeKey: 1 },
          { unique: true, partialFilterExpression: { dedupeKey: { $type: 'string' } } },
        ),
        db.collection('inventory_transactions').createIndex({ productId: 1, createdAt: -1 }),
        db.collection('inventory_transactions').createIndex({ key: 1 }, { unique: true }),
        db.collection('newsletter').createIndex({ email: 1 }, { unique: true }),
        db.collection('settings').createIndex({ key: 1 }, { unique: true }),
        db.collection('whatsapp_customer_sessions').createIndex({ updatedAt: 1 }, { expireAfterSeconds: 7 * 86_400 }),
        db.collection('products').createIndex({ isFeatured: 1, status: 1 }),
        db.collection('products').createIndex({ soldCount: -1 }),
        db.collection('products').createIndex({ category: 1, status: 1 }),
      ])
    })()
    globalForIndexes.commerceIndexesPromise = promise
    void promise.catch((error) => {
      console.error('Index creation failed:', error)
      if (globalForIndexes.commerceIndexesPromise === promise) {
        delete globalForIndexes.commerceIndexesPromise
      }
    })
  }
  await globalForIndexes.commerceIndexesPromise
}

export async function col<T extends Document>(name: string): Promise<Collection<T>> {
  await ensureCommerceIndexes()
  return (await getDb()).collection<T>(name)
}
