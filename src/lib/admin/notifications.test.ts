import { describe, expect, it } from 'vitest';
import { buildNotifications, countUnseen, type NotificationSources } from './notifications';

const at = (day: number) => new Date(Date.UTC(2026, 11, day));
const empty: NotificationSources = { orders: [], messages: [], paymentIssues: [], outOfStock: [] };

describe('buildNotifications', () => {
  it('says what to do with each order', () => {
    const [paid, transfer, card] = buildNotifications({
      ...empty,
      orders: [
        { id: 1, orderNumber: 'TS-1', status: 'pending', total: 100000, paymentMethod: 'mercadopago', customer: 'Ana Paz', date: at(1) },
        { id: 2, orderNumber: 'TS-2', status: 'pending', total: 250000, paymentMethod: 'transferencia', customer: null, date: at(2) },
        { id: 3, orderNumber: 'TS-3', status: 'confirmed', total: 100000, paymentMethod: null, customer: 'Leo Ruiz', date: at(3) },
      ],
    });
    expect(paid).toMatchObject({ kind: 'pedidos', title: 'Pedido TS-3 pagado: falta empaquetarlo', href: '/admin/ventas/3', detail: 'Leo Ruiz · $1.000' });
    expect(transfer).toMatchObject({ title: 'Pedido TS-2: revisá si llegó la transferencia', detail: '$2.500' });
    expect(card).toMatchObject({ title: 'Pedido TS-1 pendiente de pago', detail: 'Ana Paz · $1.000' });
  });

  it('mixes every kind, newest first, with unique ids', () => {
    const items = buildNotifications({
      orders: [{ id: 1, orderNumber: 'TS-1', status: 'pending', total: 100, paymentMethod: null, customer: null, date: at(1) }],
      messages: [{ id: 1, name: 'Ana', message: 'Hola   qué\ntal '.repeat(30), date: at(4) }],
      paymentIssues: [{ paymentId: '9', reason: 'refund', orderId: null, orderNumber: null, date: at(3) }],
      outOfStock: [{ key: 'p-1', productId: 1, name: 'Remera', date: at(2) }],
    });
    expect(items.map((item) => item.kind)).toEqual(['mensajes', 'pagos', 'stock', 'pedidos']);
    expect(new Set(items.map((item) => item.id)).size).toBe(4);
    expect(items[0].href).toBe('/admin/clientes/mensajes?mensaje=1');
    expect(items[0].detail.length).toBeLessThanOrEqual(121);
    expect(items[0].detail).not.toContain('\n');
    expect(items[1]).toMatchObject({ href: '/admin/ventas', title: 'Pago para revisar: reintegro' });
  });
});

it('countUnseen counts what arrived after the last visit', () => {
  const items = [{ date: at(3).toISOString() }, { date: at(1).toISOString() }];
  expect(countUnseen(items, null)).toBe(2);
  expect(countUnseen(items, at(2).toISOString())).toBe(1);
  expect(countUnseen(items, at(3).toISOString())).toBe(0);
});
