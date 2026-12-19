export function getSiteUrl() {
  const configuredUrl =
    process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL;

  const vercelUrl = process.env.VERCEL_URL;

  const siteUrl =
    configuredUrl ||
    (vercelUrl ? `https://${vercelUrl}` : "http://localhost:3000");

  try {
    return new URL(siteUrl).origin;
  } catch {
    throw new Error(
      `Invalid site URL: "${siteUrl}". Use a valid URL such as https://example.com`
    );
  }
}