import type { Metadata } from 'next'
import { Suspense } from 'react'
import { PageShell } from '@/components/ui/page-shell'
import { AuthForm } from '@/components/account/auth-forms'

export const metadata: Metadata = { title: 'Forgot password | JUSTGadget', robots: { index: false } }

export default function Page() {
  return (
    <PageShell title="Forgot password" narrow>
      <Suspense fallback={null}>
        <AuthForm mode="forgot" />
      </Suspense>
    </PageShell>
  )
}
