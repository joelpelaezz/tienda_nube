import type { EmailMessage } from '@/lib/email';
import { getGreeting, renderEmail } from '@/lib/email-template';
import { PAYMENT_METHOD_LABELS, isCheckoutPaymentMethod } from '@/lib/checkout-totals';
import { formatDateTime, formatPrice } from '@/lib/utils/format';
import { ORDER_STATUSES, isOrderStatus } from './status';

/**
 * `received` is only for orders paid outside the site: a Mercado Pago buyer goes straight to pay,
 * so the first email is the one that confirms the payment.
 */
export type CustomerEmailEvent = 'received' | 'paid' | 'shipped' | 'cancelled' | 'expired';
export type MerchantEmailEvent = 'received' | 'paid';

export type OrderEmailData = {
  id: number;
  orderNumber: string;
  total: number;
  discount: number | null;
  shippingCost: number | null;
  shippingName: string | null;
  paymentMethod: string | null;
  customerName: string | null;
  customerLastName: string | null;
  customerEmail: string;
  customerPhone: string | null;
  shippingAddress: string | null;
  postalCode: string | null;
  /** Limit to pay, or null when the order does not expire. */
  deadline: Date | null;
  items: { name: string; variant: string | null; quantity: number; unitPrice: number }[];
};

type Store = { storeName: string; storeEmail: string; siteUrl: string };

/** What the customer should know about a status chosen in the admin. Null for internal steps and corrections. */
export function getCustomerEmailEvent(from: string, to: string): CustomerEmailEvent | null {
  if (!isOrderStatus(from) || !isOrderStatus(to) || ORDER_STATUSES.indexOf(to) <= ORDER_STATUSES.indexOf(from)) return null;
  if (to === 'cancelled' || to === 'shipped') return to;
  return from === 'pending' && (to === 'confirmed' || to === 'packed') ? 'paid' : null;
}

/** Test buyers of Mercado Pago do not exist, and bounced emails harm the sender's reputation. */
export const isDeliverable = (email: string | null | undefined): email is string =>
  Boolean(email && /^\S+@\S+\.\S+$/.test(email) && !/@testuser\.com$/i.test(email));

function getSummary(order: OrderEmailData): string[] {
  return [
    ...order.items.map((item) => `${item.quantity} × ${item.name}${item.variant ? ` (${item.variant})` : ''}: ${formatPrice(item.unitPrice * item.quantity)}`),
    ...(order.discount ? [`Descuento: −${formatPrice(order.discount)}`] : []),
    ...(order.shippingName || order.shippingCost
      ? [`Envío${order.shippingName ? ` (${order.shippingName})` : ''}: ${order.shippingCost ? formatPrice(order.shippingCost) : 'sin cargo'}`]
      : []),
    `Total: ${formatPrice(order.total)}`,
    ...(isCheckoutPaymentMethod(order.paymentMethod) ? [`Medio de pago: ${PAYMENT_METHOD_LABELS[order.paymentMethod]}`] : []),
  ];
}

export function buildCustomerEmail(event: CustomerEmailEvent, order: OrderEmailData, store: Store): EmailMessage {
  const isTransfer = order.paymentMethod === 'transferencia';
  const { orderNumber } = order;
  const contents: Record<CustomerEmailEvent, { subject: string; intro: string }> = {
    received: {
      subject: `Recibimos tu pedido ${orderNumber}`,
      intro: (isTransfer
        ? 'Tu pedido quedó registrado. Hacé la transferencia y lo preparamos apenas la recibamos.'
        : 'Tu pedido quedó registrado. Coordinamos el pago y la entrega por WhatsApp.')
        + (order.deadline ? ` Te reservamos los productos hasta el ${formatDateTime(order.deadline)}.` : ''),
    },
    paid: { subject: `Recibimos el pago de tu pedido ${orderNumber}`, intro: '¡Gracias por tu compra! Ya estamos por preparar tu pedido. Te avisamos cuando salga.' },
    shipped: { subject: `Tu pedido ${orderNumber} está en camino`, intro: 'Despachamos tu pedido.' },
    cancelled: { subject: `Cancelamos tu pedido ${orderNumber}`, intro: 'Tu pedido quedó cancelado. Si ya lo habías pagado o no lo esperabas, escribinos y lo resolvemos.' },
    expired: { subject: `Cancelamos tu pedido ${orderNumber}`, intro: 'Cancelamos tu pedido porque no recibimos el pago a tiempo. Si ya pagaste, escribinos y lo revisamos. Si no, podés hacer uno nuevo cuando quieras.' },
  };
  const { subject, intro } = contents[event];
  return {
    to: order.customerEmail,
    subject,
    ...(store.storeEmail ? { replyTo: store.storeEmail } : {}),
    ...renderEmail({
      greeting: getGreeting(order.customerName),
      intro,
      lines: getSummary(order),
      // C4-TRACE: the bank details stay behind the login: the typed address may belong to somebody else.
      button: { label: event === 'received' && isTransfer ? 'Ver los datos para transferir' : 'Ver mi pedido', href: `${store.siteUrl}/mis-pedidos/${order.id}` },
      outro: [store.storeEmail && '¿Alguna duda? Si respondés este mensaje, nos llega.', store.storeName].filter(Boolean).join(' — '),
    }),
  };
}

/** Null when the store has no email. */
export function buildMerchantEmail(event: MerchantEmailEvent, order: OrderEmailData, store: Store): EmailMessage | null {
  if (!isDeliverable(store.storeEmail)) return null;
  const intro = event === 'paid'
    ? 'Mercado Pago confirmó el pago. Ya podés preparar el pedido.'
    : order.paymentMethod === 'transferencia'
      ? 'Entró un pedido. Cuando recibas la transferencia, marcalo como confirmado.'
      : 'Entró un pedido para coordinar por WhatsApp.';
  return {
    to: store.storeEmail,
    subject: `${event === 'paid' ? 'Venta nueva' : 'Pedido nuevo'}: ${event === 'paid' ? 'pedido ' : ''}${order.orderNumber} por ${formatPrice(order.total)}`,
    ...renderEmail({
      greeting: 'Hola:',
      intro,
      lines: [
        `Cliente: ${[`${order.customerName ?? ''} ${order.customerLastName ?? ''}`.trim(), order.customerPhone, order.customerEmail].filter(Boolean).join(' · ')}`,
        ...(order.shippingAddress || order.postalCode
          ? [`Entrega: ${[order.shippingAddress, order.postalCode && `CP ${order.postalCode}`].filter(Boolean).join(' · ')}`]
          : []),
        ...getSummary(order),
      ],
      button: { label: 'Abrir el pedido', href: `${store.siteUrl}/admin/ventas/${order.id}` },
    }),
  };
}
