import type { Metadata } from 'next'
import { Suspense } from 'react'
import { PageShell } from '@/components/ui/page-shell'
import { AuthForm } from '@/components/account/auth-forms'

export const metadata: Metadata = { title: 'Sign in | JUSTGadget', robots: { index: false } }

export default function Page() {
  return (
    <PageShell title="Sign in" narrow>
      <Suspense fallback={null}>
        <AuthForm mode="login" />
      </Suspense>
    </PageShell>
  )
}
