import { notFound } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { db } from '@/lib/db';
import { orders, orderPayments, orderItems, customers, productImages, productVariants } from '@/drizzle/schema';
import { eq, asc, inArray } from 'drizzle-orm';
import { getStatusBadgeClass, getStatusLabel } from '@/lib/orders/status';
import { formatDateTime, formatPrice } from '@/lib/utils/format';
import { PAYMENT_METHOD_LABELS, isCheckoutPaymentMethod } from '@/lib/checkout-totals';
import OrderStatusForm from './OrderStatusForm';
import PrintButton from './PrintButton';
import { can, getOrderStatusOptions } from '@/lib/permissions';
import { requirePagePermission } from '@/lib/auth';

export const dynamic = 'force-dynamic';

interface OrderDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function OrderDetailPage({ params }: OrderDetailPageProps) {
  const { role } = await requirePagePermission('orders.view');
  const orderId = parseInt((await params).id);
  if (isNaN(orderId)) notFound();

  const order = await db.select().from(orders).where(eq(orders.id, orderId)).then(r => r[0]);
  if (!order) notFound();

  const [items, customer, payments] = await Promise.all([
    db.select({
      id: orderItems.id,
      productName: orderItems.productName,
      quantity: orderItems.quantity,
      unitPrice: orderItems.unitPrice,
      productId: orderItems.productId,
      variantName: productVariants.name,
    })
      .from(orderItems)
      .leftJoin(productVariants, eq(productVariants.id, orderItems.variantId))
      .where(eq(orderItems.orderId, orderId)),
    order.customerId
      ? db.select().from(customers).where(eq(customers.id, order.customerId)).then(r => r[0])
      : null,
    db.select().from(orderPayments).where(eq(orderPayments.orderId, orderId)),
  ]);

  // Fetch images for order items
  const productIds = items.map(i => i.productId).filter(Boolean) as number[];
  let imagesMap: Record<number, string> = {};
  if (productIds.length > 0) {
    const images = await db.select().from(productImages).where(
      inArray(productImages.productId, productIds)
    );
    for (const img of images) {
      if (!imagesMap[img.productId]) {
        imagesMap[img.productId] = img.url;
      }
    }
  }

  const statusOptions = getOrderStatusOptions(role, order.status);
  const subtotal = items.reduce((sum, i) => sum + (i.unitPrice * i.quantity), 0);

  return (
    <div>
      {/* Back link */}
      <div className="admin-edit-back">
        <Link href="/admin/ventas" className="admin-edit-back-link">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" />
          </svg>
          Volver a ventas
        </Link>
      </div>

      {/* Header */}
      <div className="admin-edit-header">
        <div className="admin-edit-header-left">
          <h1 className="admin-page-title">Orden {order.orderNumber}</h1>
          <span className={getStatusBadgeClass(order.status)}>
            {getStatusLabel(order.status)}
          </span>
        </div>
        <div className="admin-edit-header-actions">
          <PrintButton />
        </div>
      </div>

      <div className="admin-detail-grid">
        {/* Left — items + notes */}
        <div className="admin-detail-main">
          {/* Items */}
          <div className="admin-card">
            <h3 className="admin-detail-section-title">Productos</h3>
            {items.map((item) => (
              <div key={item.id} className="admin-detail-item">
                <div className="admin-detail-item-img">
                  {imagesMap[item.productId!] ? (
                    <Image src={imagesMap[item.productId!]} alt={item.productName} width={96} height={96} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <div className="admin-detail-item-img-placeholder">📷</div>
                  )}
                </div>
                <div className="admin-detail-item-info">
                  <div className="admin-detail-item-name">{item.productName}{item.variantName ? ` (${item.variantName})` : ''}</div>
                  <div className="admin-detail-item-qty">x{item.quantity}</div>
                </div>
                <div className="admin-detail-item-price">
                  {formatPrice(item.unitPrice * item.quantity)}
                </div>
              </div>
            ))}

            <div className="admin-detail-divider" />

            <div className="admin-detail-row">
              <span className="admin-detail-row-label">Subtotal</span>
              <span className="admin-detail-row-value">{formatPrice(subtotal)}</span>
            </div>
            <div className="admin-detail-row">
              <span className="admin-detail-row-label">Envío</span>
              <span className="admin-detail-row-value">{order.shippingCost ? formatPrice(order.shippingCost) : 'Sin cargo'}</span>
            </div>
            {!!order.discount && (
              <div className="admin-detail-row">
                <span className="admin-detail-row-label">Descuento{order.couponCode ? ` (${order.couponCode})` : ''}</span>
                <span className="admin-detail-row-value">−{formatPrice(order.discount)}</span>
              </div>
            )}
            <div className="admin-detail-divider" />
            <div className="admin-detail-row">
              <span className="admin-detail-row-label" style={{ fontWeight: 'var(--nimbus-fw-bold)' }}>Total</span>
              <span className="admin-detail-row-value" style={{ fontSize: 'var(--nimbus-fs-h5)' }}>{formatPrice(order.total)}</span>
            </div>
          </div>

          {/* Notes */}
          {order.notes && (
            <div className="admin-card">
              <h3 className="admin-detail-section-title">Notas</h3>
              <p style={{ fontSize: 'var(--nimbus-fs-body)', color: 'var(--nimbus-neutral-text-high)' }}>{order.notes}</p>
            </div>
          )}
        </div>

        {/* Right — sidebar */}
        <div className="admin-detail-sidebar">
          {/* Customer */}
          <div className="admin-card">
            <h3 className="admin-detail-section-title">Cliente</h3>
            {customer ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--nimbus-space-3)', marginBottom: 'var(--nimbus-space-4)' }}>
                <div className="admin-detail-customer-avatar">
                  {customer.firstName[0]}{customer.lastName[0]}
                </div>
                <div>
                  <div className="admin-detail-customer-name">
                    {can(role, 'customers') ? (
                      <Link href={`/admin/clientes/${customer.id}`} className="admin-productos-product-link">
                        {customer.firstName} {customer.lastName}
                      </Link>
                    ) : `${customer.firstName} ${customer.lastName}`}
                  </div>
                  <div className="admin-detail-customer-email">{customer.email || 'Sin email'}</div>
                </div>
              </div>
            ) : (
              <p className="admin-detail-row-value--muted">Sin cliente asignado</p>
            )}
          </div>

          {/* Payment info */}
          <div className="admin-card">
            <h3 className="admin-detail-section-title">Pago</h3>
            {/* C4-TRACE: surface provider exceptions without changing fulfillment. */}
            {can(role, 'orders.manage') && payments.filter(p => p.reconciliationReason).map(p => (
              <div key={p.providerPaymentId} role="alert" style={{ padding: '12px', marginBottom: '12px', background: '#fff3cd', color: '#664d03' }}>
                <strong>Requiere conciliación:</strong> {p.reconciliationReason === 'refund' ? 'reintegro informado por Mercado Pago' : p.reconciliationReason === 'reservation_error' ? 'reserva inconsistente' : 'pago tardío o adicional'}.
                {' '}Pago {p.providerPaymentId}; reintegrado ${(p.refundedAmount / 100).toFixed(2)}. Revisá el pedido manualmente.
              </div>
            ))}
            <div className="admin-detail-row">
              <span className="admin-detail-row-label">Método</span>
              <span className="admin-detail-row-value">{order.mpPaymentId || payments.length > 0
                ? 'Mercado Pago'
                : isCheckoutPaymentMethod(order.paymentMethod) ? PAYMENT_METHOD_LABELS[order.paymentMethod] : 'Sin pago online registrado'}</span>
            </div>
            <div className="admin-detail-row">
              <span className="admin-detail-row-label">Estado</span>
              <span className={getStatusBadgeClass(order.status)}>
                {getStatusLabel(order.status)}
              </span>
            </div>
            {order.paymentMethod === 'transferencia' && order.status === 'pending' && can(role, 'orders.manage') && (
              <p className="admin-field-help">Cuando veas {formatPrice(order.total)} en tu cuenta, pasá el pedido a Pagado.</p>
            )}
            {statusOptions.length > 0
              ? <OrderStatusForm orderId={order.id} currentStatus={order.status} options={statusOptions} />
              : <p className="admin-field-help">{order.status === 'pending' ? 'Todavía no está pagado: esperá a que lo confirme ventas.' : 'Tu rol no puede cambiar este pedido.'}</p>}
          </div>

          {/* Dates */}
          <div className="admin-card">
            <h3 className="admin-detail-section-title">Fechas</h3>
            <div className="admin-detail-row">
              <span className="admin-detail-row-label">Creada</span>
              <span className="admin-detail-row-value">{formatDateTime(order.createdAt)}</span>
            </div>
            <div className="admin-detail-row">
              <span className="admin-detail-row-label">Actualizada</span>
              <span className="admin-detail-row-value">{formatDateTime(order.updatedAt)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
