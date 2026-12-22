import { errorResponse, json } from '@/lib/api'
import { getAccountSummary } from '@/lib/account'
import { requireUser } from '@/lib/auth'

export const runtime = 'nodejs'

/** Small counts shown in the signed-in menu. */
export async function GET() {
  try {
    const user = await requireUser()
    const { activeCount, wishlistCount } = await getAccountSummary(user._id)
    return json({ activeCount, wishlistCount })
  } catch (error) {
    return errorResponse(error)
  }
}
