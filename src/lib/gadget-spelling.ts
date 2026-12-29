import { brandWords } from '@/lib/devices'
import type { PriceList } from '@/lib/price-list'

/** Ways customers write a name that are too far from it, or too short, for the spelling check below. */
const shortcuts: [RegExp, string][] = [
  [/\b(ifone|iphn|aifon|ayfon|ayphone|eyephone|iph|ip)(?!\s*6[5-9])(?=\s*(\d{1,2}|x[rs]?|se)\b|\s*\d{1,2}\s*(pro|plus|mini|pm))/g, 'iphone '],
  [/\bi[\s-]+phone/g, 'iphone'],
  [/\b(sammy|samsu|sam)(?=\s*(galaxy|[asmfz]\s*\d))/g, 'samsung '],
  [/\bsamsung(?=[asmfz]\d)/g, 'samsung '],
  [/\bz\s*-?\s*(fold|flip)/g, 'z $1'],
  // "13pm" is a Pro Max, but "at 11pm" is a time.
  [/(?<!\b(?:at|by|before|after|till|until)\s+)\b(1[1-9])\s*pm\b/g, '$1 pro max'],
  [/\b(s\d{2})\s*u\b/g, '$1 ultra'],
  [/\b(s\d{2})\s*\+/g, '$1 plus'],
  [/\b(samsung|galaxy)(\s+galaxy)?\s+([asmf])\s+(\d{2})\b/g, '$1 $3$4'],
  [/\bs\s+(2\d)\b/g, 's$1'],
]
const numbers = ['eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen']

const names = ['iphone', 'samsung', 'galaxy', 'google', 'pixel', 'tecno', 'camon', 'infinix', 'redmi', 'chromebook', 'geobook', 'ideapad', 'laptop', 'tablet']
/** Real words that are one or two letters away from a name. */
const realWords = new Set('phone phones canon common table tables tables infinite promax nothing'.split(' '))

function distance(a: string, b: string) {
  let before: number[] = []
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      // Two letters in the wrong order count as one mistake.
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1)
    }
    before = row
    row = next
  }
  return row[b.length]
}

/** Writes "techno spark 40", "samsumg a16" and "iphon 13pm" the way the store does. */
export function correctGadgetNames(message: string, list: PriceList = []) {
  const expand = (value: string) => shortcuts.reduce((text, [pattern, name]) => text.replace(pattern, name), value)
  let text = expand(message.toLowerCase())
  numbers.forEach((word, i) => (text = text.replace(new RegExp(`\\b(iphone\\s+)${word}\\b`, 'g'), `$1${i + 11}`)))
  const brands = list.flatMap((section) => section.brand.toLowerCase().match(/[a-z]{5,}/g) ?? [])
  const targets = [...new Set([...names, ...brands])]
  const corrected = text.replace(/[a-z]{5,}/g, (word) => {
    if (brandWords.has(word) || realWords.has(word) || targets.some((name) => word === name || word === `${name}s`)) return word
    const allowed = word.length >= 7 ? 2 : 1
    let best = word
    let least = allowed + 1
    for (const name of targets) {
      const mistakes = name.length >= 7 || allowed === 1 ? distance(word, name) : distance(word, name) + 1
      if (mistakes < least) {
        least = mistakes
        best = name
      }
    }
    return best
  })
  // Shortcuts such as "samsung a 57" can only be seen once the maker is spelled right.
  return expand(corrected)
}
