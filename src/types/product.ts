export type { ProductResponse, ProductDocument, ProductInput } from '@/lib/products'

export interface CategoryDocument {
  _id: import('mongodb').ObjectId
  name: string
  slug: string
  description: string
  sortOrder: number
  active: boolean
  createdAt: Date
  updatedAt: Date
}

export interface ReviewDocument {
  _id: import('mongodb').ObjectId
  productId: import('mongodb').ObjectId
  userId: import('mongodb').ObjectId
  authorName: string
  rating: number
  title: string
  body: string
  verifiedPurchase: boolean
  status: 'published' | 'hidden'
  createdAt: Date
}
