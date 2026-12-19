import { requirePageUser } from '@/lib/auth'
import { WishlistView } from '@/components/account/wishlist-view'

export default async function WishlistPage() {
  await requirePageUser('/account/wishlist')
  return <WishlistView />
}
