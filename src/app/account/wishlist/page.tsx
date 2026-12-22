import { WishlistView } from '@/components/account/wishlist-view'
import { PageHeading } from '@/components/ui/page-heading'
import { requirePageUser } from '@/lib/auth'

export default async function WishlistPage() {
  await requirePageUser('/account/wishlist')
  return (
    <>
      <PageHeading title="Wishlist" text="Gadgets you have saved for later." />
      <WishlistView />
    </>
  )
}
