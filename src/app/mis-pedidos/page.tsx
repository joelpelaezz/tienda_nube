import Link from 'next/link';
import { redirect } from 'next/navigation';
import { desc, eq, inArray, sum } from 'drizzle-orm';
import { orderItems, orders } from '@/drizzle/schema';
import { getCurrentSession } from '@/lib/auth';
import { db } from '@/lib/db';
import { getStatusLabel } from '@/lib/orders/status';
import { parsePositiveId } from '@/lib/payment-security';
import { formatDate, formatPrice } from '@/lib/utils/format';

export default async function MyOrdersPage() {
  const userId = parsePositiveId((await getCurrentSession())?.userId);
  if (!userId) redirect('/ingresar?callbackUrl=/mis-pedidos');

  // C4-TRACE: customers only see orders created from their own account, never by email.
  const rows = await db
    .select({ id: orders.id, orderNumber: orders.orderNumber, status: orders.status, total: orders.total, createdAt: orders.createdAt })
    .from(orders)
    .where(eq(orders.userId, userId))
    .orderBy(desc(orders.createdAt), desc(orders.id));
  const units = rows.length
    ? await db
        .select({ orderId: orderItems.orderId, quantity: sum(orderItems.quantity).mapWith(Number) })
        .from(orderItems)
        .where(inArray(orderItems.orderId, rows.map((row) => row.id)))
        .groupBy(orderItems.orderId)
    : [];
  const unitsByOrder = new Map(units.map((row) => [row.orderId, row.quantity]));

  return (
    <>
      <h1 className="contacto-title mb-8">Mis pedidos</h1>
      {rows.length === 0 ? (
        <div className="my-orders-empty">
          <p>Todavía no hiciste ningún pedido con esta cuenta.</p>
          <Link href="/productos/" className="my-orders-btn">Ver productos</Link>
        </div>
      ) : (
        <ul className="my-orders-list">
          {rows.map((order) => {
            const quantity = unitsByOrder.get(order.id) ?? 0;
            return (
              <li key={order.id}>
                <Link href={`/mis-pedidos/${order.id}`} className="my-orders-row">
                  <span>
                    <strong>Pedido #{order.orderNumber}</strong>
                    <span className="my-orders-muted">{formatDate(order.createdAt)} · {quantity === 1 ? '1 producto' : `${quantity} productos`}</span>
                  </span>
                  <span className={`my-orders-status my-orders-status--${order.status}`}>{getStatusLabel(order.status)}</span>
                  <strong className="my-orders-total">{formatPrice(order.total)}</strong>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
