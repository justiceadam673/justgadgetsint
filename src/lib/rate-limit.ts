import { getDb } from '@/lib/db'
import { ApiError } from '@/lib/api'

interface RateLimitDoc {
  _id: string
  count: number
  expiresAt: Date
}

const globalForLimits = globalThis as typeof globalThis & {
  rateLimitIndex?: Promise<unknown>
}

/**
 * Fixed-window limiter stored in MongoDB so limits hold across serverless
 * instances. Throws ApiError(429) when the limit is exceeded.
 */
export async function rateLimit(
  scope: string,
  identity: string,
  limit: number,
  windowSeconds: number,
) {
  const db = await getDb()
  const collection = db.collection<RateLimitDoc>('rate_limits')
  globalForLimits.rateLimitIndex ??= collection.createIndex(
    { expiresAt: 1 },
    { expireAfterSeconds: 0 },
  )
  await globalForLimits.rateLimitIndex

  const windowId = Math.floor(Date.now() / (windowSeconds * 1000))
  const key = `${scope}:${identity}:${windowId}`
  const result = await collection.findOneAndUpdate(
    { _id: key },
    {
      $inc: { count: 1 },
      $setOnInsert: {
        expiresAt: new Date((windowId + 1) * windowSeconds * 1000 + 60_000),
      },
    },
    { upsert: true, returnDocument: 'after' },
  )
  if (result && result.count > limit) {
    throw new ApiError(429, 'Too many requests. Please try again shortly.')
  }
}
