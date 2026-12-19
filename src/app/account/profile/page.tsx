import { requirePageUser } from '@/lib/auth'
import { ProfileForm } from '@/components/account/profile-form'

export default async function ProfilePage() {
  const user = await requirePageUser('/account/profile')
  return <ProfileForm name={user.name} phone={user.phone} email={user.email} />
}
