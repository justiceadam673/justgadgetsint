import Image from 'next/image'
import Link from 'next/link'
import { Icon } from '@/components/ui/icon'
import { formatNaira } from '@/lib/catalog'
import type { ProductResponse } from '@/lib/products'

/** Full-screen introduction of one product: the photo settles into place, then its details arrive one by one. */
export function Spotlight({ product }: { product: ProductResponse }) {
  const specs = [
    ['Storage', product.storage],
    ['Battery', product.battery],
    ['Colour', product.colour],
    ['Condition', product.condition],
  ].filter(([, value]) => value)
  return (
    <section className="spotlight" aria-labelledby="spotlight-name">
      <div className="spotlight-stage">
        <div className="spotlight-copy">
          <p className="section-kicker">Just in</p>
          <h2 id="spotlight-name">{product.name}</h2>
          <dl>{specs.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
          <div className="spotlight-buy">
            {product.effectivePrice !== null && <strong>{formatNaira(product.effectivePrice)}</strong>}
            <Link className="ui-btn ui-btn-primary" href={`/products/${encodeURIComponent(product.slug)}`}>View this gadget<Icon name="arrow" /></Link>
          </div>
        </div>
        <div className="spotlight-photo"><Image src={product.image} alt={product.name} fill sizes="(max-width: 900px) 100vw, 50vw" unoptimized /></div>
      </div>
    </section>
  )
}
