import Link from 'next/link';
import { db } from '@/lib/db';
import { orders, orderPayments, paymentExceptions, orderItems, customers } from '@/drizzle/schema';
import { eq, sql, desc, ilike, and, or, count, inArray, isNotNull } from 'drizzle-orm';
import { countQueues, getStatusBadgeClass, getStatusesForFilter, getStatusLabel, ORDER_QUEUES } from '@/lib/orders/status';
import { PAYMENT_METHOD_LABELS, isCheckoutPaymentMethod } from '@/lib/checkout-totals';
import { formatPrice } from '@/lib/utils/format';

export const dynamic = 'force-dynamic';

interface VentasPageProps {
  searchParams: Promise<{
    page?: string;
    search?: string;
    status?: string;
  }>;
}

async function getOrdersData(page: number, perPage: number, search: string, statusFilter: string) {
  const offset = (page - 1) * perPage;

  // Build conditions
  const conditions = [];
  if (search) {
    conditions.push(
      or(
        ilike(orders.orderNumber, `%${search}%`),
        ilike(customers.firstName, `%${search}%`),
        ilike(customers.lastName, `%${search}%`),
        ilike(customers.email, `%${search}%`)
      )
    );
  }
  const statuses = getStatusesForFilter(statusFilter);
  if (statuses) conditions.push(inArray(orders.status, statuses));
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [ordersList, countResult, statusCounts] = await Promise.all([
    db.select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      status: orders.status,
      total: orders.total,
      paymentMethod: orders.paymentMethod,
      createdAt: orders.createdAt,
      customerFirstName: customers.firstName,
      customerLastName: customers.lastName,
      customerEmail: customers.email,
    })
      .from(orders)
      .leftJoin(customers, eq(orders.customerId, customers.id))
      .where(whereClause)
      .orderBy(desc(orders.createdAt))
      .limit(perPage)
      .offset(offset),
    db.select({ count: sql<number>`count(*)::int` })
      .from(orders)
      .leftJoin(customers, eq(orders.customerId, customers.id))
      .where(whereClause)
      .then(r => r[0]),
    db.select({
      status: orders.status,
      count: sql<number>`count(*)::int`,
    })
      .from(orders)
      .groupBy(orders.status),
  ]);

  return {
    orders: ordersList,
    total: countResult.count,
    statusCounts,
  };
}

function formatDate(date: Date | string | null): string {
  if (!date) return '—';
  const d = new Date(date);
  return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function buildUrl(overrides: Record<string, string | undefined>) {
  const params = new URLSearchParams();
  if (overrides.page) params.set('page', overrides.page);
  if (overrides.search !== undefined) params.set('search', overrides.search || '');
  if (overrides.status !== undefined) params.set('status', overrides.status || '');
  return `/admin/ventas?${params.toString()}`;
}

export default async function VentasPage({ searchParams: searchParamsPromise }: VentasPageProps) {
  const searchParams = await searchParamsPromise;
  const page = parseInt(searchParams.page || '1');
  const perPage = 20;
  const search = searchParams.search || '';
  const statusFilter = searchParams.status || 'all';
  const offset = (page - 1) * perPage;

  const { orders: ordersList, total, statusCounts } = await getOrdersData(page, perPage, search, statusFilter);
  const paymentAlerts = await db.select({ orderId: orders.id, orderNumber: orders.orderNumber, paymentId: orderPayments.providerPaymentId, reason: orderPayments.reconciliationReason })
    .from(orderPayments).innerJoin(orders, eq(orderPayments.orderId, orders.id))
    .where(isNotNull(orderPayments.reconciliationReason)).orderBy(desc(orderPayments.updatedAt));
  const providerAlerts = await db.select({ paymentId: paymentExceptions.providerPaymentId, reason: paymentExceptions.reason, orderId: paymentExceptions.orderId, orderNumber: orders.orderNumber })
    .from(paymentExceptions).leftJoin(orders, eq(paymentExceptions.orderId, orders.id)).orderBy(desc(paymentExceptions.createdAt));
  const counts = countQueues(statusCounts);
  const totalPages = Math.ceil(total / perPage);

  const tabs = [
    { label: 'Todas', value: 'all', count: counts.all },
    ...ORDER_QUEUES.map((queue) => ({ label: queue.label, value: queue.value, count: counts[queue.value] })),
  ];

  return (
    <div>
      {/* C4-TRACE: exceptions are discoverable independently of order filters. */}
      {(paymentAlerts.length > 0 || providerAlerts.length > 0) && <div role="alert" className="admin-card">
        <strong>Pagos que requieren conciliación ({paymentAlerts.length + providerAlerts.length})</strong>
        {paymentAlerts.map(alert => <div key={alert.paymentId}>
          <Link href={`/admin/ventas/${alert.orderId}`}>{alert.orderNumber}</Link> — pago {alert.paymentId}: {alert.reason === 'refund' ? 'reintegro' : alert.reason === 'reservation_error' ? 'reserva inconsistente' : 'pago tardío o adicional'}
        </div>)}
        {providerAlerts.map(alert => <div key={`${alert.paymentId}-${alert.reason}`}>
          {alert.orderId ? <Link href={`/admin/ventas/${alert.orderId}`}>{alert.orderNumber}</Link> : 'Pedido no vinculado'} — pago {alert.paymentId}: {({ chargeback: 'contracargo', provider_state: 'estado del proveedor requiere revisión', provider_id_mismatch: 'identificador del proveedor inconsistente', invalid_reference: 'referencia inválida o ausente', unknown_order: 'pedido desconocido', payment_mismatch: 'importe o moneda inconsistente', invalid_refund: 'importe de reintegro inválido' } as Record<string, string>)[alert.reason] ?? 'revisar pago'}
        </div>)}
      </div>}
      {/* Header */}
      <div className="admin-page-header">
        <h1 className="admin-page-title">Ventas</h1>
      </div>

      {/* Search + Filters */}
      <nav className="admin-status-tabs" aria-label="Filtrar por estado">
        {tabs.map((tab) => (
          <Link
            key={tab.value}
            href={buildUrl({ page: '1', search, status: tab.value })}
            className={`admin-status-tab ${statusFilter === tab.value ? 'admin-status-tab-active' : ''}`}
            aria-current={statusFilter === tab.value ? 'true' : undefined}
          >
            <span>{tab.label}</span>
            <span className="admin-status-badge">{tab.count}</span>
          </Link>
        ))}
      </nav>

      <form method="GET" action="/admin/ventas" className="admin-list-search">
        {statusFilter !== 'all' && <input type="hidden" name="status" value={statusFilter} />}
        <input
          type="search"
          name="search"
          defaultValue={search}
          placeholder="Número de orden, nombre o email"
          aria-label="Buscar ventas por número de orden, nombre o email"
          className="admin-input"
        />
        <button type="submit" className="admin-btn admin-btn-secondary">Buscar</button>
        {search && <Link href={buildUrl({ status: statusFilter })} className="admin-btn admin-btn-ghost">Limpiar</Link>}
      </form>

      {/* Content */}
      {ordersList.length === 0 ? (
        <div className="admin-empty-state">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="admin-empty-state-icon">
            <circle cx="11" cy="11" r="8" /><path d="M21 21l-4.35-4.35" />
          </svg>
          <h2 className="admin-empty-state-title">
            {search ? `No encontramos ventas para “${search}”` : statusFilter !== 'all' ? 'No hay ventas en este estado' : 'Todavía no hay ventas'}
          </h2>
          <p className="admin-empty-state-text">
            {search ? 'Probá con el número de orden o el email del cliente.' : statusFilter !== 'all' ? 'Elegí otro estado para ver el resto de los pedidos.' : 'Cuando un cliente haga un pedido, lo vas a ver acá.'}
          </p>
        </div>
      ) : (
         <div className="admin-table-container admin-mobile-cards admin-mobile-cards--sales">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Orden</th>
                <th>Estado</th>
                <th>Cliente</th>
                <th>Total</th>
                <th>Fecha</th>
              </tr>
            </thead>
            <tbody>
              {ordersList.map((order) => (
                <tr key={order.id}>
                  <td>
                    <Link href={`/admin/ventas/${order.id}`} className="admin-link">
                      {order.orderNumber}
                    </Link>
                  </td>
                  <td>
                    <span className={getStatusBadgeClass(order.status)}>
                      {getStatusLabel(order.status)}
                    </span>
                  </td>
                  <td>
                    {order.customerFirstName ? `${order.customerFirstName} ${order.customerLastName}` : '—'}
                  </td>
                  <td className="admin-td-bold">
                    {formatPrice(order.total)}
                    {isCheckoutPaymentMethod(order.paymentMethod) && (
                      <div className="admin-td-muted" style={{ fontWeight: 'normal' }}>{PAYMENT_METHOD_LABELS[order.paymentMethod]}</div>
                    )}
                  </td>
                  <td className="admin-td-muted">
                    {formatDate(order.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Pagination */}
          <div className="admin-pagination">
            <span className="admin-pagination-info">
              Mostrando {offset + 1}-{Math.min(offset + perPage, total)} ventas de {total}
            </span>

            {totalPages > 1 && (
              <div className="admin-pagination-buttons">
                {page > 1 && (
                  <Link
                    href={buildUrl({ page: String(page - 1), search, status: statusFilter })}
                    className="admin-btn admin-btn-ghost admin-btn-sm admin-pagination-btn"
                  >
                    ←
                  </Link>
                )}

                {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
                  const startPage = Math.max(1, Math.min(page - 2, totalPages - 4));
                  return startPage + i;
                }).filter(p => p <= totalPages).map((p) => (
                  <Link
                    key={p}
                    href={buildUrl({ page: String(p), search, status: statusFilter })}
                    className={`admin-btn admin-btn-sm admin-pagination-btn ${p === page ? 'admin-btn-primary' : 'admin-btn-ghost'}`}
                  >
                    {p}
                  </Link>
                ))}

                {page < totalPages && (
                  <Link
                    href={buildUrl({ page: String(page + 1), search, status: statusFilter })}
                    className="admin-btn admin-btn-ghost admin-btn-sm admin-pagination-btn"
                  >
                    →
                  </Link>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
