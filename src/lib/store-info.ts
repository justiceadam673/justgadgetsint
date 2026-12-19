import { getSettings } from '@/lib/settings'

/** Public support WhatsApp number (digits only): admin setting first, env fallback. */
export async function getSupportWhatsApp() {
  try {
    const settings = await getSettings()
    const number = settings.supportWhatsApp || process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || ''
    return number.replace(/\D/g, '')
  } catch {
    return (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '').replace(/\D/g, '')
  }
}

export function whatsappLink(number: string, text: string) {
  return number ? `https://wa.me/${number}?text=${encodeURIComponent(text)}` : ''
}

/** Runs a loader and returns a fallback instead of crashing the page if the DB is down. */
export async function safely<T>(loader: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await loader()
  } catch (error) {
    console.error('Storefront data unavailable:', error)
    return fallback
  }
}
