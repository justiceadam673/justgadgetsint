import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getDb } from '@/lib/db'
import { formatNaira } from '@/lib/catalog'
import { toProductResponse, type ProductDocument } from '@/lib/products'
import { ObjectId } from 'mongodb'

type RouteProps = {
  params: Promise<{ slug: string }>
}

async function getPublishedProduct(slug: string) {
  const collection = (await getDb()).collection<ProductDocument>('products')
  const product = ObjectId.isValid(slug)
    ? await collection.findOne({
        _id: new ObjectId(slug),
        status: 'published',
        price: { $gt: 0 },
      })
    : await collection.findOne({
        slug,
        status: 'published',
        price: { $gt: 0 },
      })
  return product ? toProductResponse(product) : null
}

export default async function ProductDetailsPage({ params }: RouteProps) {
  const { slug } = await params
  let product
  try {
    product = await getPublishedProduct(slug)
  } catch (error) {
    console.error('Unable to load public product details:', error)
    throw error
  }
  if (!product) notFound()

  const images = product.images.length
    ? product.images
    : product.image
      ? [product.image]
      : []

  return (
    <main className="store-page">
      <header className="store-header">
        <Link className="brand" href="/" aria-label="JUSTGadget home">
          <span className="brand-mark">JG</span>
          <span>JUSTGadget</span>
        </Link>
        <nav aria-label="Store navigation">
          <Link href="/">Home</Link>
          <Link href="/products">Products</Link>
          <Link href="/assistant">Ask our assistant</Link>
        </nav>
      </header>

      <article className="product-detail">
        <Link className="detail-back" href="/products">← Back to products</Link>
        <div className="detail-layout">
          <div className="detail-gallery">
            {images.length > 0 ? (
              images.map((image, index) => (
                <div className="detail-image" key={`${image}-${index}`}>
                  <Image
                    src={image}
                    alt={`${product.name}${index ? `, image ${index + 1}` : ''}`}
                    fill
                    sizes="(max-width: 800px) 100vw, 55vw"
                    unoptimized
                    priority={index === 0}
                  />
                </div>
              ))
            ) : (
              <div className="detail-image image-placeholder">JUSTGadget</div>
            )}
          </div>
          <div className="detail-copy">
            <p className="section-kicker">{product.category}</p>
            <h1>{product.name}</h1>
            <p className="detail-price">
              {product.price === null
                ? 'Contact us for pricing'
                : formatNaira(product.price)}
            </p>
            {product.description && (
              <p className="detail-description">{product.description}</p>
            )}
            <dl className="detail-specs">
              {product.brand && (
                <div><dt>Brand</dt><dd>{product.brand}</dd></div>
              )}
              {product.condition && (
                <div><dt>Condition</dt><dd>{product.condition}</dd></div>
              )}
              {product.storage && (
                <div><dt>Storage</dt><dd>{product.storage}</dd></div>
              )}
              {product.battery && (
                <div><dt>Battery</dt><dd>{product.battery}</dd></div>
              )}
              {product.colour && (
                <div><dt>Colour</dt><dd>{product.colour}</dd></div>
              )}
            </dl>
            <Link className="primary-button detail-cta" href="/assistant">
              Ask about this product <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </article>
    </main>
  )
}
