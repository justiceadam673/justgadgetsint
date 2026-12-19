import { json } from '@/lib/api'
import { getSessionUser, toPublicUser } from '@/lib/auth'

export const runtime = 'nodejs'

export async function GET() {
  try {
    const user = await getSessionUser()
    return json({ user: user ? toPublicUser(user) : null }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return json({ user: null }, { headers: { 'Cache-Control': 'no-store' } })
  }
}
