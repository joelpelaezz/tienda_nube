import { isSellablePrice } from './products/pricing';

/** Stored in orders.payment_method. Older orders have none. */
export const PAYMENT_METHOD_LABELS = {
  mercadopago: 'Mercado Pago',
  transferencia: 'Transferencia',
  whatsapp: 'A coordinar por WhatsApp',
} as const;
export type CheckoutPaymentMethod = keyof typeof PAYMENT_METHOD_LABELS;

export function isCheckoutPaymentMethod(value: unknown): value is CheckoutPaymentMethod {
  return typeof value === 'string' && Object.hasOwn(PAYMENT_METHOD_LABELS, value);
}

/**
 * C4-TRACE: single rule for what a transfer costs, used by the store, the cart and the order.
 * `price` already includes the offer. The product's own transfer price wins over the general discount.
 */
export function getTransferPriceCents(price: number, productTransferPrice?: number | null, discountPercent?: number | null): number {
  const transferPrice = isSellablePrice(productTransferPrice)
    ? productTransferPrice
    : Math.round(price * (1 - (discountPercent ?? 0) / 100));
  return isSellablePrice(transferPrice) ? Math.min(price, transferPrice) : price;
}

export function getCheckoutTotals(
  items: Array<{ price: number; transferPrice?: number | null; quantity: number }>,
  { method, transferDiscountPercent, coupon }: {
    method: CheckoutPaymentMethod;
    transferDiscountPercent: number | null;
    coupon?: { type: 'percent' | 'fixed'; discountValue: number } | null;
  },
) {
  const unitPrices = items.map((item) => (
    method === 'transferencia' ? getTransferPriceCents(item.price, item.transferPrice, transferDiscountPercent) : item.price
  ));
  const subtotal = items.reduce((sum, item, index) => sum + unitPrices[index] * item.quantity, 0);
  const discount = !coupon ? 0 : coupon.type === 'percent'
    ? Math.round(subtotal * (coupon.discountValue / 100))
    : Math.min(coupon.discountValue, subtotal);
  return { unitPrices, subtotal, discount, total: subtotal - discount };
}

/** Methods that create an order, checked by the checkout page and again by the server. */
export function getCheckoutMethods(
  activeMethodIds: string[],
  settings: { paymentWhatsappEnabled: boolean; whatsappCheckoutEnabled: boolean; whatsappOrderMode: string; whatsappNumber: string },
): CheckoutPaymentMethod[] {
  const methods: CheckoutPaymentMethod[] = [];
  if (activeMethodIds.includes('mercadopago')) methods.push('mercadopago');
  if (activeMethodIds.includes('transferencia')) methods.push('transferencia');
  if (settings.paymentWhatsappEnabled && settings.whatsappCheckoutEnabled && settings.whatsappNumber && settings.whatsappOrderMode !== 'quick') {
    methods.push('whatsapp');
  }
  return methods;
}
