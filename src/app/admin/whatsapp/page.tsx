'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'

interface WhatsAppStatus {
  connected: boolean
  connectedPhoneNumber: string | null
  webhookConfigured: boolean
  webhookUrl: string | null
  lastSuccessfulMessageAt: string | null
  importedProducts: number
  pendingProducts: number
  publishedProducts: number
}

export default function WhatsAppSettingsPage() {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null)
  const [status, setStatus] = useState<WhatsAppStatus | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/admin/session', { cache: 'no-store' })
      .then((response) => {
        if (!response.ok) {
          setAuthenticated(false)
          return null
        }
        setAuthenticated(true)
        return fetch('/api/admin/whatsapp/status', { cache: 'no-store' })
      })
      .then(async (response) => {
        if (!response) return
        const result: unknown = await response.json()
        if (!response.ok) {
          throw new Error(
            result && typeof result === 'object' && 'error' in result &&
              typeof result.error === 'string'
              ? result.error
              : 'Unable to load WhatsApp status',
          )
        }
        setStatus(result as WhatsAppStatus)
      })
      .catch((cause: unknown) => {
        setError(
          cause instanceof Error ? cause.message : 'Unable to load settings',
        )
      })
  }, [])

  if (authenticated === null) {
    return <main className="admin-shell"><p role="status">Checking admin session…</p></main>
  }
  if (!authenticated) {
    return (
      <main className="admin-shell admin-login">
        <h1>Admin sign-in required</h1>
        <Link className="primary-button" href="/admin">Continue to sign in</Link>
      </main>
    )
  }

  return (
    <main className="admin-shell">
      <header className="admin-header">
        <div>
          <Link className="brand" href="/">JUSTGadget</Link>
          <p>WhatsApp integration settings</p>
        </div>
        <div className="admin-header-actions">
          <Link className="admin-secondary-button" href="/admin">Product dashboard</Link>
          <Link className="admin-secondary-button" href="/products">View store</Link>
        </div>
      </header>

      <section className="admin-panel">
        <p className="section-kicker">Integration</p>
        <h1>WhatsApp Business</h1>
        <p className="catalog-intro">
          Messages from your authorized WhatsApp number can create product drafts
          for review in the dashboard.
        </p>
        {error && <p className="admin-error" role="alert">{error}</p>}

        {status && (
          <>
            <div className="integration-status-grid">
              <article className="integration-status-card">
                <span>Cloud API connection</span>
                <strong className={status.connected ? 'connection-good' : 'connection-off'}>
                  {status.connected ? 'Connected' : 'Not connected'}
                </strong>
                {status.connectedPhoneNumber && <p>{status.connectedPhoneNumber}</p>}
              </article>
              <article className="integration-status-card">
                <span>Webhook configuration</span>
                <strong className={status.webhookConfigured ? 'connection-good' : 'connection-off'}>
                  {status.webhookConfigured ? 'Configured' : 'Incomplete'}
                </strong>
                {status.webhookUrl && <code>{status.webhookUrl}</code>}
              </article>
              <article className="integration-status-card">
                <span>Imported products</span>
                <strong>{status.importedProducts}</strong>
                <p>{status.pendingProducts} awaiting review</p>
              </article>
              <article className="integration-status-card">
                <span>Published from WhatsApp</span>
                <strong>{status.publishedProducts}</strong>
                <p>
                  Last successful message:{' '}
                  {status.lastSuccessfulMessageAt
                    ? new Date(status.lastSuccessfulMessageAt).toLocaleString()
                    : 'None yet'}
                </p>
              </article>
            </div>
            <div className="admin-help-panel">
              <h2>Setup checklist</h2>
              <ol>
                <li>
                  Add the server-side Meta values:
                  <code> WHATSAPP_ACCESS_TOKEN</code>,
                  <code> WHATSAPP_PHONE_NUMBER_ID</code>,
                  <code> WHATSAPP_VERIFY_TOKEN</code>, and
                  <code> WHATSAPP_APP_SECRET</code>.
                </li>
                <li>
                  Set <code>WHATSAPP_ADMIN_NUMBERS</code> to the administrator
                  number(s) allowed to create and publish listings, in
                  international digits-only format.
                </li>
                <li>
                  In Meta Developer webhook settings, subscribe to
                  <code> messages</code> and set the callback URL above with the
                  same verify token.
                </li>
                <li>
                  Configure Cloudinary and OpenAI server-side variables, then
                  deploy the scheduled queue worker with
                  <code> CRON_SECRET</code>.
                </li>
                <li>
                  Send a product image with a caption. Review it in this
                  dashboard before publishing.
                </li>
              </ol>
              <p>
                Access tokens and app secrets are deliberately never displayed
                here. For live processing the webhook requires Meta&apos;s valid
                request signature.
              </p>
            </div>
          </>
        )}
      </section>
    </main>
  )
}
