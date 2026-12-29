import 'server-only';

import { after } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { getSettings } from '@/app/admin/configuracion/actions';
import { customers, orderItems, orders, productVariants, shippingMethods, users } from '@/drizzle/schema';
import { db } from '@/lib/db';
import { isEmailConfigured, sendEmail, type EmailMessage } from '@/lib/email';
import { getLinkBase } from '@/lib/site-url';
import { getPaymentDeadline } from './expiry';
import { buildCustomerEmail, buildMerchantEmail, isDeliverable, type CustomerEmailEvent, type MerchantEmailEvent } from './order-emails';

export type OrderEmailRequest = { orderId: number; customer: CustomerEmailEvent | null; merchant?: MerchantEmailEvent };

/** Resend accepts a few emails per second. */
const PAUSE_MS = 600;

async function loadOrder(orderId: number) {
  const [[order], items] = await Promise.all([
    db
      .select({
        id: orders.id, orderNumber: orders.orderNumber, total: orders.total, discount: orders.discount, shippingCost: orders.shippingCost,
        shippingName: shippingMethods.name, paymentMethod: orders.paymentMethod, createdAt: orders.createdAt,
        customerName: customers.firstName, customerEmail: customers.email, userEmail: users.email,
      })
      .from(orders)
      .leftJoin(customers, eq(customers.id, orders.customerId))
      .leftJoin(users, eq(users.id, orders.userId))
      .leftJoin(shippingMethods, eq(shippingMethods.code, orders.shippingMethod))
      .where(eq(orders.id, orderId))
      .limit(1),
    db
      .select({ name: orderItems.productName, variant: productVariants.name, quantity: orderItems.quantity, unitPrice: orderItems.unitPrice })
      .from(orderItems)
      .leftJoin(productVariants, eq(productVariants.id, orderItems.variantId))
      .where(eq(orderItems.orderId, orderId))
      .orderBy(asc(orderItems.id)),
  ]);
  return order ? { ...order, items } : null;
}

async function sendAll(requests: OrderEmailRequest[]) {
  const settings = await getSettings();
  const store = { storeName: settings.storeName, storeEmail: settings.storeEmail, siteUrl: getLinkBase(settings.publicSiteUrl) };
  let sent = 0;
  const send = async (message: EmailMessage) => {
    if (sent++) await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    // One refused email must not stop the others.
    await sendEmail(message).catch((error) => console.error('[order-emails]', error instanceof Error ? error.message : 'unknown error'));
  };

  for (const { orderId, customer, merchant } of requests) {
    const order = await loadOrder(orderId);
    if (!order) continue;
    const customerEmail = order.customerEmail || order.userEmail || '';
    const data = { ...order, customerEmail, deadline: getPaymentDeadline(order.createdAt, settings.orderExpiryDays) };
    if (merchant && settings.orderEmailsMerchant) {
      const message = buildMerchantEmail(merchant, data, store);
      if (message) await send(message);
    }
    if (customer && settings.orderEmailsCustomer && isDeliverable(customerEmail)) await send(buildCustomerEmail(customer, data, store));
  }
}

/** Sends the emails after the answer. Call it once the change is saved: a failure here never undoes an order. */
export function queueOrderEmails(requests: OrderEmailRequest[]) {
  const pending = requests.filter(({ customer, merchant }) => customer || merchant);
  if (!pending.length || !isEmailConfigured()) return;
  after(() => sendAll(pending).catch((error) => console.error('[order-emails]', error instanceof Error ? error.message : 'unknown error')));
}
