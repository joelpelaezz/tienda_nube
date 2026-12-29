import { notFound } from 'next/navigation';
import Link from 'next/link';
import { desc, eq, sql } from 'drizzle-orm';
import { getSettings } from '@/app/admin/configuracion/actions';
import ContactButtons from '@/components/admin/ContactButtons';
import { contactMessages, customers, orderItems, orders } from '@/drizzle/schema';
import { getInitials } from '@/lib/customers';
import { db } from '@/lib/db';
import { isMessageStatus, MESSAGE_STATUS_BADGES, MESSAGE_STATUS_LABELS } from '@/lib/messages';
import { getStatusBadgeClass, getStatusLabel, isOrderStatus, PAID_STATUSES } from '@/lib/orders/status';
import { formatDate, formatPrice } from '@/lib/utils/format';
import EditCustomer from './EditCustomer';
import { requirePagePermission } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePagePermission('customers');
  const customerId = Number((await params).id);
  if (!Number.isSafeInteger(customerId) || customerId < 1) notFound();

  const [customer] = await db.select().from(customers).where(eq(customers.id, customerId));
  if (!customer) notFound();

  const [customerOrders, messages, settings] = await Promise.all([
    db.select({
      id: orders.id, orderNumber: orders.orderNumber, status: orders.status, total: orders.total, createdAt: orders.createdAt,
      units: sql<number>`coalesce(sum(${orderItems.quantity}), 0)::int`,
    }).from(orders).leftJoin(orderItems, eq(orderItems.orderId, orders.id))
      .where(eq(orders.customerId, customerId)).groupBy(orders.id).orderBy(desc(orders.createdAt)),
    customer.email
      ? db.select({ id: contactMessages.id, message: contactMessages.message, status: contactMessages.status, createdAt: contactMessages.createdAt })
        .from(contactMessages).where(eq(sql`lower(${contactMessages.email})`, customer.email.toLowerCase())).orderBy(desc(contactMessages.createdAt)).limit(10)
      : [],
    getSettings(),
  ]);

  const paid = customerOrders.filter((order) => isOrderStatus(order.status) && PAID_STATUSES.includes(order.status));
  const totalSpent = paid.reduce((sum, order) => sum + order.total, 0);
  const pending = customerOrders.filter((order) => order.status === 'pending').reduce((sum, order) => sum + order.total, 0);
  const name = `${customer.firstName} ${customer.lastName}`.trim();
  const summary = [
    ['Total pagado', formatPrice(totalSpent)],
    ['Compras pagadas', String(paid.length)],
    ['Compra promedio', paid.length ? formatPrice(Math.round(totalSpent / paid.length)) : '—'],
    ['Pendiente de pago', pending ? formatPrice(pending) : '—'],
    ['Última compra pagada', formatDate(paid[0]?.createdAt)],
    ['Cliente desde', formatDate(customer.createdAt)],
  ];

  return (
    <div>
      <div className="admin-edit-back">
        <Link href="/admin/clientes" className="admin-edit-back-link">← Volver a clientes</Link>
      </div>

      <div className="admin-edit-header">
        <div className="admin-edit-header-left">
          <div className="admin-detail-customer-avatar" aria-hidden="true">{getInitials(customer.firstName, customer.lastName)}</div>
          <h1 className="admin-page-title">{name}</h1>
        </div>
        <div className="admin-edit-header-actions">
          <ContactButtons name={name} firstName={customer.firstName} email={customer.email} phone={customer.phone} storeName={settings.storeName || 'Tendencia Shop'} />
        </div>
      </div>

      <div className="admin-detail-grid">
        <div className="admin-detail-main">
          <section className="admin-card">
            <h2 className="admin-detail-section-title">Pedidos ({customerOrders.length})</h2>
            {customerOrders.length === 0 ? (
              <p className="admin-dashboard-empty">Todavía no hizo pedidos.</p>
            ) : (
              <div className="admin-table-wrapper admin-mobile-cards admin-mobile-cards--customer-orders">
                <table className="admin-table">
                  <thead><tr><th>Orden</th><th>Estado</th><th>Unidades</th><th>Total</th><th>Fecha</th></tr></thead>
                  <tbody>
                    {customerOrders.map((order) => (
                      <tr key={order.id}>
                        <td><Link href={`/admin/ventas/${order.id}`} className="admin-link">{order.orderNumber}</Link></td>
                        <td><span className={getStatusBadgeClass(order.status)}>{getStatusLabel(order.status)}</span></td>
                        <td>{order.units}</td>
                        <td className="admin-td-bold">{formatPrice(order.total)}</td>
                        <td className="admin-td-muted">{formatDate(order.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {messages.length > 0 && (
            <section className="admin-card">
              <h2 className="admin-detail-section-title">Mensajes</h2>
              <ul className="admin-customer-messages">
                {messages.map((message) => (
                  <li key={message.id}>
                    <Link href={`/admin/clientes/mensajes?estado=todos&mensaje=${message.id}`}>
                      <span>{message.message}</span>
                      <span className="admin-td-muted">{formatDate(message.createdAt)}</span>
                      {isMessageStatus(message.status) && <span className={MESSAGE_STATUS_BADGES[message.status]}>{MESSAGE_STATUS_LABELS[message.status]}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="admin-detail-sidebar">
          <section className="admin-card">
            <h2 className="admin-detail-section-title">Resumen</h2>
            {summary.map(([label, value]) => (
              <div key={label} className="admin-detail-row">
                <span className="admin-detail-row-label">{label}</span>
                <span className="admin-detail-row-value">{value}</span>
              </div>
            ))}
          </section>
          <section className="admin-card">
            <h2 className="admin-detail-section-title">Datos</h2>
            {[['Email', customer.email], ['Teléfono', customer.phone], ['DNI', customer.dni]].map(([label, value]) => (
              <div key={label} className="admin-detail-row">
                <span className="admin-detail-row-label">{label}</span>
                <span className="admin-detail-row-value admin-customer-value">{value || '—'}</span>
              </div>
            ))}
            <EditCustomer id={customer.id} customer={{ firstName: customer.firstName, lastName: customer.lastName, email: customer.email ?? '', phone: customer.phone ?? '', dni: customer.dni ?? '' }} />
          </section>
        </div>
      </div>
    </div>
  );
}
