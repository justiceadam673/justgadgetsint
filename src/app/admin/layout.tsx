import { AdminNav } from '@/components/admin/admin-nav'
import { isAdminRequestContext } from '@/lib/auth'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Admin | JUSTGadget', robots: { index: false, follow: false } }

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Navigation only appears for authenticated admins; every API route still enforces access itself.
  const isAdmin = await isAdminRequestContext()
  if (!isAdmin) return children
  return (
    <div className="admin-frame">
      <AdminNav />
      {children}
    </div>
  )
}
