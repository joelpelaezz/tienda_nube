import { describe, expect, it } from 'vitest';
import { buildProviderOrder, isProviderOrderId, readProviderOrder, toDuration } from './mercadopago';

const now = new Date('2027-01-10T12:00:00Z');
const after = (minutes: number) => new Date(now.getTime() + minutes * 60_000);

describe('toDuration', () => {
  it('writes the time left in ISO 8601, never longer than what is left', () => {
    expect(toDuration(after(3 * 24 * 60), now)).toBe('P3D');
    expect(toDuration(after(26 * 60 + 5.9), now)).toBe('P1DT2H5M');
    expect(toDuration(after(45), now)).toBe('PT45M');
  });

  it('has no duration when there is less than a minute left', () => {
    expect(toDuration(after(0.5), now)).toBeNull();
    expect(toDuration(after(-10), now)).toBeNull();
  });
});

describe('buildProviderOrder', () => {
  const input = { orderId: 42, orderNumber: 'TS-42', total: 1234550, email: 'ana@prueba.test', siteUrl: 'https://tienda.test', storeName: 'Tendencia Ñandú & Co', validity: 'P3D' };

  it('sends the saved total as a text with two decimals, equal to its only item', () => {
    const order = buildProviderOrder(input);
    expect(order).toMatchObject({
      type: 'online', processing_mode: 'manual', total_amount: '12345.50', external_reference: '42',
      payer: { email: 'ana@prueba.test' }, items: [{ title: 'Pedido TS-42', unit_price: '12345.50', quantity: 1 }],
    });
    expect(buildProviderOrder({ ...input, total: 5 }).total_amount).toBe('0.05');
  });

  it('limits both the checkout and the cash tickets to the reservation', () => {
    expect(buildProviderOrder(input)).toMatchObject({ expiration_time: 'P3D', config: { default_payment_due_date: 'P3D' } });
    const unlimited = buildProviderOrder({ ...input, validity: null });
    expect(unlimited).not.toHaveProperty('expiration_time');
    expect(unlimited.config).not.toHaveProperty('default_payment_due_date');
  });

  it('brings the buyer back to the store, and to the order when the payment fails', () => {
    expect(buildProviderOrder(input).config.online).toEqual({
      success_url: 'https://tienda.test/checkout/gracias', pending_url: 'https://tienda.test/checkout/gracias',
      failure_url: 'https://tienda.test/mis-pedidos/42', auto_return: 'approved',
    });
  });

  it('shows a plain store name on the card statement', () => {
    expect(buildProviderOrder(input).config.statement_descriptor).toBe('TENDENCIA NANDU CO');
    expect(buildProviderOrder({ ...input, storeName: '***' }).config).not.toHaveProperty('statement_descriptor');
  });
});

const paid = {
  id: 'ORD01ABC', status: 'processed', status_detail: 'accredited', external_reference: '42', currency: 'ARS', total_amount: '10.29',
  transactions: { payments: [{ id: 'PAY01', amount: '10.29', status: 'processed', status_detail: 'accredited' }] },
};

describe('readProviderOrder', () => {
  it('accepts a paid order with its amount in cents', () => {
    expect(readProviderOrder(paid)).toEqual({ kind: 'payment', status: 'approved', reference: '42', amount: 1029, refunded: 0 });
  });

  it('ignores rejected attempts of an order that was paid later', () => {
    const payments = [{ amount: '10.29', status: 'failed' }, ...paid.transactions.payments];
    expect(readProviderOrder({ ...paid, transactions: { payments } })).toMatchObject({ kind: 'payment', amount: 1029 });
  });

  it('has no amount when the order was not fully paid, or in another currency', () => {
    for (const change of [
      { currency: 'USD' }, { currency: undefined }, { total_amount: '10.291' }, { total_amount: undefined }, { transactions: undefined },
      { transactions: { payments: [{ amount: '5.00', status: 'processed' }] } },
      { transactions: { payments: [{ amount: '10.29', status: 'processing' }] } },
    ]) expect(readProviderOrder({ ...paid, ...change })).toMatchObject({ kind: 'payment', amount: null });
  });

  it('reads total and partial refunds', () => {
    const refunded = { ...paid, status: 'refunded', status_detail: 'refunded', transactions: { payments: [{ amount: '10.29', status: 'refunded' }] } };
    expect(readProviderOrder(refunded)).toMatchObject({ status: 'refunded', amount: 1029, refunded: 1029 });

    const partial = (refunds: unknown) => readProviderOrder({ ...paid, status_detail: 'partially_refunded', transactions: { ...paid.transactions, refunds } });
    expect(partial([{ amount: '3.25', status: 'processed' }, { amount: '1.00', status: 'processed' }, { amount: '2.00', status: 'failed' }])).toMatchObject({ status: 'approved', refunded: 425 });
    // An impossible amount is never guessed.
    for (const refunds of [undefined, [], [{ amount: 'x', status: 'processed' }], [{ amount: '10.30', status: 'processed' }]]) {
      expect(partial(refunds)).toMatchObject({ refunded: null });
    }
  });

  it('waits while the order has no final result', () => {
    for (const status of ['created', 'processing', 'action_required', 'failed', 'canceled', 'expired']) {
      expect(readProviderOrder({ ...paid, status })).toEqual({ kind: 'ignore' });
    }
  });

  it('sends chargebacks and unknown states to review', () => {
    expect(readProviderOrder({ ...paid, status: 'charged_back' })).toEqual({ kind: 'review', reason: 'chargeback' });
    expect(readProviderOrder({ ...paid, status: 'something_new' })).toEqual({ kind: 'review', reason: 'provider_state' });
    expect(readProviderOrder({ ...paid, status_detail: 'something_new' })).toEqual({ kind: 'review', reason: 'provider_state' });
  });
});

describe('isProviderOrderId', () => {
  it('accepts only order identifiers', () => {
    expect(isProviderOrderId('ORD01JQ4S4KY8HWQ6NA5PXB65B3D3')).toBe(true);
    expect(isProviderOrderId('ORDTST01M4V4VSXCTN8ZN1FJ02KKMFGE')).toBe(true);
    for (const value of ['123456', 'PAY01', 'ORD/../x', '', null, 5]) expect(isProviderOrderId(value)).toBe(false);
  });
});
