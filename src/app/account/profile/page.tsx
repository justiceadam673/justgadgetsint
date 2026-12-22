import { ProfileForm } from '@/components/account/profile-form'
import { PageHeading } from '@/components/ui/page-heading'
import { requirePageUser } from '@/lib/auth'

export default async function ProfilePage() {
  const user = await requirePageUser('/account/profile')
  return (
    <>
      <PageHeading title="Profile" text="Your contact details and password." />
      <ProfileForm name={user.name} phone={user.phone} email={user.email} />
    </>
  )
}
