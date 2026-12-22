/** Short, general buying and care advice the built-in responder can give without an AI service. */
export type DeviceType = 'phone' | 'laptop'

interface Need {
  type: DeviceType
  match: RegExp
  title: string
  advice: string[]
  /** Names from the device library that suit this need. */
  examples: string[]
}

const needs: Need[] = [
  {
    type: 'laptop',
    match: /gam(e|es|er|ing)\b/,
    title: 'For gaming on a laptop',
    advice: [
      'The graphics chip matters most: look for an Nvidia GTX or RTX, not only Intel UHD or Iris graphics.',
      '16 GB of RAM and a 512 GB SSD or larger.',
      'A screen of 120 Hz or more makes fast games smoother.',
      'Test it under load if you can, because gaming laptops run hot and drain the battery fast.',
    ],
    examples: ['Lenovo Legion Y540', 'Lenovo Legion 5 Gen 7', 'Lenovo Legion Pro 5i Gen 8'],
  },
  {
    type: 'laptop',
    match: /program|coding|\bcode\b|developer|software engineer|web design|data (science|analysis)/,
    title: 'For programming',
    advice: [
      '16 GB of RAM is comfortable. 8 GB works for learning and web projects.',
      'An SSD, 256 GB or larger. Never a hard drive only.',
      'Intel Core i5 or i7 from the 8th generation up, AMD Ryzen 5 or 7, or any Apple M chip.',
      'A Full HD (1920 × 1080) screen and a keyboard you like. iPhone apps can only be built on a Mac.',
    ],
    examples: ['Lenovo ThinkPad T480', 'HP EliteBook 840 G6', 'Dell Latitude 5510', 'MacBook Air 13-inch (M1, 2020)'],
  },
  {
    type: 'laptop',
    match: /edit|design|photoshop|premiere|render|autocad|architect|engineer|music production|3d/,
    title: 'For video editing, design and engineering work',
    advice: [
      '16 GB of RAM at least, 32 GB for 4K video or big 3D files.',
      'A separate Nvidia or AMD graphics chip, or an Apple M chip.',
      'A 512 GB SSD or larger, because video fills storage fast.',
      'AutoCAD, SolidWorks and similar programs run best on Windows, so check before choosing a Mac.',
    ],
    examples: ['MacBook Pro 14-inch (2021)', 'MacBook Pro 16-inch (2019)', 'Dell Precision 5540', 'HP ZBook 15 G6'],
  },
  {
    type: 'laptop',
    match: /student|school|university|assignment|study|learning|office|business|work|typing|excel|accounting|zoom/,
    title: 'For school, office and everyday work',
    advice: [
      '8 GB of RAM and a 256 GB SSD handle Word, Excel, browsing and Zoom well.',
      'Intel Core i5 from the 8th generation up, or AMD Ryzen 5, so it can run Windows 11 properly.',
      'A 13 or 14-inch laptop is easier to carry. A 15.6-inch one is better for a desk.',
      'Used business laptops such as Latitude, EliteBook and ThinkPad are strong and easy to repair.',
    ],
    examples: ['Dell Latitude 5410', 'HP EliteBook 840 G5', 'Lenovo ThinkPad T490', 'MacBook Air 13-inch (M1, 2020)'],
  },
  {
    type: 'phone',
    match: /gam(e|es|er|ing)\b|pubg|call of duty|codm|free fire/,
    title: 'For gaming on a phone',
    advice: [
      'A strong processor comes first: Snapdragon 8 series, Dimensity 8000 or 9000 series, or Apple A15 and newer.',
      '8 GB of RAM or more on Android. iPhones need less.',
      'A 120 Hz screen and a battery of 5,000 mAh or more on Android.',
      '128 GB of storage at least, because big games take many gigabytes.',
    ],
    examples: ['iPhone 13 Pro', 'Samsung Galaxy S23 Ultra', 'Infinix GT 20 Pro', 'OnePlus 11'],
  },
  {
    type: 'phone',
    match: /camera|photo|picture|video|content creat|vlog|tiktok|selfie|snap/,
    title: 'For photos and videos on a phone',
    advice: [
      'Megapixels are not everything. Sensor size, stabilisation (OIS) and the maker’s processing matter more.',
      'iPhones are very strong for video. Pixel phones are strong for photos. Galaxy S Ultra phones are best for zoom.',
      'Choose 128 GB or more, and 256 GB if you record a lot of 4K video.',
    ],
    examples: ['iPhone 13 Pro', 'iPhone 14 Pro', 'Google Pixel 7 Pro', 'Samsung Galaxy S22 Ultra'],
  },
  {
    type: 'phone',
    match: /battery|long last|lasting/,
    title: 'For long battery life on a phone',
    advice: [
      'On Android, look for 5,000 mAh or more.',
      'Among iPhones, the Plus and Pro Max models last longest.',
      'On a used phone, battery health matters as much as size. 85% or more is good.',
      'Fast charging (25W and up) helps when power is short.',
    ],
    examples: ['Samsung Galaxy A15', 'Tecno Spark 40', 'Samsung Galaxy A54 5G', 'iPhone 13 Pro Max'],
  },
  {
    type: 'phone',
    match: /student|school|everyday|normal use|daily|whatsapp|social media|parent|mother|father|\bmum\b|\bdad\b|child|kid|business|work|affordable|cheap|budget/,
    title: 'For everyday use on a phone',
    advice: [
      '4 GB of RAM is the least to accept on Android; 6 or 8 GB stays smooth for longer.',
      '128 GB of storage is a safe choice. 64 GB fills up quickly with WhatsApp media.',
      'A 5,000 mAh battery and 4G or 5G support.',
      'Prefer a phone that still gets updates, so banking apps keep working.',
    ],
    examples: ['Samsung Galaxy A15', 'Redmi Note 13', 'Tecno Camon 20', 'iPhone 11'],
  },
]

const general: Record<DeviceType, Omit<Need, 'match'>> = {
  phone: {
    type: 'phone',
    title: 'How to choose a phone',
    advice: [
      'RAM: 6 or 8 GB on Android stays smooth for years.',
      'Storage: 128 GB or more. iPhones and many newer phones have no memory card slot.',
      'Battery: about 5,000 mAh on Android, or 85% health and above on a used iPhone.',
      'Updates: the newer the model, the longer your apps keep working.',
    ],
    examples: ['iPhone 13', 'Samsung Galaxy A54 5G', 'Google Pixel 7', 'Redmi Note 13'],
  },
  laptop: {
    type: 'laptop',
    title: 'How to choose a laptop',
    advice: [
      'Processor: Intel Core i5 from the 8th generation up, AMD Ryzen 5, or an Apple M chip.',
      'RAM: 8 GB for normal work, 16 GB for programming, design or many tabs.',
      'Storage: an SSD, 256 GB or more. A hard drive makes even a good laptop slow.',
      'Screen: Full HD (1920 × 1080). Many cheaper used laptops have the lower 1366 × 768.',
    ],
    examples: ['Dell Latitude 5410', 'HP EliteBook 840 G5', 'Lenovo ThinkPad T480', 'MacBook Air 13-inch (M1, 2020)'],
  },
}

export function deviceTypeIn(text: string): DeviceType | null {
  if (/laptop|notebook|macbook|\bpc\b|computer|latitude|thinkpad|elitebook|probook/.test(text)) return 'laptop'
  if (/phone|android|smartphone/.test(text)) return 'phone'
  return null
}

/** The use a shopper mentions, such as gaming or school. */
export function needFor(message: string, type: DeviceType | null) {
  const text = message.toLowerCase()
  return needs.find((item) => (!type || item.type === type) && item.match.test(text)) ?? null
}

/** Advice for "best laptop for school" or "which phone should I buy for photos". */
export function buyingAdvice(message: string) {
  const text = message.toLowerCase()
  const type = deviceTypeIn(text)
  const wantsAdvice =
    /\bbest\b|recommend|suggest|\badvi[cs]e\b|which .{0,30}(should|can|do|is good|to buy)|should i (buy|get)|what .{0,20}(should|to) (i )?(buy|get)|how (do|to|can) .{0,12}choose|good .{0,20}(phone|laptop|pc|computer)|(phone|laptop|pc|computer).{0,20}\b(for|to)\b/.test(text)
  if (!wantsAdvice) return null
  const need = needFor(text, type)
  if (need) return need
  return type ? general[type] : null
}

const guides: { match: RegExp; reply: string }[] = [
  {
    match: /windows (10|11)/,
    reply:
      'Windows 11 officially needs an Intel Core processor from the 8th generation up, or an AMD Ryzen 2000 series or newer, plus 4 GB of RAM and TPM 2.0. Microsoft ended free support for Windows 10 in October 2025, so prefer a laptop that can run Windows 11.',
  },
  {
    match: /generation|\bgen\b|\bi[3579]\b|core i|ryzen|celeron|pentium|which processor|what.{0,12}processor|\bcpu\b/,
    reply:
      'How to read a laptop processor:\n- Celeron and Pentium are for light use only. Core i3 is basic, i5 suits most people, i7 and i9 are for heavy work.\n- The first digits after the dash show the generation: i5-8250U is 8th generation, i5-1135G7 is 11th.\n- A newer i5 is often faster than an old i7. An 8th generation i5 has four cores, while most 7th generation laptop i5 chips have two.\n- Letters: U saves battery, H is for performance.\n- AMD Ryzen 3, 5 and 7 sit close to Core i3, i5 and i7. Apple M chips are fast and save battery.',
  },
  {
    match: /\bssd\b|hard (drive|disk)|\bhdd\b|nvme/,
    reply:
      'An SSD is much faster than a hard drive (HDD). The laptop starts in seconds, programs open quickly and there are no moving parts to break when it is shaken. An NVMe SSD is faster still than a SATA one. For most people, 256 GB of SSD is better than 1 TB of hard drive. Changing a hard drive to an SSD is also the best upgrade for a slow laptop.',
  },
  {
    match: /(how much|enough|what is|what's|mean|need|more).{0,25}\bram\b|\bram\b.{0,25}(enough|mean|need|do|for)/,
    reply:
      'RAM is the working space for apps that are open. Storage is where files are kept.\n- Android phones: 4 GB is the least to accept, 6 or 8 GB is comfortable.\n- iPhones manage well with less, so do not compare them by RAM alone.\n- Laptops: 8 GB for normal work, 16 GB for programming, design or many browser tabs.\n“Extended” or “virtual” RAM on a phone borrows storage and is much slower than real RAM.',
  },
  {
    match: /(slow|hang|hanging|freez|lagg?ing|\blag\b)/,
    reply:
      'If a device is slow or freezes:\n- Restart it, then install the latest updates.\n- Free some storage. Phones and laptops slow down when storage is almost full.\n- Remove apps you do not use, and stop programs that open at startup.\n- On a laptop with a hard drive, changing to an SSD makes the biggest difference, then adding RAM.\n- If it still freezes, back up your files and do a factory reset. If that does not help, the hardware needs checking.',
  },
  {
    match: /(over ?heat|\bhot\b|heating)/,
    reply:
      'If a phone or laptop gets hot:\n- Stop using it while it charges, and take off a thick case.\n- Close heavy games and apps, and keep it out of the sun.\n- Use the right charger and a good cable.\n- For a laptop, use it on a hard surface and have the fan cleaned.\nStop using it at once if the battery swells, smells or lifts the screen. A swollen battery is dangerous and must be replaced.',
  },
  {
    match: /(not|won'?t|doesn'?t|isn'?t|stopped|refus).{0,15}charg/,
    reply:
      'If it will not charge:\n- Try another cable, charger and socket.\n- Look in the charging port with a light. Pocket dust is a common cause; remove it gently with a dry wooden or plastic pick, with the device off.\n- Leave it on the charger for 30 minutes if the battery is empty.\n- Force a restart.\nIf nothing changes, the port or the battery probably needs repair.',
  },
  {
    match: /(water|liquid).{0,25}(damage|fell|drop|inside|enter|got)|(fell|drop|dropped).{0,20}water/,
    reply:
      'If it got wet:\n- Switch it off at once and do not charge it.\n- Remove the case, SIM and memory card, and dry the outside.\n- Leave it in moving dry air for at least 24 to 48 hours. Rice does not help much and can leave dust in the ports.\n- Have a technician open and clean it, because water causes damage later even if it turns on.',
  },
  {
    match: /\bip ?\d\d\b|water ?(proof|resist)/,
    reply:
      'IP ratings show protection when the phone was new:\n- IP53 or IP54: dust and light splashes.\n- IP67: up to 1 metre of fresh water for 30 minutes.\n- IP68: deeper than 1 metre, as the maker states.\nThe seal gets weaker with age, falls and repairs, so treat any used phone as not waterproof.',
  },
  {
    match: /\b(5g|4g|lte)\b/,
    reply:
      '5G is faster than 4G, but only where your network has 5G coverage. A 5G phone still works on 4G everywhere else. If your area has no 5G, a good 4G phone is fine; if you plan to keep the phone for years, 5G is worth having. When buying a phone from abroad, make sure it is network unlocked.',
  },
  {
    match: /\be ?sim\b|dual sim|network lock|unlock|locked/,
    reply:
      'About SIMs and locks:\n- “Network unlocked” or “factory unlocked” means the phone works with any network. A locked phone only works with one company abroad.\n- iPhones from the US, from the iPhone 14 on, have no SIM tray and use eSIM only. Ask your network about eSIM before you buy one.\n- On an iPhone, check Settings, General, About. “No SIM restrictions” means it is unlocked.',
  },
  {
    match: /oled|amoled|\blcd\b|\bips\b|refresh rate|\bhz\b/,
    reply:
      'About screens:\n- OLED and AMOLED show true black and richer colour, and save power with dark mode. They cost more to replace, and very old ones can show burn-in marks.\n- LCD and IPS are cheaper to repair and still look good.\n- Refresh rate: 60 Hz is normal, 90 or 120 Hz makes scrolling and games smoother but can use more battery.',
  },
  {
    match: /(uk|us|foreign|fairly|naija|nigerian) ?-?used|refurbish|second ?hand|brand new or/,
    reply:
      'What the condition words usually mean:\n- Brand new: sealed and never used.\n- Refurbished: checked and repaired, sometimes with changed parts.\n- UK or US used: used abroad, then brought in.\n- Nigerian used: used here before.\nFor any used device, check the battery, screen, cameras, charging and the IMEI or serial number. Our listings state the condition of each item.',
  },
  {
    match: /(iphone|ios).{0,20}(or|vs|versus|better).{0,20}(android|samsung)|android.{0,20}(or|vs|versus|better).{0,20}(iphone|ios)/,
    reply:
      'iPhone or Android?\n- iPhone: long software support, strong video, good resale value, simple to use. Repairs and storage cost more, and there is no memory card slot.\n- Android: more choice at every price, bigger batteries, faster charging, and some models take a memory card. Support length depends on the maker; Samsung and Google are the longest.\nTell me your budget and what you use it for most, and I can narrow it down.',
  },
  {
    match: /(mac|macbook|macos).{0,20}(or|vs|versus|better).{0,20}(windows|laptop|pc|hp|dell)|windows.{0,20}(or|vs|versus|better).{0,20}mac/,
    reply:
      'Mac or Windows laptop?\n- MacBooks with an M chip are quiet, fast and last long on battery. RAM and storage cannot be upgraded later, and some engineering programs and many games do not run on them.\n- Windows laptops give more choice and cheaper repairs, and many let you add RAM or change the SSD.\nFor engineering, accounting software or gaming, choose Windows. For writing, design, video or building iPhone apps, a MacBook is a strong choice.',
  },
  {
    match: /power ?bank|\bmah\b/,
    reply:
      'About power banks and mAh:\n- mAh shows how much charge a battery holds. A power bank delivers roughly 60 to 70% of the number printed on it.\n- A 10,000 mAh power bank fills most phones about once or twice; 20,000 mAh about three times.\n- For fast charging, check the output in watts. A laptop needs USB-C Power Delivery of 45W to 65W or more.\n- Airlines usually allow up to 100 Wh (about 27,000 mAh) in hand luggage only.',
  },
  {
    match: /fast charg|charger|\bwatt/,
    reply:
      'About chargers:\n- The device takes only the power it can handle, so a stronger charger from a good brand is safe.\n- Fast charging needs a charger, cable and phone that support the same standard, such as USB Power Delivery for iPhone, Pixel and Samsung.\n- Laptops need the right watts: usually 45W or 65W, and more for gaming laptops.\n- Avoid very cheap copies. They are the ones that damage batteries.',
  },
  {
    match: /smart ?watch|fitness band|apple watch/,
    reply:
      'Choosing a smartwatch:\n- Check that it works with your phone. Apple Watch needs an iPhone, and Galaxy Watch 4 and newer need Android.\n- Simple fitness watches last a week or more per charge; full smartwatches last one or two days.\n- Look for heart rate, GPS and water resistance if you exercise with it.',
  },
  {
    match: /ear ?(buds|pods|phones?)|airpods|head(phone|set)/,
    reply:
      'Choosing earphones:\n- Active noise cancelling (ANC) reduces outside noise; it helps in traffic or near a generator.\n- Look for 5 hours or more per charge, plus the case.\n- For calls, ask about the microphone. For gym or rain, look for IPX4 or better.\n- AirPods work with Android but lose some features.',
  },
  {
    match: /factory reset|before (selling|i sell)|transfer|back ?up/,
    reply:
      'Moving to another phone:\n- iPhone: put the new phone near the old one and follow Quick Start, or restore from an iCloud backup.\n- Android: use Google backup, or Smart Switch for Samsung.\n- Move WhatsApp from Settings, Chats, Chat backup or Transfer chats.\nBefore you sell the old one, back up, sign out of iCloud or your Google account, then factory reset it.',
  },
  {
    match: /virus|hacked|malware|spam|pop ?-?up/,
    reply:
      'If you think a device has a virus:\n- Remove apps you do not know, and only install from the App Store or Play Store.\n- Run a scan with Play Protect on Android or Windows Security on a laptop.\n- Install updates, change your important passwords and turn on two-step verification.\n- If the problem stays, back up your files and do a factory reset.',
  },
  {
    match: /storage.{0,20}(full|space|enough)|how much storage|(64|128|256) ?gb.{0,15}(enough|or)/,
    reply:
      'How much storage to choose:\n- Phone: 128 GB suits most people. Choose 256 GB for lots of video or games. 64 GB fills up quickly.\n- Laptop: 256 GB SSD for school and office, 512 GB or more for video, design or games.\nTo free space, clear WhatsApp media, delete large videos, and move photos to Google Photos, iCloud or a drive.',
  },
  {
    match: /(crack|broken|bad|replace).{0,15}screen|screen.{0,15}(crack|broken|black|line|flicker|replace)/,
    reply:
      'For a damaged screen:\n- Back up your data soon, because cracks can spread and touch can stop working.\n- Original or service-pack screens cost more but look and respond better than copies. OLED screens cost more than LCD ones.\n- On newer iPhones, a non-genuine screen can show a warning and turn off True Tone.\nCompare the repair price with the value of the phone before you decide.',
  },
]

export function findGuide(message: string) {
  const text = message.toLowerCase()
  return guides.find((guide) => guide.match.test(text))?.reply ?? null
}

/** Lets a test check that every suggested model exists in the library. */
export const suggestedModels = [...needs, ...Object.values(general)].flatMap((need) => need.examples)
