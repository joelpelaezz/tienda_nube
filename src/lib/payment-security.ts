import { createHmac, timingSafeEqual } from 'crypto';

// C4-TRACE: shared fail-closed primitives for payment identity, amounts and cron bounds.
export function parsePositiveId(value: unknown): number | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value);
  if (!/^[1-9]\d*$/.test(text)) return null;
  const id = Number(text);
  return Number.isSafeInteger(id) && id <= 2147483647 ? id : null;
}

export function verifyMercadoPagoSignature({ secret, signature, requestId, dataId }: {
  secret: string | undefined; signature: string | null; requestId: string | null; dataId: string | null;
}): boolean {
  if (!secret?.trim() || !signature || !requestId || !dataId || !/^[a-zA-Z0-9]+$/.test(dataId)) return false;
  const fields = new Map<string, string>();
  for (const part of signature.split(',')) {
    const match = /^\s*(ts|v1)\s*=\s*([^\s,]+)\s*$/.exec(part);
    if (!match || fields.has(match[1])) return false;
    fields.set(match[1], match[2]);
  }
  const ts = fields.get('ts');
  const hash = fields.get('v1');
  if (!ts || !/^\d+$/.test(ts) || !hash || !/^[a-fA-F0-9]{64}$/.test(hash)) return false;
  const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`;
  const expected = createHmac('sha256', secret).update(manifest).digest();
  return timingSafeEqual(expected, Buffer.from(hash, 'hex'));
}

// C4-TRACE: fulfillment is only attempted once, for a new unrefunded payment on an unpaid pending order.
export function classifyPayment(order: { status: string; mpPaymentId: string | null }, paymentId: string, refundedAmount: number, hasOtherPayment = false) {
  const legacyReplay = order.mpPaymentId === paymentId;
  const exception = order.status !== 'pending' || !!order.mpPaymentId || hasOtherPayment;
  return {
    reconciliationReason: refundedAmount > 0 ? 'refund' : exception && !legacyReplay ? 'late_or_duplicate' : null,
    mayFulfill: refundedAmount === 0 && !exception,
  };
}

export function parseExpiryAge(value: string | null): number | null {
  if (value === null) return 30;
  if (!/^[1-9]\d*$/.test(value)) return null;
  const age = Number(value);
  return Number.isSafeInteger(age) && age >= 30 && age <= 11520 ? age : null;
}
