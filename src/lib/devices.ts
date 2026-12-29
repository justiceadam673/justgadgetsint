import data from '@/data/devices.json'

/**
 * The store's own library of phone and laptop specifications.
 * See the "Device library" section of the README for where the facts come from.
 */
export interface Device {
  name: string
  brand: string
  type: 'phone' | 'laptop'
  year: number | null
  /** Lines such as "Battery: 5,000 mAh". */
  specs: string[]
}

export const devices = data as Device[]

export const brandWords = new Set(
  'apple iphone samsung galaxy google pixel tecno camon spark phantom infinix itel redmi xiaomi poco oppo vivo realme oneplus nokia huawei honor nothing motorola sony gionee umidigi blackview dell latitude inspiron vostro precision xps hp elitebook probook zbook pavilion envy spectre omen lenovo thinkpad ideapad legion asus vivobook zenbook acer aspire swift nitro toshiba macbook surface msi'.split(' '),
)
/** Words that change which model is meant, so "iPhone 13 Ultra" is never read as "iPhone 13". */
export const variantWords = new Set('pro max plus ultra mini lite fe edge neo core prime premier air active turbo'.split(' '))
const connectors = new Set('and or vs versus with to than from'.split(' '))

/** Turns "S21+", "iPhone13ProMax" and "9th gen" into the same words the library uses. */
export function deviceWords(value: string): string[] {
  return (
    value
      .toLowerCase()
      .replace(/\bphone\s*\((\d)\w?\)/g, 'phone $1')
      .replace(/(\w)\+/g, '$1 plus ')
      .replace(/\b(\d+)(?:st|nd|rd|th) gen(?:eration)?\b/g, 'gen $1')
      .replace(/\bgeneration\b/g, 'gen')
      .replace(/pro\s*max/g, ' pro max ')
      .replace(/\bi\s+phone/g, 'iphone')
      .replace(/\bmac\s+book/g, 'macbook')
      .replace(/\bthink\s+pad/g, 'thinkpad')
      .replace(/\b(iphone|pixel|note|camon|spark|phantom|redmi|xiaomi|oneplus|latitude|elitebook|probook|fold|flip|gen|hot|smart|pova|zero)(\d)/g, '$1 $2')
      .replace(/\b([a-z]{0,2}\d{1,3})(pro|plus|ultra|mini|max|lite|fe)\b/g, '$1 $2 ')
      .replace(/\b(iphone)(x[rs]?|se|air)\b/g, '$1 $2 ')
      .match(/[a-z0-9]+/g) ?? []
  )
}

function aliasesFor(device: Device) {
  const words = deviceWords(device.name)
  const found = new Set<string>()
  const add = (list: string[]) => list.length && found.add(list.join(' '))

  if (words[0] === 'macbook') {
    // "MacBook Air 13-inch (M1, 2020)" can be asked for by chip, size or year, in any order.
    const line = words.slice(0, /^(air|pro|neo)$/.test(words[1] ?? '') ? 2 : 1)
    const size = words.find((word, i) => /^1[1-7]$/.test(word) && words[i + 1] === 'inch')
    const chip = words.find((word) => /^m\d$/.test(word))
    const grade = chip ? words[words.indexOf(chip) + 1] : undefined
    const chipWords = chip ? [chip, ...(grade === 'pro' || grade === 'max' ? [grade] : [])] : []
    const year = device.year ? [String(device.year)] : []
    const sizes = size ? [[], [size], [size, 'inch']] : [[]]
    for (const s of sizes) {
      for (const detail of [chipWords, year, [...chipWords, ...year], [...year, ...chipWords]]) {
        if (!detail.length) continue
        add([...line, ...s, ...detail])
        add([...line, ...detail, ...s])
        add([...s, ...line, ...detail])
        add([...detail, ...line, ...s])
      }
      add([...line, ...s])
    }
    return found
  }

  const variants = [words]
  const chipMaker = words.at(-1)
  if (chipMaker === 'intel' || chipMaker === 'amd') variants.push(words.slice(0, -1))
  if (words.at(-1) === '5g' || words.at(-1) === '4g') variants.push(words.slice(0, -1))
  for (const full of variants) {
    const gen = full.indexOf('gen')
    // Without the generation, all generations of the same laptop are offered.
    const forms = gen > 0 && device.type === 'laptop' ? [full, full.slice(0, gen)] : [full]
    const g = full.findIndex((word) => /^g\d+$/.test(word))
    if (g > 0) forms.push(full.slice(0, g))
    for (const form of forms) {
      add(form)
      // Drop the maker, then the product line, while what is left still names one model.
      let rest = form
      while (rest.length > 1 && brandWords.has(rest[0])) {
        const dropped = rest[0]
        rest = rest.slice(1)
        const alone = rest[0]
        if (brandWords.has(alone) || /^(folio|dragonfly|x1|phone|z)$/.test(alone)) {
          if (alone !== 'phone' && !(alone === 'x1' && rest.length === 1)) add(rest)
          continue
        }
        if (/^[a-z]{1,2}\d/.test(alone) && !/^a[1-3]$/.test(alone) && alone !== 'x1' && !/^(p|m)\d+$/.test(alone)) add(rest)
        else if (/^\d{3,4}\w?$/.test(alone) && rest.length > 1) add(rest)
        if (!brandWords.has(alone) && ['dell', 'hp', 'lenovo', 'samsung', 'google'].includes(words[0]) && dropped !== words[0]) {
          add([words[0], ...rest])
        }
      }
    }
  }
  return found
}

const aliases = new Map<string, Device[]>()
let longestAlias = 1
for (const device of devices) {
  for (const alias of aliasesFor(device)) {
    aliases.set(alias, [...(aliases.get(alias) ?? []), device])
    longestAlias = Math.max(longestAlias, alias.split(' ').length)
  }
}
// "iPhone SE" alone is ambiguous, so every generation is offered.
aliases.set('iphone se', devices.filter((device) => device.name.startsWith('iPhone SE')))
for (const [year, generation] of [['2016', '1'], ['2020', '2'], ['2022', '3']]) {
  const match = devices.filter((device) => device.name.startsWith(`iPhone SE (${generation}`))
  for (const alias of [`iphone se ${year}`, `iphone se ${generation}`, `iphone se gen ${generation}`]) aliases.set(alias, match)
}
aliases.set('iphone 10', aliases.get('iphone x') ?? [])

export interface DeviceMention {
  /** One device, or several when the shopper named a family such as "ThinkPad T14". */
  options: Device[]
  asked: string
}

/** Lets "iPhone 13 and 14 Pro" name two iPhones. */
export function repeatFamily(words: string[]) {
  const out: string[] = []
  let family: string[] = []
  words.forEach((word, i) => {
    if (brandWords.has(word)) {
      const before = words[i - 1]
      family = brandWords.has(before) ? [...family, word] : [word]
    } else if (word === 'note' && family.length) family = [...family.filter((w) => w !== 'note'), word]
    const next = words[i + 1] ?? ''
    const amount = /^(gb|tb|k|m|inch|mp|mah|hz|year|years|months|naira|million|thousand|g|x)$/.test(next)
    if (family.length && connectors.has(words[i - 1]) && /^(\d{1,2}|\d{4})$/.test(word) && !amount) out.push(...family)
    out.push(word)
  })
  return out
}

/** Finds the devices named in a message, and any named model the library does not have. */
export function findDevices(message: string) {
  const words = repeatFamily(deviceWords(message.replace(/₦\s*[\d,.]+\s*(k|m)?/gi, ' ')))
  const used = words.map(() => false)
  const mentions: DeviceMention[] = []

  for (let start = 0; start < words.length; start++) {
    if (used[start]) continue
    for (let length = Math.min(longestAlias, words.length - start); length > 0; length--) {
      const asked = words.slice(start, start + length)
      const options = aliases.get(asked.join(' '))
      if (!options?.length) continue
      const before = words[start - 1]
      const after = words[start + length]
      const otherBrand = before && brandWords.has(before) && !options.some((d) => deviceWords(`${d.brand} ${d.name}`).includes(before))
      if (otherBrand || variantWords.has(after)) break
      for (let i = start; i < start + length; i++) used[i] = true
      if (!mentions.some((m) => m.options[0] === options[0] && m.options.length === options.length)) {
        mentions.push({ options, asked: asked.join(' ') })
      }
      break
    }
  }

  const unknown: string[] = []
  const properName = (name: string[]) =>
    name
      .map((word) => (word === 'iphone' ? 'iPhone' : word === 'hp' ? 'HP' : word === 'macbook' ? 'MacBook' : word[0].toUpperCase() + word.slice(1)))
      .join(' ')
  for (let i = 0; i < words.length; i++) {
    if (used[i] || !brandWords.has(words[i])) continue
    const name = [words[i]]
    let j = i + 1
    while (j < words.length && !used[j] && name.length < 6) {
      const word = words[j]
      const model = /\d/.test(word) && !/^\d{5,}$/.test(word) && !/^\d+(gb|tb|k|m|inch|mp|mah|hz)$/.test(word)
      const series = brandWords.has(word) || variantWords.has(word) || /^(note|hot|smart|pova|pop|zero|gt|reno|find|nord|fold|flip|se|gen|book|vision|city|air|thinkbook)$/.test(word)
      if (!model && !series) break
      if (/^(gb|tb|k|m|inch|million|thousand|naira)$/.test(words[j + 1] ?? '') && model) break
      name.push(word)
      j++
    }
    if (name.some((word) => /\d/.test(word))) unknown.push(properName(name))
    i = j - 1
  }
  return { mentions, unknown }
}

export function spec(device: Device, label: string) {
  const line = device.specs.find((item) => item.startsWith(`${label}: `))
  return line ? line.slice(label.length + 2) : ''
}

/** The largest number in a spec, such as 5000 for "5,000 mAh". */
export function specNumber(device: Device, label: string) {
  const values = (spec(device, label).replace(/,/g, '').match(/\d+(?:\.\d+)?/g) ?? []).map(Number)
  return values.length ? Math.max(...values) : 0
}

/** The Intel Core generations a laptop came with, read from its processor names. */
export function intelGenerations(device: Device) {
  const text = spec(device, 'Processor')
  const found = new Set<number>()
  for (const match of text.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)[ -]gen/gi)) if (/intel|core/i.test(text)) found.add(Number(match[1]))
  for (const match of text.matchAll(/\b[im][3579]-(\d{4,5})[A-Z]*\d?/g)) {
    const digits = match[1]
    found.add(Number(digits.length === 5 || /^1[0-4]/.test(digits) ? digits.slice(0, 2) : digits[0]))
  }
  return [...found].sort((a, b) => a - b)
}
