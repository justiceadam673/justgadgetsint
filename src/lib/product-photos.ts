export const maximumProductPhotos = 10

/** Reads "PHOTOS Dell Latitude 5510" or "Add photos to: Dell Latitude 5510", but not "Photos of the back". */
export function readPhotosCommand(text: string) {
  const match = text
    .trim()
    .match(/^(?:add\s+)?photos\s*:?\s+(?:(?:to|for)\b\s*:?\s*)?(?!(?:of|are|is|from|and|with|below|above|attached|here)\b)([^\n]{2,160})$/i)
  return match ? match[1].trim() : ''
}

/**
 * True when a caption describes a whole new product instead of adding to the
 * one already in progress, so photos of two products are never mixed.
 */
export function isSeparateListing(
  caption: { name: string; price: number | null },
  waiting: { name: string },
) {
  const plain = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  return (
    caption.price !== null &&
    plain(caption.name) !== '' &&
    plain(waiting.name) !== '' &&
    plain(caption.name) !== plain(waiting.name)
  )
}

/** A small square version of a photo. Photos stored elsewhere are used as they are. */
export function photoThumbnail(url: string) {
  return url.startsWith('https://res.cloudinary.com/')
    ? url.replace('/upload/q_auto,f_auto/', '/upload/c_fill,w_200,h_200,q_auto,f_auto/')
    : url
}
