import { errorResponse, json } from '@/lib/api'
import { assertSameOrigin, destroyCustomerSession } from '@/lib/auth'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    await destroyCustomerSession()
    return json({ success: true })
  } catch (error) {
    return errorResponse(error)
  }
}
