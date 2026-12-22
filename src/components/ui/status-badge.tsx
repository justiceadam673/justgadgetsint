const tone: Record<string, string> = {
  PAID: 'ok', DELIVERED: 'ok', SHIPPED: 'info', PROCESSING: 'ok', READY_FOR_DISPATCH: 'ok',
  PENDING: 'warn', AWAITING_PAYMENT: 'warn', UNPAID: 'warn', ABANDONED: 'warn',
  CANCELLED: 'bad', FAILED: 'bad', REFUNDED: 'bad',
}
// Orders only show paid, shipped and received; the stored names are older.
const labels: Record<string, string> = { PROCESSING: 'paid', READY_FOR_DISPATCH: 'paid', DELIVERED: 'received' }
export function statusLabel(status: string) {
  return labels[status] ?? status.replace(/_/g, ' ').toLowerCase()
}
export function StatusBadge({ status }: { status: string }) {
  return <span className={`jg-badge jg-${tone[status] || 'info'}`}>{statusLabel(status)}</span>
}
