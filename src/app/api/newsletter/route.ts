import { z } from 'zod'
import { ObjectId } from 'mongodb'
import { clientIp, errorResponse, json, readJson } from '@/lib/api'
import { col } from '@/lib/collections'
import { rateLimit } from '@/lib/rate-limit'
import { emailSchema } from '@/lib/validation'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    await rateLimit('newsletter', clientIp(request), 5, 3600)
    const { email } = await readJson(request, z.object({ email: emailSchema }))
    await (await col('newsletter')).updateOne(
      { email },
      { $setOnInsert: { _id: new ObjectId(), email, createdAt: new Date() } },
      { upsert: true },
    )
    return json({ message: 'Thanks for subscribing!' })
  } catch (error) {
    return errorResponse(error)
  }
}
