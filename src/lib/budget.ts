/** Reads "under 300k", "₦300,000" or "1.2m" as an amount in naira. */
export function readBudget(message: string) {
  const match = message
    .toLowerCase()
    .match(/(₦|ngn|naira|under|below|budget(?: of| is)?|less than|up to|max(?:imum)?)?\s*₦?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|m|million|thousand)?\b/)
  if (!match || (!match[1] && !match[3])) return null
  const unit = match[3]?.startsWith('m') ? 1_000_000 : match[3] ? 1_000 : 1
  const amount = Number(match[2].replace(/,/g, '')) * unit
  return amount >= 1_000 ? amount : null
}
