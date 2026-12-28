'use client'

import { useState } from 'react'
import { describePrice, fullItemName, searchPriceList, type PriceList, type PriceListItem, type PriceListSection } from '@/lib/price-list'

function Row({ section, item, whatsapp }: { section: PriceListSection; item: PriceListItem; whatsapp: string }) {
  const price = describePrice(item)
  const content = (
    <>
      <span className="price-row-name">{item.name}{item.note && <small>{item.note}</small>}</span>
      <span className="price-row-price">{price}</span>
    </>
  )
  if (!whatsapp) return <li><div className="price-row">{content}</div></li>
  const message = `Hello JUSTGadget, is this available? ${fullItemName(section, item)}${item.price === null ? '' : `, ${price}`} (${section.title}${section.note ? `, ${section.note}` : ''})`
  return (
    <li>
      <a className="price-row" href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
        {content}
        <span className="price-row-ask">Ask<span className="price-row-hidden"> on WhatsApp</span></span>
      </a>
    </li>
  )
}

export function PriceListView({ sections, whatsapp }: { sections: PriceList; whatsapp: string }) {
  const [query, setQuery] = useState('')
  const [brand, setBrand] = useState('')
  const brands = [...new Set(sections.map((section) => section.brand))]
  const found = searchPriceList(sections, query, brand)
  const count = found.reduce((total, section) => total + section.items.length, 0)

  return (
    <>
      <div className="price-tools">
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search a model, e.g. iPhone 13" aria-label="Search the price list" />
        <div className="price-brands" role="group" aria-label="Filter by brand">
          {['', ...brands].map((name) => (
            <button key={name} type="button" aria-pressed={brand === name} onClick={() => setBrand(name)}>{name || 'All'}</button>
          ))}
        </div>
      </div>
      <p className="price-row-hidden" role="status">{count} item{count === 1 ? '' : 's'}</p>
      {found.length ? (
        <div className="price-sections">
          {found.map((section) => (
            <section key={`${section.brand} ${section.title}`} className="price-section">
              <header><h2>{section.title}</h2>{section.note && <p>{section.note}</p>}</header>
              <ul>{section.items.map((item, index) => <Row key={index} section={section} item={item} whatsapp={whatsapp} />)}</ul>
            </section>
          ))}
        </div>
      ) : (
        <div className="no-results">
          <p>{sections.length ? 'Nothing on the list matches your search.' : 'The price list is being updated. Please check back soon.'}</p>
          {sections.length > 0 && <button type="button" onClick={() => { setQuery(''); setBrand('') }}>Show the full list</button>}
        </div>
      )}
    </>
  )
}
