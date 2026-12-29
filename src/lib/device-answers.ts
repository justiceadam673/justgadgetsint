import { formatNaira } from '@/lib/catalog'
import type { AssistantContext, ChatMessage } from '@/lib/assistant'
import { brandWords, devices, deviceWords, findDevices, intelGenerations, spec, specNumber, type Device } from '@/lib/devices'
import { needFor } from '@/lib/gadget-guides'
import { describeRows, findPricedModels } from '@/lib/price-list-answers'
import type { ProductResponse } from '@/lib/products'

type Stock = Pick<AssistantContext, 'products' | 'priceList'>

export interface DeviceAnswer {
  reply: string
  items: ProductResponse[]
}

const checkNote =
  'These are the maker’s specs for the model. Versions and used units differ, so confirm the exact one before you pay.'

const fields: { match: RegExp; labels: string[] }[] = [
  { match: /selfie|front camera/, labels: ['Front camera'] },
  { match: /camera|megapixel|\bmp\b|photo|picture|video quality/, labels: ['Back camera', 'Front camera'] },
  { match: /wireless charg|fast charg|charging|charger|\bwatt/, labels: ['Charging', 'Battery'] },
  { match: /battery|\bmah\b|long.{0,10}last/, labels: ['Battery', 'Charging'] },
  { match: /\bram\b/, labels: ['RAM'] },
  { match: /memory card|sd card|expandable|sd slot/, labels: ['Memory card', 'Storage'] },
  { match: /storage|\bgb\b|\bssd\b|hard (drive|disk)|\bhdd\b/, labels: ['Storage', 'Memory card'] },
  { match: /screen|display|inch|resolution|refresh|\bhz\b|oled|size/, labels: ['Screen'] },
  { match: /graphics|\bgpu\b|nvidia/, labels: ['Graphics', 'Processor'] },
  { match: /processor|chip|\bcpu\b|chipset|generation|\bcore\b/, labels: ['Processor'] },
  { match: /water|\bip ?6|splash/, labels: ['Water resistance'] },
  { match: /\b5g\b|\b4g\b|network/, labels: ['Network'] },
  { match: /weigh|heavy|\blight\b/, labels: ['Weight'] },
  { match: /\bios\b|android version|software|update|macos|latest version/, labels: ['Software'] },
  { match: /upgrad/, labels: ['RAM', 'Storage'] },
]

const newestIos = Math.max(...devices.map((d) => Number(spec(d, 'Software').match(/run iOS (\d+)/)?.[1] ?? 0)))

function label(device: Device) {
  return device.year && !device.name.includes(String(device.year)) ? `${device.name} (${device.year})` : device.name
}

/** Plain facts worth knowing before buying this model. Each one follows from its specs. */
export function goodToKnow(device: Device, thisYear: number) {
  const notes: string[] = []
  const age = device.year ? thisYear - device.year : 0
  if (device.type === 'phone') {
    const ios = Number(spec(device, 'Software').match(/run iOS (\d+)/)?.[1] ?? 0)
    if (ios) {
      notes.push(
        ios >= newestIos
          ? `It can run iOS ${ios}, the newest version in my records.`
          : `Its updates stopped at iOS ${ios}, so some apps will stop supporting it over time.`,
      )
      if (ios < 15) notes.push('WhatsApp no longer works on iOS versions this old.')
    } else {
      const ram = specNumber(device, 'RAM')
      if (ram && ram <= 3) notes.push('Its RAM is small, so it suits calls, WhatsApp and light use, not heavy apps or games.')
      else if (ram >= 8) notes.push('It comes with up to ' + ram + ' GB of RAM, which is good for many apps at once.')
      if (specNumber(device, 'Battery') >= 5000) notes.push('Its battery is large for a phone.')
    }
    if (spec(device, 'Memory card') === 'no slot') notes.push('It has no memory card slot, so choose enough storage from the start.')
    if (spec(device, 'Network') === '4G') notes.push('It does not have 5G.')
  } else {
    const generations = intelGenerations(device)
    const newest = Math.max(0, ...generations)
    const mac = device.brand === 'Apple'
    if (mac) {
      if (/Apple (M\d|A\d)/.test(spec(device, 'Processor'))) notes.push('It has an Apple chip, which is fast and saves battery.')
      else notes.push('It has an older Intel processor. MacBooks with an M chip are faster and get updates for longer.')
    } else if (newest && newest < 8) {
      notes.push('Its processor is too old for official Windows 11 support, and free Windows 10 support ended in October 2025.')
    } else if (generations.length > 1 && generations[0] < 8) {
      notes.push('Choose a version with an 8th generation processor or newer, because older ones are not officially supported by Windows 11.')
    } else if (newest >= 8) {
      notes.push('Its processor is supported by Windows 11.')
    }
    if (/cannot be upgraded/.test(spec(device, 'RAM')) && !mac) notes.push('Its RAM cannot be added to later, so buy the size you need.')
    else if (/\(upgradable/.test(spec(device, 'RAM'))) notes.push('You can add more RAM later.')
    if (/nvidia|radeon (rx|pro)|geforce|quadro|\brtx\b|\bgtx\b/i.test(spec(device, 'Graphics'))) {
      notes.push(
        /option/i.test(spec(device, 'Graphics'))
          ? 'Some versions have a separate graphics chip, which helps with design and light gaming.'
          : 'It has a separate graphics chip, which helps with games, video and design.',
      )
    }
  }
  if (age >= 5) notes.push(`The model is about ${age} years old, so check the battery health of a used one.`)
  return notes
}

function inStockFor(device: Device, products: ProductResponse[]) {
  return products
    .filter((product) => findDevices(`${product.name}`).mentions.some((m) => m.options.includes(device)))
    .sort((a, b) => Number(b.inStock) - Number(a.inStock))
}

function stockLine(chosen: Device[], stock: Stock) {
  const { items, line } = productLine(chosen, stock.products)
  const rows = [...new Set(chosen.flatMap((device) => findPricedModels(device.name, stock.priceList ?? [])))]
  if (!rows.length) return { items, line }
  const listed = `On our price list:\n${describeRows(rows)}\nPlease confirm the price and availability with us before you pay.`
  return { items, line: items.some((item) => item.inStock) ? `${line}\n\n${listed}` : listed }
}

function productLine(chosen: Device[], products: ProductResponse[]) {
  const items = [...new Set(chosen.flatMap((device) => inStockFor(device, products)))]
  const available = items.filter((item) => item.inStock)
  if (available.length) {
    const first = available[0]
    const details = [first.storage, first.condition].filter(Boolean).join(', ')
    return {
      items: available,
      line: `We have ${available.length === 1 ? 'one listing' : `${available.length} listings`} for this: ${first.name}${details ? ` (${details})` : ''}${first.effectivePrice !== null ? ` at ${formatNaira(first.effectivePrice)}` : ''}.`,
    }
  }
  if (items.length) return { items, line: 'We list it, but it is out of stock right now.' }
  return { items, line: chosen.length > 1 ? 'We do not have these listed in our store right now.' : 'We do not have it listed in our store right now.' }
}

function describe(device: Device, store: Stock, thisYear: number, message: string): DeviceAnswer {
  const text = message.toLowerCase()
  const judge = /good|worth|should i|okay|better|still|reliable/.test(text)
  const buying = /how much|price|\bcost|do you (have|sell)|in stock|available|\bbuy\b/.test(text)
  const stock = stockLine([device], store)
  const notes = goodToKnow(device, thisYear)
  const specs = [label(device), ...device.specs.map((line) => `- ${line}`)]
  const advice = notes.length ? ['Good to know:', ...notes.map((note) => `- ${note}`)] : []
  const need = judge ? needFor(text, device.type) : null
  const parts = [
    ...(judge ? [specs.slice(0, 1).concat(advice), specs.slice(1)] : [specs, advice]),
    need ? [`${need.title}, look for:`, ...need.advice.map((line) => `- ${line}`)] : [],
  ]
    .filter((part) => part.length)
    .map((part) => part.join('\n'))
  return {
    reply: (buying ? [stock.line, ...parts, checkNote] : [...parts, `${stock.line}\n${checkNote}`]).join('\n\n'),
    items: stock.items,
  }
}

function strengths(device: Device, others: Device[]) {
  const best = (name: string) => {
    const own = specNumber(device, name)
    return own > 0 && others.every((other) => specNumber(other, name) > 0 && own > specNumber(other, name))
  }
  const screen = (d: Device) => Number(spec(d, 'Screen').match(/^([\d.]+)-inch/)?.[1] ?? 0)
  const weight = (d: Device) => Number(spec(d, 'Weight').match(/[\d.]+/)?.[0] ?? 0)
  const points: string[] = []
  if (device.year && others.every((other) => other.year && device.year! > other.year)) points.push('newer')
  if (best('Battery')) points.push('bigger battery')
  if (screen(device) && others.every((other) => screen(other) && screen(device) - screen(other) >= 0.15)) points.push('bigger screen')
  if (best('RAM')) points.push(device.type === 'laptop' ? 'takes more RAM' : 'more RAM')
  if (weight(device) && others.every((other) => weight(other) && weight(device) < weight(other))) points.push('lighter')
  if (spec(device, 'Network').startsWith('5G') && others.every((other) => spec(other, 'Network') === '4G')) points.push('has 5G')
  if (spec(device, 'Memory card') === 'microSD slot' && others.every((other) => spec(other, 'Memory card') === 'no slot')) points.push('takes a memory card')
  return points
}

function compare(chosen: Device[], store: Stock, wanted: string[]): DeviceAnswer {
  const order = ['Screen', 'Processor', 'Graphics', 'RAM', 'Storage', 'Battery', 'Charging', 'Back camera', 'Front camera', 'Network', 'Memory card', 'Water resistance', 'Software', 'Weight']
  const labels = (wanted.length ? wanted : order).filter((name) => chosen.filter((device) => spec(device, name)).length > 1)
  const parts = [chosen.map(label).join(' vs ')]
  const same = labels.filter((name) => new Set(chosen.map((device) => spec(device, name))).size === 1)
  for (const name of labels.filter((item) => !same.includes(item))) {
    parts.push(`${name}:\n${chosen.map((device) => `- ${device.name}: ${spec(device, name) || 'not in my records'}`).join('\n')}`)
  }
  if (same.length) parts.push(`The same on ${chosen.length === 2 ? 'both' : 'all'}:\n${same.map((name) => `- ${name}: ${spec(chosen[0], name)}`).join('\n')}`)
  if (!wanted.length && new Set(chosen.map((device) => device.type)).size === 1) {
    const wins = chosen
      .map((device) => ({ device, points: strengths(device, chosen.filter((other) => other !== device)) }))
      .filter(({ points }) => points.length)
      .map(({ device, points }) => `- ${device.name}: ${points.join(', ')}`)
    if (wins.length) parts.push(`Where each one is ahead on paper:\n${wins.join('\n')}`)
    const apple = chosen.filter((device) => device.name.startsWith('iPhone')).length
    if (apple && apple < chosen.length) {
      parts.push('iPhones do more with a smaller battery and less RAM, so do not judge those two numbers alone. Choose by the system you prefer, the condition and the price.')
    }
  }
  const stock = stockLine(chosen, store)
  parts.push(`${stock.line}\n${checkNote}`)
  return { reply: parts.join('\n\n'), items: stock.items }
}

function chooseOne(options: Device[], asked: string, store: Stock): DeviceAnswer {
  const newestFirst = [...options].sort((a, b) => (b.year ?? 0) - (a.year ?? 0))
  const shown = newestFirst.slice(0, 12)
  const stock = stockLine(options, store)
  return {
    reply: [
      `There is more than one model called “${asked}”. Which one do you mean?`,
      shown.map((device) => `- ${label(device)}`).join('\n') + (options.length > shown.length ? `\nand ${options.length - shown.length} older ones.` : ''),
      stock.items.length || stock.line.startsWith('On our price list') ? stock.line : '',
    ]
      .filter(Boolean)
      .join('\n\n'),
    items: stock.items,
  }
}

/** Models that differ only by "5G" or by screen size are close enough to answer for the first. */
function settle(options: Device[]) {
  if (options.length === 1) return options[0]
  const base = options.find((device) => options.every((other) => other === device || other.name === `${device.name} 5G`))
  return base ?? null
}

/** Answers questions about named phones and laptops from the store's device library. */
export function answerAboutDevices(message: string, history: ChatMessage[], context: AssistantContext): DeviceAnswer | null {
  const text = message.toLowerCase()
  const thisYear = Number(context.today.slice(0, 4))
  let { mentions, unknown } = findDevices(message)
  const wanted = fields.find((field) => field.match.test(text))?.labels ?? []

  // "What about its battery?" refers to the device named earlier in the chat.
  const pointsBack = /\b(it|its|it's|this|that|they|them|both|the (phone|laptop)|which (one|is|has|of|takes|lasts)|(what|how) about)\b/.test(text)
  const namesBrand = /android|windows|\bmac\b/.test(text) || deviceWords(message).some((word) => brandWords.has(word))
  if (!mentions.length && !unknown.length && text.length < 160 && pointsBack && !namesBrand) {
    for (const item of history.filter(({ role }) => role === 'user').reverse()) {
      const earlier = findDevices(item.content)
      if (earlier.mentions.length || earlier.unknown.length) {
        ;({ mentions, unknown } = earlier)
        break
      }
    }
  }

  if (!mentions.length && !unknown.length) return null

  const missing = unknown.length
    ? `I do not have the specs of the ${unknown.join(' or ')} in my records, so I will not guess.`
    : ''
  if (!mentions.length) return { reply: missing, items: [] }

  const settled = mentions.map((mention) => settle(mention.options))
  const unclear = settled.findIndex((device) => device === null)
  if (unclear >= 0) {
    const answer = chooseOne(mentions[unclear].options, mentions[unclear].asked, context)
    return { ...answer, reply: [missing, answer.reply].filter(Boolean).join('\n\n') }
  }
  const chosen = [...new Set(settled.filter((device) => device !== null))].slice(0, 3)

  let answer: DeviceAnswer
  if (chosen.length > 1) {
    answer = compare(chosen, context, wanted)
  } else {
    const device = chosen[0]
    const lines = wanted.map((name) => (spec(device, name) ? `- ${name}: ${spec(device, name)}` : '')).filter(Boolean)
    if (wanted.length) {
      const stock = stockLine([device], context)
      answer = {
        reply: [
          lines.length
            ? `${label(device)}\n${lines.join('\n')}`
            : `I do not have the ${wanted[0].toLowerCase()} details of the ${device.name} in my records, so I will not guess.`,
          `${stock.line}${lines.length ? `\n${checkNote}` : ''}`,
        ].join('\n\n'),
        items: stock.items,
      }
    } else {
      answer = describe(device, context, thisYear, message)
    }
  }
  return { ...answer, reply: [missing, answer.reply].filter(Boolean).join('\n\n') }
}
