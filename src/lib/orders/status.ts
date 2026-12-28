export const ORDER_STATUSES = ['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Statuses reached only after the order was paid. */
export const PAID_STATUSES: OrderStatus[] = ['confirmed', 'packed', 'shipped', 'delivered'];

const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Pendiente de pago',
  confirmed: 'Pagado',
  packed: 'Empaquetado',
  shipped: 'Enviado',
  delivered: 'Entregado',
  cancelled: 'Cancelado',
};

const STATUS_BADGES: Record<OrderStatus, string> = {
  pending: 'admin-badge admin-badge-warning',
  confirmed: 'admin-badge admin-badge-info',
  packed: 'admin-badge admin-badge-info',
  shipped: 'admin-badge admin-badge-info',
  delivered: 'admin-badge admin-badge-success',
  cancelled: 'admin-badge admin-badge-neutral',
};

// Each queue is named after the next thing the merchant has to do. The payment
// webhook moves an order to "confirmed", so confirmed orders are ready to pack.
export const ORDER_QUEUES = [
  { value: 'por-cobrar', label: 'Por cobrar', statuses: ['pending'] },
  { value: 'por-empaquetar', label: 'Por empaquetar', statuses: ['confirmed'] },
  { value: 'por-enviar', label: 'Por enviar', statuses: ['packed'] },
  { value: 'en-camino', label: 'En camino', statuses: ['shipped'] },
  { value: 'entregadas', label: 'Entregadas', statuses: ['delivered'] },
  { value: 'canceladas', label: 'Canceladas', statuses: ['cancelled'] },
] as const satisfies readonly { value: string; label: string; statuses: readonly OrderStatus[] }[];

export type OrderQueueFilter = (typeof ORDER_QUEUES)[number]['value'];

export function isOrderStatus(value: string): value is OrderStatus {
  return (ORDER_STATUSES as readonly string[]).includes(value);
}

export function getStatusLabel(status: string): string {
  return isOrderStatus(status) ? STATUS_LABELS[status] : status;
}

export function getStatusBadgeClass(status: string): string {
  return isOrderStatus(status) ? STATUS_BADGES[status] : 'admin-badge admin-badge-neutral';
}

/** Returns null when the filter means "every order". */
export function getStatusesForFilter(filter: string): OrderStatus[] | null {
  const queue = ORDER_QUEUES.find((candidate) => candidate.value === filter);
  if (queue) return [...queue.statuses];
  return isOrderStatus(filter) ? [filter] : null;
}

export function countQueues(rows: { status: string; count: number }[]): Record<OrderQueueFilter | 'all', number> {
  const counts = { all: 0 } as Record<OrderQueueFilter | 'all', number>;
  for (const queue of ORDER_QUEUES) counts[queue.value] = 0;
  for (const row of rows) {
    counts.all += row.count;
    const queue = ORDER_QUEUES.find((candidate) => (candidate.statuses as readonly string[]).includes(row.status));
    if (queue) counts[queue.value] += row.count;
  }
  return counts;
}
