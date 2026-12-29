import Link from 'next/link';
import { and, count, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { orderItems, orders, paymentMethods, products, shippingMethods } from '@/drizzle/schema';
import { getSettings } from '@/app/admin/configuracion/actions';
import { countQueues, PAID_STATUSES } from '@/lib/orders/status';
import { formatPrice } from '@/lib/utils/format';
import { requirePagePermission } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const PERIODS = [
  { value: 'hoy', label: 'Hoy', firstDaysAgo: 0, lastDaysAgo: 0 },
  { value: 'ayer', label: 'Ayer', firstDaysAgo: 1, lastDaysAgo: 1 },
  { value: '7-dias', label: 'Últimos 7 días', firstDaysAgo: 6, lastDaysAgo: 0 },
  { value: '30-dias', label: 'Últimos 30 días', firstDaysAgo: 29, lastDaysAgo: 0 },
];

// created_at is stored in UTC without a time zone; the merchant's day is Argentina's.
const orderDay = sql`(${orders.createdAt} at time zone 'UTC' at time zone 'America/Argentina/Buenos_Aires')::date`;
const today = sql`(now() at time zone 'America/Argentina/Buenos_Aires')::date`;

async function getDashboardData(period: (typeof PERIODS)[number]) {
  const inPeriod = sql`${orderDay} between ${today} - ${period.firstDaysAgo}::int and ${today} - ${period.lastDaysAgo}::int`;
  const paidInPeriod = and(inPeriod, inArray(orders.status, PAID_STATUSES));
  const units = sql<number>`sum(${orderItems.quantity})::int`;

  const [statusRows, received, paid, bestSellers, productCount, shippingCount, paymentCount, settings] = await Promise.all([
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
    db.select({ value: count() }).from(products).where(eq(products.isVisible, true)),
    db.select({ value: count() }).from(shippingMethods).where(eq(shippingMethods.isActive, true)),
    db.select({ value: count() }).from(paymentMethods).where(eq(paymentMethods.isActive, true)),
    getSettings(),
  ]);

  const paidCount = paid[0]?.value ?? 0;
  const revenue = Number(paid[0]?.total ?? 0);

  return {
    queues: countQueues(statusRows),
    received: received[0]?.value ?? 0,
    paidCount,
    revenue,
    averageTicket: paidCount > 0 ? Math.round(revenue / paidCount) : null,
    bestSellers,
    setup: [
      { label: 'Publicá tu primer producto', done: (productCount[0]?.value ?? 0) > 0, href: '/admin/productos/new' },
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
  const period = PERIODS.find((candidate) => candidate.value === periodo) ?? PERIODS[0];
  const data = await getDashboardData(period);
  const pendingSetup = data.setup.filter((step) => !step.done);

  return (
    <div>
      <div className="admin-page-header">
        <h1 className="admin-page-title">Inicio</h1>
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
          <dl className="admin-card admin-results-list">
            <div><dt>Facturación cobrada</dt><dd className="admin-results-main">{formatPrice(data.revenue)}</dd></div>
            <div><dt>Pedidos recibidos</dt><dd>{data.received}</dd></div>
            <div><dt>Pedidos cobrados</dt><dd>{data.paidCount}</dd></div>
            <div><dt>Ticket promedio</dt><dd>{formatPrice(data.averageTicket)}</dd></div>
          </dl>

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
