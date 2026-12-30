import { and, desc, eq, gte, inArray, isNotNull, or, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import {
  contactMessages, customers, orderPayments, orders, paymentExceptions, products, productStockMovements, productVariants, stockMovements,
} from '@/drizzle/schema';
import { hasVisibleVariants } from '@/lib/products/has-variants';
import { can, type StaffRole } from '@/lib/permissions';
import { buildNotifications, type AdminNotification } from './notifications';

export const NOTIFICATIONS_PER_KIND = 50;
/** Payment issues have no "solved" state, so they leave this list by age. Ventas always shows them all. */
export const PAYMENT_ISSUE_DAYS = 30;

/** Pending work that the role can solve. Callers must check the session. */
export async function getNotifications(role: StaffRole, limit = NOTIFICATIONS_PER_KIND): Promise<AdminNotification[]> {
  // The payment webhook does not touch orders.updated_at, so the payment date tells when the order was paid.
  // C4-TRACE: `${orders}."id"` because `${orders.id}` inside a select is written as a bare "id".
  const paidAt = sql`(select max(op.created_at) from order_payments op where op.order_id = ${orders}."id")`;
  const orderDate = sql`case when ${orders.status} = 'pending' then ${orders.createdAt} else greatest(${orders.updatedAt}, ${paidAt}) end`
    .mapWith(orders.createdAt);

  const soldOutVariant = and(eq(stockMovements.movementType, 'venta'), sql`${productVariants.stock} <= 0`, eq(productVariants.isVisible, true), eq(products.isVisible, true));
  const soldOutProduct = and(eq(productStockMovements.movementType, 'venta'), sql`${products.stock} <= 0`, eq(products.isVisible, true), sql`not ${hasVisibleVariants}`);
  const lastVariantSale = sql`max(${stockMovements.createdAt})`.mapWith(stockMovements.createdAt);
  const lastProductSale = sql`max(${productStockMovements.createdAt})`.mapWith(productStockMovements.createdAt);

  const [canSell, canCollect, canAnswer, canRestock] = (['orders.view', 'orders.manage', 'customers', 'stock'] as const).map((permission) => can(role, permission));
  const issuesSince = new Date(Date.now() - PAYMENT_ISSUE_DAYS * 24 * 60 * 60_000);

  const [pendingOrders, messages, latePayments, exceptions, variants, simpleProducts] = await Promise.all([
    !canSell ? [] : db.select({
      id: orders.id, orderNumber: orders.orderNumber, status: orders.status, total: orders.total, paymentMethod: orders.paymentMethod,
      firstName: sql<string | null>`coalesce(${orders.contactFirstName}, ${customers.firstName})`,
      lastName: sql<string | null>`coalesce(${orders.contactLastName}, ${customers.lastName})`, date: orderDate,
    }).from(orders).leftJoin(customers, eq(orders.customerId, customers.id))
      .where(inArray(orders.status, canCollect ? ['pending', 'confirmed'] : ['confirmed'])).orderBy(desc(orderDate)).limit(limit),
    !canAnswer ? [] : db.select({ id: contactMessages.id, name: contactMessages.name, message: contactMessages.message, date: contactMessages.createdAt })
      .from(contactMessages).where(eq(contactMessages.status, 'new')).orderBy(desc(contactMessages.createdAt)).limit(limit),
    !canCollect ? [] : db.select({ paymentId: orderPayments.providerPaymentId, reason: orderPayments.reconciliationReason, orderId: orders.id, orderNumber: orders.orderNumber, date: orderPayments.updatedAt })
      .from(orderPayments).innerJoin(orders, eq(orderPayments.orderId, orders.id))
      .where(and(isNotNull(orderPayments.reconciliationReason), gte(orderPayments.updatedAt, issuesSince))).orderBy(desc(orderPayments.updatedAt)).limit(limit),
    !canCollect ? [] : db.select({ paymentId: paymentExceptions.providerPaymentId, reason: paymentExceptions.reason, orderId: paymentExceptions.orderId, orderNumber: orders.orderNumber, date: paymentExceptions.createdAt })
      .from(paymentExceptions).leftJoin(orders, eq(paymentExceptions.orderId, orders.id))
      .where(gte(paymentExceptions.createdAt, issuesSince)).orderBy(desc(paymentExceptions.createdAt)).limit(limit),
    !canRestock ? [] : db.select({ id: productVariants.id, productId: products.id, product: products.name, variant: productVariants.name, date: lastVariantSale })
      .from(stockMovements).innerJoin(productVariants, eq(stockMovements.variantId, productVariants.id)).innerJoin(products, eq(productVariants.productId, products.id))
      .where(and(soldOutVariant, or(sql`${products.productType} is null`, sql`${products.productType} <> 'digital'`)))
      .groupBy(productVariants.id, products.id).orderBy(desc(lastVariantSale)).limit(limit),
    !canRestock ? [] : db.select({ id: products.id, product: products.name, date: lastProductSale })
      .from(productStockMovements).innerJoin(products, eq(productStockMovements.productId, products.id))
      .where(and(soldOutProduct, or(sql`${products.productType} is null`, sql`${products.productType} <> 'digital'`)))
      .groupBy(products.id).orderBy(desc(lastProductSale)).limit(limit),
  ]);

  const unknownDate = new Date(0);
  const notifications = buildNotifications({
    orders: pendingOrders.map(({ firstName, lastName, date, ...order }) => ({
      ...order, customer: [firstName, lastName].filter(Boolean).join(' ') || null, date: date ?? unknownDate,
    })),
    messages: messages.map((message) => ({ ...message, date: message.date ?? unknownDate })),
    paymentIssues: [...latePayments, ...exceptions].map((issue) => ({ ...issue, reason: issue.reason ?? '' })),
    outOfStock: [
      ...variants.map((row) => ({ key: `v-${row.id}`, productId: row.productId, name: `${row.product} (${row.variant})`, date: row.date ?? unknownDate })),
      ...simpleProducts.map((row) => ({ key: `p-${row.id}`, productId: row.id, name: row.product, date: row.date ?? unknownDate })),
    ],
  });
  return can(role, 'catalog') ? notifications : notifications.map((item) => (item.kind === 'stock' ? { ...item, href: '/admin/inventario' } : item));
}
