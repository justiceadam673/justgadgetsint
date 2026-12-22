/** Dates are always shown in the store's own time zone, wherever the server runs. */
const timeZone = 'Africa/Lagos'

export function formatDate(value: Date | string) {
  return new Date(value).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', timeZone })
}

export function formatDateTime(value: Date | string) {
  return new Date(value).toLocaleString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone })
}

export function storeGreeting(now = new Date()) {
  const hour = Number(now.toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone }))
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
}
