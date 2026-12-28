import { and, asc, count, desc, eq, or, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { customers, orders } from '@/drizzle/schema';
import type { CustomerFilters, CustomerSegment } from '@/lib/customers';
import { matchesDigits, matchesText } from '@/lib/db-search';
import { PAID_STATUSES } from '@/lib/orders/status';

export const CUSTOMERS_PER_PAGE = 20;

const isPaid = sql`${orders.status} in (${sql.join(PAID_STATUSES.map((status) => sql`${status}`), sql`, `)})`;

export async function getCustomers({ page, search, segment, sort }: CustomerFilters) {
  const totals = db.select({
    customerId: orders.customerId,
    paidOrders: sql<number>`(count(*) filter (where ${isPaid}))::int`.as('paid_orders'),
    totalSpent: sql<string>`coalesce(sum(${orders.total}) filter (where ${isPaid}), 0)`.as('total_spent'),
    lastOrderAt: sql<Date | null>`max(${orders.createdAt})`.mapWith(orders.createdAt).as('last_order_at'),
    lastOrderId: sql<number>`(array_agg(${orders.id} order by ${orders.createdAt} desc))[1]`.as('last_order_id'),
    lastOrderNumber: sql<string>`(array_agg(${orders.orderNumber} order by ${orders.createdAt} desc))[1]`.as('last_order_number'),
  }).from(orders).groupBy(orders.customerId).as('totals');

  const paidOrders = sql<number>`coalesce(${totals.paidOrders}, 0)`.mapWith(Number);
  const totalSpent = sql<number>`coalesce(${totals.totalSpent}, 0)`.mapWith(Number);
  const segments: Record<CustomerSegment, ReturnType<typeof sql> | undefined> = {
    todos: undefined,
    compradores: sql`${paidOrders} >= 1`,
    recurrentes: sql`${paidOrders} >= 2`,
    'sin-compras': sql`${paidOrders} = 0`,
  };
  const searched = search
    ? or(
        matchesText(sql`${customers.firstName} || ' ' || ${customers.lastName}`, search),
        matchesText(sql`${customers.lastName} || ' ' || ${customers.firstName}`, search),
        matchesText(customers.email, search),
        matchesDigits(customers.phone, search),
        matchesDigits(customers.dni, search),
      )
    : undefined;
  const where = and(searched, segments[segment]);
  const order = {
    recientes: [desc(customers.createdAt)],
    'ultimo-pedido': [sql`${totals.lastOrderAt} desc nulls last`],
    'mas-gastaron': [desc(totalSpent)],
    nombre: [asc(sql`lower(${customers.firstName})`), asc(sql`lower(${customers.lastName})`)],
  }[sort];

  const [rows, [counts], [matching]] = await Promise.all([
    db.select({
      id: customers.id, firstName: customers.firstName, lastName: customers.lastName, email: customers.email,
      phone: customers.phone, dni: customers.dni, createdAt: customers.createdAt,
      paidOrders, totalSpent, lastOrderAt: totals.lastOrderAt, lastOrderId: totals.lastOrderId, lastOrderNumber: totals.lastOrderNumber,
    }).from(customers).leftJoin(totals, eq(totals.customerId, customers.id))
      .where(where).orderBy(...order, desc(customers.id)).limit(CUSTOMERS_PER_PAGE).offset((page - 1) * CUSTOMERS_PER_PAGE),
    db.select({
      todos: count(),
      compradores: sql<number>`(count(*) filter (where ${segments.compradores}))::int`,
      recurrentes: sql<number>`(count(*) filter (where ${segments.recurrentes}))::int`,
      'sin-compras': sql<number>`(count(*) filter (where ${segments['sin-compras']}))::int`,
    }).from(customers).leftJoin(totals, eq(totals.customerId, customers.id)).where(searched),
    db.select({ value: count() }).from(customers).leftJoin(totals, eq(totals.customerId, customers.id)).where(where),
  ]);

  return { rows, counts, total: matching.value };
}
