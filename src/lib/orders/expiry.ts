/** Zero means unpaid orders are never cancelled. One day is not offered: Mercado Pago needs longer for cash payments. */
export const ORDER_EXPIRY_DAYS_OPTIONS = [2, 3, 5, 7, 0] as const;
export const DEFAULT_ORDER_EXPIRY_DAYS = 3;

/** Mercado Pago can take two hours to confirm a payment made at the last minute. */
export const PAYMENT_CONFIRMATION_GRACE_MINUTES = 180;

export function parseOrderExpiryDays(value: unknown): number {
  if (value === undefined || value === null || value === '') return DEFAULT_ORDER_EXPIRY_DAYS;
  const days = Number(value);
  return (ORDER_EXPIRY_DAYS_OPTIONS as readonly number[]).includes(days) ? days : DEFAULT_ORDER_EXPIRY_DAYS;
}

export function getPaymentDeadline(createdAt: Date | null, days: number): Date | null {
  return createdAt && days > 0 ? new Date(createdAt.getTime() + days * 86_400_000) : null;
}
