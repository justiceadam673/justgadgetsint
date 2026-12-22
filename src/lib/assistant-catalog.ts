import { getDb } from '@/lib/db'
import { publishedFilter } from '@/lib/catalog-queries'
import { toProductResponse, type ProductDocument, type ProductResponse } from '@/lib/products'

/** Everything a shopper can see in the store, newest first. */
export async function getAssistantCatalog(): Promise<ProductResponse[]> {
  const products = await (await getDb())
    .collection<ProductDocument>('products')
    .find(publishedFilter)
    .sort({ createdAt: -1 })
    .limit(250)
    .toArray()
  return products.map((product) => toProductResponse(product))
}
