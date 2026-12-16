import { getDb } from '@/lib/db'
import type { ProductDocument } from '@/lib/products'

export interface AssistantCatalogProduct {
  name: string
  storage: string
  battery: string
  colour: string
  price: number
  category: string
}

export async function getAssistantCatalog(): Promise<AssistantCatalogProduct[]> {
  if (!process.env.MONGODB_URI) {
    throw new Error('Missing required environment variable: MONGODB_URI')
  }

  const products = await (
    await getDb()
  )
    .collection<ProductDocument>('products')
    .find(
      { status: 'published', price: { $gt: 0 } },
      {
        projection: {
          name: 1,
          storage: 1,
          battery: 1,
          colour: 1,
          price: 1,
          category: 1,
        },
      },
    )
    .sort({ createdAt: -1 })
    .limit(250)
    .toArray()

  return products
    .filter(
      (product): product is ProductDocument & { price: number } =>
        typeof product.price === 'number' && product.price > 0,
    )
    .map((product) => ({
      name: product.name,
      storage: product.storage,
      battery: product.battery,
      colour: product.colour,
      price: product.price,
      category: product.category,
    }))
}
