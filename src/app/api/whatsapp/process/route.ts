import { createHash, timingSafeEqual } from 'node:crypto'
import { processWhatsAppQueue } from '@/lib/whatsapp-pipeline'

export const runtime = 'nodejs'
export const maxDuration = 60

function isAuthorized(request: Request) {
  const expected =
    process.env.CRON_SECRET || process.env.WHATSAPP_WORKER_SECRET
  const provided = request.headers.get('authorization') || ''
  if (!expected || !provided.startsWith('Bearer ')) return false

  const expectedDigest = createHash('sha256').update(expected).digest()
  const providedDigest = createHash('sha256')
    .update(provided.slice('Bearer '.length))
    .digest()
  return timingSafeEqual(expectedDigest, providedDigest)
}

async function runWorker(request: Request) {
  if (!isAuthorized(request)) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const result = await processWhatsAppQueue(10)
    return Response.json({ ok: true, ...result })
  } catch (error) {
    console.error('WhatsApp queue worker failed:', error)
    return Response.json(
      { error: 'Unable to process WhatsApp message queue' },
      { status: 503 },
    )
  }
}

export async function GET(request: Request) {
  return runWorker(request)
}

export async function POST(request: Request) {
  return runWorker(request)
}
