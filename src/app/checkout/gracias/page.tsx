import '../checkout.css';

import Link from 'next/link';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import CartDrawer from '@/components/CartDrawer';
import { DEFAULT_TRACKING_MESSAGE } from '@/lib/checkout-messages';
import { getPaymentDeadline } from '@/lib/orders/expiry';
import { PAID_STATUSES } from '@/lib/orders/status';
import { formatDateTime, formatPrice } from '@/lib/utils/format';
import { db } from '@/lib/db';
import { orderItems, orders } from '@/drizzle/schema';
import { and, eq } from 'drizzle-orm';
import { getCurrentSession } from '@/lib/auth';
import { hasBankDetails } from '@/lib/bank-transfer';
import { parsePositiveId } from '@/lib/payment-security';
import { TrackPurchase } from '@/components/TrackEvent';
import { toAnalyticsItem } from '@/lib/analytics';
import CopyButton from './CopyButton';
import { getSettings } from '@/app/admin/configuracion/actions';

export default async function CheckoutGraciasPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string; external_reference?: string; status?: string; payment_id?: string }>;
}) {
  const params = await searchParams;
  const paymentStatus = params.status;
  // C4-TRACE: follow-up message is configurable from the checkout options section.
  const storeSettings = await getSettings();
  const trackingMessage = storeSettings.checkoutTrackingMessage;

  // C4-TRACE: an order, and the bank details to pay it, are only shown to the customer who placed it.
  const orderId = parsePositiveId(params.order ?? params.external_reference);
  const userId = orderId ? parsePositiveId((await getCurrentSession())?.userId) : null;
  const [order] = orderId && userId
    ? await db
        .select({ orderNumber: orders.orderNumber, total: orders.total, status: orders.status, paymentMethod: orders.paymentMethod, createdAt: orders.createdAt })
        .from(orders)
        .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
        .limit(1)
    : [];
  const isApproved = paymentStatus === 'approved' || PAID_STATUSES.some((status) => status === order?.status);
  const isProcessing = order?.status === 'pending' && (paymentStatus === 'pending' || paymentStatus === 'in_process');
  // Other methods are measured when the order is placed.
  const paidItems = orderId && order && isApproved && order.paymentMethod === 'mercadopago'
    ? await db
        .select({ id: orderItems.productId, name: orderItems.productName, price: orderItems.unitPrice, quantity: orderItems.quantity })
        .from(orderItems)
        .where(eq(orderItems.orderId, orderId))
    : [];
  const orderNumber = order?.orderNumber ?? '';
  const total = order?.total ?? 0;
  const deadline = order?.status === 'pending' ? getPaymentDeadline(order.createdAt, storeSettings.orderExpiryDays) : null;

  if (order?.paymentMethod === 'transferencia' && order.status === 'pending' && hasBankDetails(storeSettings)) {
    const rows = [
      { label: 'Total a transferir', value: formatPrice(total), copy: String(total / 100) },
      { label: 'Titular', value: storeSettings.bankTransferHolder },
      { label: 'Alias', value: storeSettings.bankTransferAlias, copy: storeSettings.bankTransferAlias },
      { label: 'CBU o CVU', value: storeSettings.bankTransferCbu, copy: storeSettings.bankTransferCbu },
    ].filter((row) => row.value);
    const whatsappNumber = storeSettings.whatsappNumber.replace(/\D/g, '');
    const receiptMessage = `Hola, te paso el comprobante del pedido #${orderNumber} por ${formatPrice(total)}.`;

    return (
      <>
        <Header />
        <CartDrawer />
        <main className="container py-16 text-center">
          <h1 className="checkout-gracias-title">Hacé la transferencia</h1>
          <p className="checkout-gracias-subtitle">
            Tu pedido <strong>#{orderNumber}</strong> quedó registrado. Lo preparamos cuando recibamos el pago.
            {deadline && <> Te reservamos los productos hasta el <strong>{formatDateTime(deadline)}</strong>.</>}
          </p>
          <dl className="checkout-gracias-details">
            {rows.map((row) => (
              <div key={row.label} className="ch-bank-row">
                <dt>{row.label}</dt>
                <dd>{row.value}</dd>
                {row.copy && <CopyButton value={row.copy} label={row.label} />}
              </div>
            ))}
          </dl>
          <div className="checkout-gracias-actions">
            {whatsappNumber && (
              <a
                href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(receiptMessage)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="ch-btn ch-btn-primary"
              >
                Enviar comprobante por WhatsApp
              </a>
            )}
            <Link href={`/mis-pedidos/${orderId}`} className="ch-btn ch-btn-secondary">
              Ver mi pedido
            </Link>
            <Link href="/productos" className="ch-btn ch-btn-secondary">
              Seguir comprando
            </Link>
          </div>
        </main>
        <Footer />
      </>
    );
  }

  return (
    <>
      <Header />
      <CartDrawer />
      <main className="container py-16 text-center">
        {isApproved ? (
          <>
            {order && paidItems.length > 0 && (
              <TrackPurchase
                order={{
                  orderNumber: order.orderNumber,
                  total,
                  paymentMethod: 'mercadopago',
                  items: paidItems.map((item) => toAnalyticsItem({ ...item, id: item.id ?? item.name })),
                }}
              />
            )}
            <div className="checkout-gracias-icon">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
            </div>

            <h1 className="checkout-gracias-title">¡Pago confirmado!</h1>

            <p className="checkout-gracias-subtitle">
              Tu pedido <strong>#{orderNumber}</strong> fue pagado exitosamente.
            </p>

            <div className="checkout-gracias-details">
              {total > 0 && (
                <div className="checkout-gracias-total">
                  Total pagado: <strong>{formatPrice(total)}</strong>
                </div>
              )}
              <p className="checkout-gracias-text">
                {trackingMessage || DEFAULT_TRACKING_MESSAGE}
              </p>
            </div>
          </>
        ) : (
          <>
            <div
              className="checkout-gracias-icon"
              style={{ background: '#fff7ed', color: '#ea580c' }}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </div>

            <h1 className="checkout-gracias-title">Pedido registrado</h1>

            <p className="checkout-gracias-subtitle">
              Tu pedido <strong>#{orderNumber}</strong> fue registrado.
            </p>

            <div className="checkout-gracias-details">
              {total > 0 && (
                <div className="checkout-gracias-total">
                  Total: <strong>{formatPrice(total)}</strong>
                </div>
              )}
              <p className="checkout-gracias-text">
                {isProcessing
                  ? 'Mercado Pago está esperando o revisando tu pago. Cuando se acredite, lo vas a ver en Mis pedidos.'
                  : 'Completá el pago para confirmar tu pedido.'}
                {deadline && <> Te reservamos los productos hasta el <strong>{formatDateTime(deadline)}</strong>.</>}
              </p>
            </div>
          </>
        )}

        <div className="checkout-gracias-actions">
          {order && (
            <Link href={`/mis-pedidos/${orderId}`} className="ch-btn ch-btn-secondary">
              Ver mi pedido
            </Link>
          )}
          <Link href="/productos" className="ch-btn ch-btn-primary">
            Seguir comprando
          </Link>
          <Link href="/" className="ch-btn ch-btn-secondary">
            Volver al inicio
          </Link>
        </div>
      </main>
      <Footer />
    </>
  );
}
