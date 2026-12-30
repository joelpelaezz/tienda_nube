import { randomUUID } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { and, eq, isNull, or } from 'drizzle-orm';
import { getSettings } from '@/app/admin/configuracion/actions';
import { customers, orders, users } from '@/drizzle/schema';
import { getCurrentSession } from '@/lib/auth';
import { db } from '@/lib/db';
import { PROVIDER_ORDERS_URL, buildProviderOrder, isMercadoPagoConfigured, isProviderOrderId, toDuration } from '@/lib/mercadopago';
import { getPaymentDeadline } from '@/lib/orders/expiry';
import { parsePositiveId } from '@/lib/payment-security';
import { getLinkBase } from '@/lib/site-url';

const notAvailable = () => NextResponse.json({ error: 'Pedido no disponible' }, { status: 404 });

export async function POST(req: NextRequest) {
  try {
    const session = await getCurrentSession();
    const userId = parsePositiveId(session?.userId);
    if (!userId) return NextResponse.json({ error: 'Iniciá sesión' }, { status: 401 });
    const body = await req.json().catch(() => null);
    const orderId = parsePositiveId(body?.orderId);
    if (!orderId) return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 });

    // C4-TRACE: one indistinguishable response for absent, unowned, legacy and non-pending orders.
    const [order] = await db
      .select({ orderNumber: orders.orderNumber, total: orders.total, createdAt: orders.createdAt, contactEmail: orders.contactEmail, email: customers.email, userEmail: users.email })
      .from(orders)
      .innerJoin(users, eq(users.id, orders.userId))
      .leftJoin(customers, eq(customers.id, orders.customerId))
      .where(and(
        eq(orders.id, orderId), eq(orders.userId, userId), eq(orders.status, 'pending'),
        // C4-TRACE: an order priced for a transfer cannot be paid through Mercado Pago.
        or(isNull(orders.paymentMethod), eq(orders.paymentMethod, 'mercadopago')),
      ))
      .limit(1);
    if (!order || !Number.isSafeInteger(order.total) || order.total <= 0) return notAvailable();

    // C4-TRACE: Mercado Pago stops taking the payment before the order can expire and release its stock.
    const settings = await getSettings();
    const deadline = getPaymentDeadline(order.createdAt, settings.orderExpiryDays);
    const validity = deadline ? toDuration(deadline, new Date()) : null;
    if (deadline && !validity) return notAvailable();

    if (!isMercadoPagoConfigured()) return NextResponse.json({ error: 'Mercado Pago no configurado' }, { status: 503 });

    const response = await fetch(PROVIDER_ORDERS_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.MERCADOPAGO_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': randomUUID(),
      },
      // C4-TRACE: the amount and the address come from the saved order and settings, never from the request.
      body: JSON.stringify(buildProviderOrder({
        orderId,
        orderNumber: order.orderNumber,
        total: order.total,
        email: order.contactEmail || order.email || order.userEmail,
        siteUrl: getLinkBase(settings.publicSiteUrl),
        storeName: settings.storeName,
        validity,
      })),
      signal: AbortSignal.timeout(15000),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      // Only the error codes: the details can repeat the buyer's data.
      const codes = Array.isArray(data?.errors) ? data.errors.map((error: { code?: unknown }) => String(error?.code)).join(', ') : '';
      console.error(`[mercadopago] order not created: ${response.status} ${codes}`);
      return NextResponse.json({ error: 'No pudimos iniciar el pago' }, { status: 502 });
    }
    if (!isProviderOrderId(data?.id) || typeof data.checkout_url !== 'string' || !data.checkout_url.startsWith('https://')) {
      console.error('[mercadopago] unexpected answer when creating the order');
      return NextResponse.json({ error: 'No pudimos iniciar el pago' }, { status: 502 });
    }
    return NextResponse.json({ checkoutUrl: data.checkout_url });
  } catch (error) {
    console.error('[mercadopago] create order:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}
