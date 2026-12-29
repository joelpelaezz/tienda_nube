/** Checkout Pro with the Orders API: https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-orders/overview */
export const PROVIDER_ORDERS_URL = 'https://api.mercadopago.com/v1/orders';

/** Without the secret the store could charge but never find out that an order was paid. */
export const isMercadoPagoConfigured = () =>
  Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN?.trim() && process.env.MERCADOPAGO_WEBHOOK_SECRET?.trim());

export const isProviderOrderId = (value: unknown): value is string => typeof value === 'string' && /^ORD[A-Za-z0-9]{1,60}$/.test(value);

/** Time left in ISO 8601, rounded down so Mercado Pago never charges after the deadline. Null when there is none left. */
export function toDuration(deadline: Date, now: Date): string | null {
  const total = Math.floor((deadline.getTime() - now.getTime()) / 60_000);
  if (total < 1) return null;
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const minutes = total % 60;
  const time = `${hours ? `${hours}H` : ''}${minutes ? `${minutes}M` : ''}`;
  return `P${days ? `${days}D` : ''}${time ? `T${time}` : ''}`;
}

const toAmount = (cents: number) => `${Math.trunc(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;

/** Body to create the order in Mercado Pago. `total` is in cents. */
export function buildProviderOrder({ orderId, orderNumber, total, email, siteUrl, storeName, validity }: {
  orderId: number; orderNumber: string; total: number; email: string; siteUrl: string; storeName: string; validity: string | null;
}) {
  const amount = toAmount(total);
  const statement = storeName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, ' ').trim().toUpperCase().slice(0, 22).trim();
  return {
    type: 'online',
    processing_mode: 'manual',
    capture_mode: 'automatic_async',
    total_amount: amount,
    external_reference: String(orderId),
    ...(validity ? { expiration_time: validity } : {}),
    payer: { email },
    items: [{ title: `Pedido ${orderNumber}`, unit_price: amount, quantity: 1 }],
    config: {
      ...(statement ? { statement_descriptor: statement } : {}),
      // Cash tickets have their own limit.
      ...(validity ? { default_payment_due_date: validity } : {}),
      online: {
        success_url: `${siteUrl}/checkout/gracias`,
        pending_url: `${siteUrl}/checkout/gracias`,
        // The order already exists there, with its button to try again.
        failure_url: `${siteUrl}/mis-pedidos/${orderId}`,
        auto_return: 'approved',
      },
    },
  };
}

// C4-TRACE: provider money is never rounded; anything but an exact amount is reviewed by a person.
function toCents(value: unknown): number | null {
  const match = typeof value === 'string' || typeof value === 'number' ? /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value)) : null;
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(cents) ? cents : null;
}

function sumCents(rows: Array<Record<string, unknown>>): number | null {
  return rows.reduce<number | null>((sum, row) => {
    const cents = toCents(row.amount);
    return sum === null || cents === null ? null : sum + cents;
  }, 0);
}

const asRows = (value: unknown) => (Array.isArray(value) ? value : []) as Array<Record<string, unknown>>;

export type ProviderResult =
  | { kind: 'ignore' }
  | { kind: 'review'; reason: 'chargeback' | 'provider_state' }
  /** `amount` and `refunded` are cents, or null when they cannot be trusted. */
  | { kind: 'payment'; status: 'approved' | 'refunded'; reference: unknown; amount: number | null; refunded: number | null };

const UNFINISHED = ['created', 'processing', 'action_required', 'failed', 'canceled', 'expired'];

/** What an order read from Mercado Pago means for the store. */
export function readProviderOrder(order: Record<string, unknown>): ProviderResult {
  const status = String(order.status);
  if (UNFINISHED.includes(status)) return { kind: 'ignore' };
  if (status === 'charged_back') return { kind: 'review', reason: 'chargeback' };
  const isPartial = order.status_detail === 'partially_refunded';
  if (status !== 'refunded' && !(status === 'processed' && (isPartial || order.status_detail === 'accredited'))) {
    return { kind: 'review', reason: 'provider_state' };
  }

  const transactions = (order.transactions ?? {}) as Record<string, unknown>;
  const total = toCents(order.total_amount);
  // An order can also hold rejected attempts.
  const collected = sumCents(asRows(transactions.payments).filter((payment) => ['processed', 'refunded'].includes(String(payment.status))));
  const amount = order.currency === 'ARS' && total !== null && collected === total ? total : null;

  let refunded: number | null = status === 'refunded' ? total : 0;
  if (status === 'processed' && isPartial) {
    const sum = sumCents(asRows(transactions.refunds).filter((refund) => refund.status === 'processed'));
    refunded = sum && total !== null && sum <= total ? sum : null;
  }
  return { kind: 'payment', status: status === 'refunded' ? 'refunded' : 'approved', reference: order.external_reference, amount, refunded };
}
