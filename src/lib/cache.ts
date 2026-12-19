import { revalidatePath } from 'next/cache'

/** Call after any change that affects what shoppers see (publish, stock, price). */
export function revalidateCatalog(slug?: string) {
  try {
    revalidatePath('/', 'page')
    revalidatePath('/products', 'page')
    revalidatePath('/deals', 'page')
    revalidatePath('/sitemap.xml')
    if (slug) revalidatePath(`/products/${slug}`, 'page')
    else revalidatePath('/products/[slug]', 'page')
  } catch (error) {
    // Outside a Next request scope (tests, scripts) there is nothing to revalidate.
    if (process.env.NODE_ENV !== 'test') console.warn('Catalog revalidation skipped:', error)
  }
}
