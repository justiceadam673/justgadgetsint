import { requirePageUser } from '@/lib/auth'
import { AddressesManager } from '@/components/account/addresses-manager'

export default async function AddressesPage() {
  await requirePageUser('/account/addresses')
  return <AddressesManager />
}
