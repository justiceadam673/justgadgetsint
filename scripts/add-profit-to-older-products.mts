/**
 * One-time price change that the owner asked for on 2026-12-24: products
 * published at the vendor's price get the profit added. It runs before a
 * production build, only while a product still has the price that was agreed
 * on, and never twice. The old values are kept in the migrations collection.
 */
import { MongoClient, ObjectId } from 'mongodb'
import { priceWithProfit } from '../src/lib/pricing'
import { readVendorPriceOptions, withPriceList } from '../src/lib/product-text'
import type { ProductDocument } from '../src/lib/products'

const migrationId = 'add-profit-2026-12-24'
const agreed = [
  { id: '6b2b353793fb68e504dcc9ab', from: 140_000, to: 182_000 }, // HP Notebook 250 G7
  { id: '6b2bf606271561f1c9872bcc', from: 150_000, to: 180_000 }, // HP Probook
  { id: '6b2bf3c38048e7420607dc54', from: 85_000, to: 110_500 }, // Lenovo Chromebook
]

async function run(uri: string) {
  const client = await MongoClient.connect(uri, { serverSelectionTimeoutMS: 10_000 })
  try {
    const db = client.db(process.env.MONGODB_DB || 'justgadget')
    const migrations = db.collection<{ _id: string; before: unknown[]; ranAt: Date }>('migrations')
    if (await migrations.findOne({ _id: migrationId })) return
    const products = db.collection<ProductDocument>('products')
    const before: unknown[] = []
    for (const { id, from, to } of agreed) {
      const product = await products.findOne({ _id: new ObjectId(id) })
      const { percent, price } = priceWithProfit(from)
      if (
        !product || product.price !== from || product.isOnSale ||
        typeof product.vendorPrice === 'number' || price !== to
      ) {
        console.log(`Skipped ${id}: it no longer matches the agreed price change.`)
        continue
      }
      const options = readVendorPriceOptions(product)
      const result = await products.updateOne(
        { _id: product._id, price: from, isOnSale: { $ne: true }, vendorPrice: null },
        {
          $set: {
            price,
            vendorPrice: from,
            vendorPriceOptions: options,
            profitPercent: null,
            description: options.length > 1
              ? withPriceList(product.description, options, percent)
              : product.description,
            updatedAt: new Date(),
          },
        },
      )
      if (result.modifiedCount === 0) continue
      before.push({ id, price: from, description: product.description })
      console.log(`${product.name}: ${from} to ${price}`)
    }
    await migrations.insertOne({ _id: migrationId, before, ranAt: new Date() })
  } finally {
    await client.close()
  }
}

if (process.env.VERCEL_ENV === 'production' && process.env.MONGODB_URI) {
  await run(process.env.MONGODB_URI).catch((error: unknown) => {
    console.error('Older products were not changed:', error instanceof Error ? error.message : error)
  })
}
