import { MongoClient } from 'mongodb'

const globalForMongo = globalThis as typeof globalThis & {
  mongoClientPromise?: Promise<MongoClient>
}

export async function getDb() {
  const uri = process.env.MONGODB_URI
  if (!uri) {
    throw new Error('Missing required environment variable: MONGODB_URI')
  }

  let clientPromise = globalForMongo.mongoClientPromise
  if (!clientPromise) {
    clientPromise = new MongoClient(uri).connect()
    globalForMongo.mongoClientPromise = clientPromise
    void clientPromise.catch(() => {
      if (globalForMongo.mongoClientPromise === clientPromise) {
        delete globalForMongo.mongoClientPromise
      }
    })
  }

  const client = await clientPromise
  return client.db(process.env.MONGODB_DB || 'justgadget')
}
