import { getDb } from '@/lib/db'

export const runtime = 'nodejs'

export async function GET() {
  try {
    const db = await getDb()
    await db.command({ ping: 1 })
    return Response.json({ status: 'ok', database: 'connected' })
  } catch (error) {
    console.error('Health check failed:', error)
    return Response.json(
      { status: 'error', database: 'unavailable' },
      { status: 503 },
    )
  }
}
