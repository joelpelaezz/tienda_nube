import Link from 'next/link';
import { and, count, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { contactMessages, customers, orderItems, orders, paymentMethods, shippingMethods } from '@/drizzle/schema';
import { getSettings } from '@/app/admin/configuracion/actions';
import { countQueues, getStatusBadgeClass, getStatusLabel, PAID_STATUSES } from '@/lib/orders/status';
import { fillDays, getChange } from '@/lib/admin/dashboard';
import { getNotifications, NOTIFICATIONS_PER_KIND } from '@/lib/admin/notifications-data';
import { countViews } from '@/lib/products/listing';
import { loadListing } from '@/lib/products/listing-data';
import { formatPrice, formatRelativeTime } from '@/lib/utils/format';
import NavIcon from '@/components/admin/NavIcon';
import SalesChart from './SalesChart';
import { requirePagePermission } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const PERIODS = [
  { value: 'hoy', label: 'Hoy', firstDaysAgo: 0, lastDaysAgo: 0, previous: 'que ayer' },
  { value: 'ayer', label: 'Ayer', firstDaysAgo: 1, lastDaysAgo: 1, previous: 'que anteayer' },
  { value: '7-dias', label: 'Últimos 7 días', firstDaysAgo: 6, lastDaysAgo: 0, previous: 'que los 7 días anteriores' },
  { value: '30-dias', label: 'Últimos 30 días', firstDaysAgo: 29, lastDaysAgo: 0, previous: 'que los 30 días anteriores' },
];
// Today is empty most of the day, so the page opens on a week.
const DEFAULT_PERIOD = PERIODS[2];

// created_at is stored in UTC without a time zone; the merchant's day is Argentina's.
const orderDay = sql`(${orders.createdAt} at time zone 'UTC' at time zone 'America/Argentina/Buenos_Aires')::date`;
const today = sql`(now() at time zone 'America/Argentina/Buenos_Aires')::date`;

async function getDashboardData(period: (typeof PERIODS)[number]) {
  const inPeriod = sql`${orderDay} between ${today} - ${period.firstDaysAgo}::int and ${today} - ${period.lastDaysAgo}::int`;
  const days = period.firstDaysAgo - period.lastDaysAgo + 1;
  const inPrevious = sql`${orderDay} between ${today} - ${period.firstDaysAgo + days}::int and ${today} - ${period.firstDaysAgo + 1}::int`;
  const paidInPeriod = and(inPeriod, inArray(orders.status, PAID_STATUSES));
  const units = sql<number>`sum(${orderItems.quantity})::int`;

  const [statusRows, received, paid, bestSellers, previous, dayRows, recent, newMessages, notifications, listing, shippingCount, paymentCount, settings] = await Promise.all([
    db.select({ status: orders.status, count: sql<number>`count(*)::int` }).from(orders).groupBy(orders.status),
    db.select({ value: count() }).from(orders).where(and(inPeriod, sql`${orders.status} <> 'cancelled'`)),
    db.select({ value: count(), total: sql<string>`coalesce(sum(${orders.total}), 0)` }).from(orders).where(paidInPeriod),
    db.select({ name: orderItems.productName, productId: orderItems.productId, units })
      .from(orderItems)
      .innerJoin(orders, eq(orderItems.orderId, orders.id))
      .where(paidInPeriod)
      .groupBy(orderItems.productId, orderItems.productName)
      .orderBy(desc(units))
      .limit(5),
    db.select({ total: sql<string>`coalesce(sum(${orders.total}), 0)` }).from(orders).where(and(inPrevious, inArray(orders.status, PAID_STATUSES))),
    days === 1 ? [] : db.select({ day: sql<string>`to_char(${orderDay}, 'YYYY-MM-DD')`, total: sql<string>`sum(${orders.total})`, orders: count() })
      .from(orders).where(paidInPeriod).groupBy(sql`1`),
    db.select({
      id: orders.id, orderNumber: orders.orderNumber, status: orders.status, total: orders.total, createdAt: orders.createdAt,
      firstName: sql<string | null>`coalesce(${orders.contactFirstName}, ${customers.firstName})`,
      lastName: sql<string | null>`coalesce(${orders.contactLastName}, ${customers.lastName})`,
    }).from(orders).leftJoin(customers, eq(orders.customerId, customers.id)).orderBy(desc(orders.createdAt), desc(orders.id)).limit(5),
    db.select({ value: count() }).from(contactMessages).where(eq(contactMessages.status, 'new')),
    getNotifications('admin'),
    loadListing(),
    db.select({ value: count() }).from(shippingMethods).where(eq(shippingMethods.isActive, true)),
    db.select({ value: count() }).from(paymentMethods).where(eq(paymentMethods.isActive, true)),
    getSettings(),
  ]);

  const paidCount = paid[0]?.value ?? 0;
  const revenue = Number(paid[0]?.total ?? 0);
  const inStore = listing.filter((product) => product.isVisible);
  const stock = countViews(inStore);
  const paymentIssues = notifications.filter(({ kind }) => kind === 'pagos').length;

  return {
    queues: countQueues(statusRows),
    received: received[0]?.value ?? 0,
    paidCount,
    revenue,
    averageTicket: paidCount > 0 ? Math.round(revenue / paidCount) : null,
    change: getChange(revenue, Number(previous[0]?.total ?? 0)),
    chart: days === 1 ? null : fillDays(dayRows, days),
    bestSellers,
    recent,
    attention: [
      { icon: 'alert', count: paymentIssues, more: paymentIssues >= NOTIFICATIONS_PER_KIND, one: 'pago para revisar', many: 'pagos para revisar', href: '/admin/notificaciones?tipo=pagos' },
      { icon: 'mail', count: newMessages[0]?.value ?? 0, one: 'mensaje sin leer', many: 'mensajes sin leer', href: '/admin/clientes/mensajes' },
      { icon: 'box', count: stock.out, one: 'producto publicado sin stock', many: 'productos publicados sin stock', href: '/admin/productos?status=out' },
      { icon: 'layers', count: stock.low, one: 'producto con poco stock', many: 'productos con poco stock', href: '/admin/productos?status=low' },
      { icon: 'percent', count: stock['no-price'], one: 'producto publicado sin precio', many: 'productos publicados sin precio', href: '/admin/productos?status=no-price' },
    ].filter((item) => item.count > 0),
    setup: [
      { label: 'Publicá tu primer producto', done: inStore.length > 0, href: '/admin/productos/new' },
      { label: 'Completá los datos de contacto de la tienda', done: Boolean(settings.storeName && (settings.storeEmail || settings.storePhone)), href: '/admin/configuracion/datos-tienda' },
      { label: 'Activá un medio de envío', done: (shippingCount[0]?.value ?? 0) > 0, href: '/admin/envios' },
      { label: 'Activá un medio de pago', done: (paymentCount[0]?.value ?? 0) > 0, href: '/admin/configuracion/medios-pago' },
    ],
  };
}

const PIPELINE = [
  { value: 'por-cobrar', label: 'Por cobrar', hint: 'Esperan el pago' },
  { value: 'por-empaquetar', label: 'Por empaquetar', hint: 'Pagadas, listas para preparar' },
  { value: 'por-enviar', label: 'Por enviar', hint: 'Empaquetadas, falta despachar' },
  { value: 'en-camino', label: 'En camino', hint: 'Despachadas al cliente' },
] as const;

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ periodo?: string }> }) {
  await requirePagePermission('reports');
  const { periodo } = await searchParams;
  const period = PERIODS.find((candidate) => candidate.value === periodo) ?? DEFAULT_PERIOD;
  const data = await getDashboardData(period);
  const pendingSetup = data.setup.filter((step) => !step.done);

  return (
    <div>
      <div className="admin-page-header">
        <h1 className="admin-page-title">Inicio</h1>
        <div className="admin-page-header-actions">
          <Link href="/admin/productos/new" className="admin-btn admin-btn-primary">Agregar producto</Link>
        </div>
      </div>

      <section aria-labelledby="pipeline-title" className="admin-dashboard-section">
        <h2 id="pipeline-title" className="admin-dashboard-heading">Pedidos en curso</h2>
        <ol className="admin-pipeline">
          {PIPELINE.map((stage) => {
            const amount = data.queues[stage.value];
            return (
              <li key={stage.value} className="admin-pipeline-stage">
                <Link href={`/admin/ventas?status=${stage.value}`} className={`admin-pipeline-link ${amount === 0 ? 'is-empty' : ''}`}>
                  <span className="admin-pipeline-count">{amount}</span>
                  <span className="admin-pipeline-label">{stage.label}</span>
                  <span className="admin-pipeline-hint">{stage.hint}</span>
                </Link>
              </li>
            );
          })}
        </ol>
      </section>

      {pendingSetup.length > 0 && (
        <section aria-labelledby="setup-title" className="admin-card admin-dashboard-section">
          <h2 id="setup-title" className="admin-dashboard-heading">
            Terminá de configurar tu tienda ({data.setup.length - pendingSetup.length} de {data.setup.length})
          </h2>
          <ul className="admin-setup-list">
            {pendingSetup.map((step) => (
              <li key={step.href}><Link href={step.href} className="admin-setup-link">{step.label}<span aria-hidden="true">→</span></Link></li>
            ))}
          </ul>
        </section>
      )}

      <div className="admin-dashboard-results admin-dashboard-section">
        <section aria-labelledby="attention-title" className="admin-card">
          <h2 id="attention-title" className="admin-dashboard-heading">Necesita tu atención</h2>
          {data.attention.length === 0 ? (
            <p className="admin-dashboard-empty">Todo al día: no hay mensajes, pagos ni productos para revisar.</p>
          ) : (
            <ul className="admin-attention">
              {data.attention.map((item) => (
                <li key={item.href}>
                  <Link href={item.href}>
                    <NavIcon name={item.icon} />
                    <span><strong>{item.count}{item.more ? '+' : ''}</strong> {item.count === 1 ? item.one : item.many}</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="recent-title" className="admin-card">
          <div className="admin-dashboard-card-header">
            <h2 id="recent-title" className="admin-dashboard-heading">Últimos pedidos</h2>
            <Link href="/admin/ventas" className="admin-link">Ver todos</Link>
          </div>
          {data.recent.length === 0 ? (
            <p className="admin-dashboard-empty">Cuando un cliente haga un pedido, lo vas a ver acá.</p>
          ) : (
            <ul className="admin-recent-orders">
              {data.recent.map((order) => (
                <li key={order.id}>
                  <Link href={`/admin/ventas/${order.id}`}>
                    <span className="admin-recent-who">
                      <strong>{[order.firstName, order.lastName].filter(Boolean).join(' ') || order.orderNumber}</strong>
                      <span>{formatRelativeTime(order.createdAt)}</span>
                    </span>
                    <span className={getStatusBadgeClass(order.status)}>{getStatusLabel(order.status)}</span>
                    <strong className="admin-recent-total">{formatPrice(order.total)}</strong>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section aria-labelledby="results-title">
        <div className="admin-dashboard-results-header">
          <h2 id="results-title" className="admin-dashboard-heading">Resultados</h2>
          <nav className="admin-period-selector" aria-label="Período">
            {PERIODS.map((option) => (
              <Link
                key={option.value}
                href={`/admin/dashboard?periodo=${option.value}`}
                scroll={false}
                className={`admin-period-btn ${option === period ? 'active' : ''}`}
                aria-current={option === period ? 'true' : undefined}
              >
                {option.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="admin-dashboard-results">
          <div className="admin-card">
            <h3 className="admin-results-label">Facturación cobrada</h3>
            <p className="admin-results-main">{formatPrice(data.revenue)}</p>
            <p className={`admin-results-change ${data.change ? `is-${data.change.direction}` : ''}`}>
              {data.change ? `${data.change.text} ${period.previous}` : 'Sin ventas en el período anterior para comparar'}
            </p>
            {data.chart && data.revenue > 0 && <SalesChart days={data.chart} />}
            <dl className="admin-results-list">
              <div><dt>Pedidos recibidos</dt><dd>{data.received}</dd></div>
              <div><dt>Pedidos cobrados</dt><dd>{data.paidCount}</dd></div>
              <div><dt>Ticket promedio</dt><dd>{formatPrice(data.averageTicket)}</dd></div>
            </dl>
          </div>

          <div className="admin-card">
            <h3 className="admin-dashboard-heading">Más vendidos</h3>
            {data.bestSellers.length === 0 ? (
              <p className="admin-dashboard-empty">Todavía no hay ventas cobradas en este período.</p>
            ) : (
              <ol className="admin-best-sellers">
                {data.bestSellers.map((item) => (
                  <li key={`${item.productId}-${item.name}`}>
                    {item.productId ? <Link href={`/admin/productos/${item.productId}`} className="admin-link">{item.name}</Link> : <span>{item.name}</span>}
                    <span className="admin-td-muted">{item.units} {item.units === 1 ? 'unidad' : 'unidades'}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
