import { PAID_STATUSES, getStatusLabel, isOrderStatus, type OrderStatus } from './status';

const STATUS_TEXTS: Record<OrderStatus, string> = {
  pending: 'Todavía no registramos el pago de este pedido.',
  confirmed: 'Recibimos tu pago. Ya estamos por preparar tu pedido.',
  packed: 'Tu pedido está listo para salir.',
  shipped: 'Tu pedido está en camino.',
  delivered: 'Entregamos tu pedido. ¡Gracias por tu compra!',
  cancelled: 'Este pedido está cancelado.',
};

export function getCustomerStatusText({ status, expired }: { status: string; expired: boolean }): string {
  if (status === 'cancelled' && expired) return 'Cancelamos este pedido porque no recibimos el pago a tiempo.';
  return isOrderStatus(status) ? STATUS_TEXTS[status] : '';
}

/** Null when the order will not advance (cancelled) or its status is unknown. */
export function getProgress(status: string): { label: string; done: boolean }[] | null {
  if (!isOrderStatus(status) || status === 'cancelled') return null;
  const reached = PAID_STATUSES.indexOf(status);
  return PAID_STATUSES.map((step, index) => ({ label: getStatusLabel(step), done: index <= reached }));
}

export type PaymentAction = 'transfer' | 'mercadopago' | 'overdue' | null;

/** What the customer can do to pay. It follows the same rules as the route that creates the Mercado Pago order. */
export function getPaymentAction(
  order: { status: string; paymentMethod: string | null },
  { deadline, now, canTransfer, canPayOnline }: { deadline: Date | null; now: Date; canTransfer: boolean; canPayOnline: boolean },
): PaymentAction {
  if (order.status !== 'pending') return null;
  if (deadline && deadline <= now) return 'overdue';
  if (order.paymentMethod === 'transferencia') return canTransfer ? 'transfer' : null;
  if (order.paymentMethod === 'mercadopago' || order.paymentMethod === null) return canPayOnline ? 'mercadopago' : null;
  return null;
}
