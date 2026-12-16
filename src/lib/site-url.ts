export function getSiteUrl() {
  const configuredUrl = process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL
  if (configuredUrl) return configuredUrl.replace(/\/+$/, '')

  const vercelUrl = process.env.VERCEL_URL
  return vercelUrl ? `https://${vercelUrl}` : null
}
