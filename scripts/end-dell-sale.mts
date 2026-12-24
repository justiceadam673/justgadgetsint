/**
 * One-time price change that the owner approved on 2026-12-24: the Dell
 * Latitude 5510 sale ends and it gets the profit added. It runs before a
 * production build, only while the product still has the agreed old prices,
 * and never twice. The old values are kept in the migrations collection.
 */
import { MongoClient, ObjectId } from 'mongodb'
import { priceWithProfit } from '../src/lib/pricing'
import type { ProductDocument } from '../src/lib/products'

const migrationId = 'end-dell-sale-2026-12-24'
const vendorPrice = 330_000
const salePrice = 320_000

async function run(uri: string) {
  const client = await MongoClient.connect(uri, { serverSelectionTimeoutMS: 10_000 })
  try {
    const db = client.db(process.env.MONGODB_DB || 'justgadget')
    const migrations = db.collection<{ _id: string; before: unknown; ranAt: Date }>('migrations')
    if (await migrations.findOne({ _id: migrationId })) return
    const before = await db.collection<ProductDocument>('products').findOneAndUpdate(
      {
        _id: new ObjectId('6b27065f3e30c9e959d4e248'),
        price: vendorPrice,
        discountPrice: salePrice,
        isOnSale: true,
        vendorPrice: null,
      },
      {
        $set: {
          price: priceWithProfit(vendorPrice).price,
          vendorPrice,
          vendorPriceOptions: [],
          profitPercent: null,
          isOnSale: false,
          discountPrice: null,
          updatedAt: new Date(),
        },
      },
      { returnDocument: 'before', projection: { price: 1, discountPrice: 1, isOnSale: 1, compareAtPrice: 1 } },
    )
    console.log(before ? 'The Dell sale has ended.' : 'The Dell no longer matches the approved change, so it was left alone.')
    await migrations.insertOne({ _id: migrationId, before, ranAt: new Date() })
  } finally {
    await client.close()
  }
}

if (process.env.VERCEL_ENV === 'production' && process.env.MONGODB_URI) {
  await run(process.env.MONGODB_URI).catch((error: unknown) => {
    console.error('The Dell was not changed:', error instanceof Error ? error.message : error)
  })
}
