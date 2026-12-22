import { AddressesManager } from '@/components/account/addresses-manager'
import { requirePageUser } from '@/lib/auth'

export default async function AddressesPage() {
  await requirePageUser('/account/addresses')
  return <AddressesManager />
}
