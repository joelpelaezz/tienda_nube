import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { and, asc, eq } from 'drizzle-orm';
import { getSettings } from '@/app/admin/configuracion/actions';
import { EXPIRED_ORDER_NOTE } from '@/app/api/orders/expire/actions';
import { orderItems, orders, products, productVariants, shippingMethods } from '@/drizzle/schema';
import { getCurrentSession } from '@/lib/auth';
import { PAYMENT_METHOD_LABELS, isCheckoutPaymentMethod } from '@/lib/checkout-totals';
import { db } from '@/lib/db';
import { getCustomerStatusText, getPaymentAction, getProgress } from '@/lib/orders/customer-orders';
import { getPaymentDeadline } from '@/lib/orders/expiry';
import { getStatusLabel } from '@/lib/orders/status';
import { parsePositiveId } from '@/lib/payment-security';
import { getStorePaymentMethods } from '@/lib/store-payments';
import { formatDateTime, formatPrice } from '@/lib/utils/format';
import PayButton from './PayButton';

export default async function MyOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const orderId = parsePositiveId((await params).id);
  if (!orderId) notFound();
  const userId = parsePositiveId((await getCurrentSession())?.userId);
  if (!userId) redirect(`/ingresar?callbackUrl=/mis-pedidos/${orderId}`);

  // C4-TRACE: an order of another customer looks the same as one that does not exist.
  const [order] = await db.select().from(orders).where(and(eq(orders.id, orderId), eq(orders.userId, userId))).limit(1);
  if (!order) notFound();

  const settings = await getSettings();
  const [items, shipping, methods] = await Promise.all([
    db
      .select({
        id: orderItems.id,
        name: orderItems.productName,
        variant: productVariants.name,
        quantity: orderItems.quantity,
        unitPrice: orderItems.unitPrice,
        slug: products.slug,
        isVisible: products.isVisible,
      })
      .from(orderItems)
      .leftJoin(products, eq(products.id, orderItems.productId))
      .leftJoin(productVariants, eq(productVariants.id, orderItems.variantId))
      .where(eq(orderItems.orderId, orderId))
      .orderBy(asc(orderItems.id)),
    order.shippingMethod
      ? db.select({ name: shippingMethods.name }).from(shippingMethods).where(eq(shippingMethods.code, order.shippingMethod)).limit(1)
      : [],
    getStorePaymentMethods(settings),
  ]);

  const deadline = getPaymentDeadline(order.createdAt, settings.orderExpiryDays);
  const isActive = (id: string) => methods.some((method) => method.id === id);
  const action = getPaymentAction(order, {
    deadline,
    now: new Date(),
    canTransfer: isActive('transferencia'),
    canPayOnline: isActive('mercadopago'),
  });
  const progress = getProgress(order.status);
  const subtotal = items.reduce((total, item) => total + item.unitPrice * item.quantity, 0);
  const whatsappNumber = settings.whatsappNumber.replace(/\D/g, '');

  return (
    <>
      <nav className="text-sm text-gray-500 mb-6" aria-label="Ubicación">
        <Link href="/mis-pedidos" className="hover:text-primary">Mis pedidos</Link>
        <span className="mx-2">&gt;</span>
        <span className="text-primary">#{order.orderNumber}</span>
      </nav>
      <h1 className="my-orders-title">Pedido #{order.orderNumber}</h1>
      <p className="my-orders-muted">Hecho el {formatDateTime(order.createdAt)}</p>

      <section className="my-orders-card" aria-label="Estado del pedido">
        <span className={`my-orders-status my-orders-status--${order.status}`}>{getStatusLabel(order.status)}</span>
        <p>{getCustomerStatusText({ status: order.status, expired: Boolean(order.notes?.includes(EXPIRED_ORDER_NOTE)) })}</p>
        {progress && order.status !== 'pending' && (
          <ol className="my-orders-progress">
            {progress.map((step) => (
              <li key={step.label} className={step.done ? 'is-done' : undefined}>
                {step.label}{step.done && <span className="sr-only"> (listo)</span>}
              </li>
            ))}
          </ol>
        )}
        {action === 'overdue' && <p>El plazo para pagarlo ya venció. Si ya pagaste, escribinos y lo revisamos. Si no, podés hacer un pedido nuevo.</p>}
        {(action === 'transfer' || action === 'mercadopago') && deadline && (
          <p>Te reservamos los productos hasta el <strong>{formatDateTime(deadline)}</strong>.</p>
        )}
        {action === 'transfer' && <Link href={`/checkout/gracias?order=${order.id}`} className="my-orders-btn">Ver datos para transferir</Link>}
        {action === 'mercadopago' && <PayButton orderId={order.id} />}
      </section>

      <section className="my-orders-card">
        <h2>Productos</h2>
        <ul className="my-orders-items">
          {items.map((item) => (
            <li key={item.id}>
              <span>
                {item.slug && item.isVisible ? <Link href={`/productos/${item.slug}`}>{item.name}</Link> : item.name}
                <span className="my-orders-muted">{item.variant ? `${item.variant} · ` : ''}{item.quantity} × {formatPrice(item.unitPrice)}</span>
              </span>
              <span>{formatPrice(item.unitPrice * item.quantity)}</span>
            </li>
          ))}
        </ul>
        <dl className="my-orders-amounts">
          <div><dt>Subtotal</dt><dd>{formatPrice(subtotal)}</dd></div>
          {!!order.discount && <div><dt>Descuento{order.couponCode ? ` (${order.couponCode})` : ''}</dt><dd>−{formatPrice(order.discount)}</dd></div>}
          {(order.shippingMethod || !!order.shippingCost) && (
            <div>
              <dt>Envío{shipping[0] ? `: ${shipping[0].name}` : ''}{order.postalCode ? ` (CP ${order.postalCode})` : ''}</dt>
              <dd>{order.shippingCost ? formatPrice(order.shippingCost) : 'Sin cargo'}</dd>
            </div>
          )}
          <div className="my-orders-amounts-total"><dt>Total</dt><dd>{formatPrice(order.total)}</dd></div>
          {isCheckoutPaymentMethod(order.paymentMethod) && <div><dt>Medio de pago</dt><dd>{PAYMENT_METHOD_LABELS[order.paymentMethod]}</dd></div>}
          {order.shippingAddress && <div><dt>Entrega</dt><dd>{order.shippingAddress}</dd></div>}
        </dl>
      </section>

      <p className="my-orders-help">
        ¿Necesitás ayuda?{' '}
        {whatsappNumber ? (
          <a href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(`Hola, quiero consultar por mi pedido #${order.orderNumber}.`)}`} target="_blank" rel="noopener noreferrer">
            Escribinos por WhatsApp
          </a>
        ) : <Link href="/contacto">Escribinos</Link>}
        . También podés usar el <Link href="/arrepentimiento">Botón de arrepentimiento</Link>.
      </p>
    </>
  );
}
