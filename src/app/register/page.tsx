import type { Metadata } from 'next'
import { Suspense } from 'react'
import { PageShell } from '@/components/ui/page-shell'
import { AuthForm } from '@/components/account/auth-forms'

export const metadata: Metadata = { title: 'Create your account | JUSTGadget', robots: { index: false } }

export default function Page() {
  return (
    <PageShell title="Create your account" narrow>
      <Suspense fallback={null}>
        <AuthForm mode="register" />
      </Suspense>
    </PageShell>
  )
}
