const tone: Record<string, string> = {
  PAID: 'ok', DELIVERED: 'ok', SHIPPED: 'info', PROCESSING: 'info', READY_FOR_DISPATCH: 'info',
  PENDING: 'warn', AWAITING_PAYMENT: 'warn', UNPAID: 'warn', ABANDONED: 'warn',
  CANCELLED: 'bad', FAILED: 'bad', REFUNDED: 'bad',
}
export function StatusBadge({ status }: { status: string }) {
  return <span className={`jg-badge jg-${tone[status] || 'info'}`}>{status.replace(/_/g, ' ').toLowerCase()}</span>
}
