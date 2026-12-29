import { getWithdrawalCode } from '@/lib/withdrawal';
import { formatPrice } from '@/lib/utils/format';

/**
 * Notifications are read from the pending work itself, not stored: each one disappears
 * when the merchant ships the order, answers the message or restocks the product.
 */
export const NOTIFICATION_KINDS = [
  { value: 'pedidos', label: 'Pedidos', icon: 'bag', permission: 'orders.view' },
  { value: 'mensajes', label: 'Mensajes', icon: 'mail', permission: 'customers' },
  { value: 'pagos', label: 'Pagos', icon: 'alert', permission: 'orders.manage' },
  { value: 'stock', label: 'Stock', icon: 'layers', permission: 'stock' },
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number]['value'];

export type AdminNotification = {
  id: string;
  kind: NotificationKind;
  title: string;
  detail: string;
  href: string;
  /** ISO date, so it survives the trip to the browser. */
  date: string;
};

export type NotificationSources = {
  orders: { id: number; orderNumber: string; status: string; total: number; paymentMethod: string | null; customer: string | null; date: Date }[];
  messages: { id: number; name: string; message: string; date: Date }[];
  paymentIssues: { paymentId: string; reason: string; orderId: number | null; orderNumber: string | null; date: Date }[];
  outOfStock: { key: string; productId: number; name: string; date: Date }[];
};

const PAYMENT_ISSUE_LABELS: Record<string, string> = {
  refund: 'reintegro',
  reservation_error: 'reserva inconsistente',
  chargeback: 'contracargo',
  provider_state: 'estado del proveedor requiere revisión',
  provider_id_mismatch: 'identificador del proveedor inconsistente',
  invalid_reference: 'referencia inválida o ausente',
  unknown_order: 'pedido desconocido',
  payment_mismatch: 'importe o moneda inconsistente',
  invalid_refund: 'importe de reintegro inválido',
};

export function getPaymentIssueLabel(reason: string | null): string {
  return (reason && PAYMENT_ISSUE_LABELS[reason]) || 'pago tardío o adicional';
}

function getOrderTitle({ orderNumber, status, paymentMethod }: NotificationSources['orders'][number]): string {
  if (status === 'confirmed') return `Pedido ${orderNumber} pagado: falta empaquetarlo`;
  if (paymentMethod === 'transferencia') return `Pedido ${orderNumber}: revisá si llegó la transferencia`;
  if (paymentMethod === 'whatsapp') return `Pedido ${orderNumber}: coordinalo por WhatsApp`;
  return `Pedido ${orderNumber} pendiente de pago`;
}

function shorten(text: string): string {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > 120 ? `${line.slice(0, 120).trimEnd()}…` : line;
}

export function buildNotifications(sources: NotificationSources): AdminNotification[] {
  const items: AdminNotification[] = [
    ...sources.orders.map((order) => ({
      // The status is part of the id: a payment is news even if the order was already seen.
      id: `order-${order.id}-${order.status}`,
      kind: 'pedidos' as const,
      title: getOrderTitle(order),
      detail: [order.customer, formatPrice(order.total)].filter(Boolean).join(' · '),
      href: `/admin/ventas/${order.id}`,
      date: order.date.toISOString(),
    })),
    ...sources.messages.map((message) => ({
      id: `message-${message.id}`,
      kind: 'mensajes' as const,
      title: `${getWithdrawalCode(message.message) ? 'Arrepentimiento' : 'Mensaje'} de ${message.name}`,
      detail: shorten(message.message),
      href: `/admin/clientes/mensajes?mensaje=${message.id}`,
      date: message.date.toISOString(),
    })),
    ...sources.paymentIssues.map((issue) => ({
      id: `payment-${issue.paymentId}-${issue.reason}`,
      kind: 'pagos' as const,
      title: `Pago para revisar: ${getPaymentIssueLabel(issue.reason)}`,
      detail: `${issue.orderNumber ? `Pedido ${issue.orderNumber}` : 'Sin pedido vinculado'} · pago ${issue.paymentId}`,
      href: issue.orderId ? `/admin/ventas/${issue.orderId}` : '/admin/ventas',
      date: issue.date.toISOString(),
    })),
    ...sources.outOfStock.map((product) => ({
      id: `stock-${product.key}`,
      kind: 'stock' as const,
      title: `${product.name} se quedó sin stock`,
      detail: 'Se vendió la última unidad',
      href: `/admin/productos/${product.productId}`,
      date: product.date.toISOString(),
    })),
  ];
  return items.sort((a, b) => b.date.localeCompare(a.date));
}

export function countUnseen(items: { date: string }[], seenAt: string | null): number {
  return seenAt ? items.filter((item) => item.date > seenAt).length : items.length;
}
