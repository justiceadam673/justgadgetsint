const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Sends a copy of the product photo flying into the cart icon. */
export function flyToCart(source: Element | null | undefined) {
  const image = source?.querySelector('img')
  const cart = document.querySelector('.jg-cart-link')
  if (!image || !cart || calm()) return
  const from = image.getBoundingClientRect()
  const to = cart.getBoundingClientRect()
  const ghost = image.cloneNode() as HTMLImageElement
  ghost.alt = ''
  ghost.className = 'cart-ghost'
  ghost.removeAttribute('style')
  Object.assign(ghost.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` })
  document.body.append(ghost)
  const x = to.left + to.width / 2 - (from.left + from.width / 2)
  const y = to.top + to.height / 2 - (from.top + from.height / 2)
  const flight = ghost.animate([
    { transform: 'none', borderRadius: '20px', opacity: 1 },
    { transform: `translate(${x * 0.4}px, ${y * 0.4 - 90}px) scale(.55) rotate(-8deg)`, borderRadius: '40px', opacity: 1, offset: 0.5 },
    { transform: `translate(${x}px, ${y}px) scale(.05) rotate(12deg)`, borderRadius: '50%', opacity: 0.4 },
  ], { duration: 800, easing: 'cubic-bezier(.5,0,.2,1)' })
  flight.onfinish = flight.oncancel = () => ghost.remove()
}

/**
 * Marks the clicked photo so the browser morphs it into the large photo on the product page.
 * Done on click because one product can be listed several times on a page and the name must be unique.
 */
export function markProductMorph(photo: HTMLElement) {
  document.querySelectorAll<HTMLElement>('.product-image, .detail-image').forEach((el) => { el.style.viewTransitionName = 'none' })
  photo.style.viewTransitionName = 'product-photo'
}
