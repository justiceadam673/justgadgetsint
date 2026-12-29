import type { Metadata } from 'next'
import { Suspense } from 'react'
import { AdminResetForm } from './reset-form'

export const metadata: Metadata = { title: 'New admin password | JUSTGadget', robots: { index: false, follow: false } }

export default function AdminResetPasswordPage() {
  return (
    <main className="admin-shell admin-login">
      <Suspense fallback={null}>
        <AdminResetForm />
      </Suspense>
    </main>
  )
}
