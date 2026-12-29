import { createHmac } from 'crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({ insert: vi.fn(), select: vi.fn(), transaction: vi.fn(), execute: vi.fn(), values: vi.fn(), conflict: vi.fn(), limit: vi.fn() }));
vi.mock('@/lib/db', () => ({ db: { insert: mocks.insert, select: mocks.select, transaction: mocks.transaction } }));
vi.mock('@/lib/orders/send-order-emails', () => ({ queueOrderEmails: vi.fn() }));
import { POST } from './route';

function request() {
  const hash = createHmac('sha256', 'secret').update('id:ord123;request-id:req;ts:1;').digest('hex');
  return new NextRequest('http://localhost/api/mercadopago/webhook?data.id=ORD123', {
    method: 'POST', headers: { 'x-signature': `ts=1,v1=${hash}`, 'x-request-id': 'req' },
    body: JSON.stringify({ type: 'order', data: { id: 'ORD123' } }),
  });
}

const paid = {
  id: 'ORD123', status: 'processed', status_detail: 'accredited', external_reference: '42', currency: 'ARS', total_amount: '10.00',
  transactions: { payments: [{ amount: '10.00', status: 'processed' }] },
};

describe('payment webhook reconciliation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.MERCADOPAGO_WEBHOOK_SECRET = 'secret';
    process.env.MERCADOPAGO_ACCESS_TOKEN = 'token';
    mocks.conflict.mockResolvedValue(undefined);
    mocks.insert.mockReturnValue({ values: mocks.values });
    mocks.values.mockReturnValue({ onConflictDoNothing: mocks.conflict });
    mocks.select.mockReturnValue({ from: () => ({ where: () => ({ limit: mocks.limit }) }) });
    mocks.limit.mockResolvedValue([{ status: 'pending', total: 1000 }]);
    mocks.execute.mockResolvedValue(undefined);
    mocks.transaction.mockImplementation(async (fn) => fn(mocks));
  });

  async function send(payment: object) {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => payment }));
    return POST(request());
  }

  it.each([
    [{ id: 'ORD123', status: 'charged_back', secret: 'do-not-store' }, 'chargeback', null],
    [{ id: 'ORD123', status: 'unrecognized', secret: 'do-not-store' }, 'provider_state', null],
    [{ ...paid, id: 'ORD999' }, 'provider_id_mismatch', null],
    [{ ...paid, external_reference: 'secret!' }, 'invalid_reference', null],
    [{ ...paid, currency: 'USD' }, 'payment_mismatch', 42],
    [{ ...paid, total_amount: '9.00' }, 'payment_mismatch', 42],
    [{ ...paid, status_detail: 'partially_refunded' }, 'invalid_refund', 42],
  ])('persists sanitized exception without fulfillment', async (payment, reason, orderId) => {
    expect((await send(payment)).status).toBe(200);
    expect(mocks.values).toHaveBeenCalledWith({ providerPaymentId: 'ORD123', reason, orderId });
    expect(mocks.execute).toHaveBeenCalledOnce();
  });

  it.each(['created', 'processing', 'failed', 'expired'])('acknowledges an order that is still %s without saving anything', async (status) => {
    expect((await send({ ...paid, status })).status).toBe(200);
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it('asks Mercado Pago for the order instead of trusting the notification', async () => {
    await send({ ...paid, status: 'created' });
    expect(fetch).toHaveBeenCalledWith('https://api.mercadopago.com/v1/orders/ORD123', expect.objectContaining({ headers: { Authorization: 'Bearer token' } }));
  });

  it('asks for a retry when Mercado Pago does not answer', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }));
    expect((await POST(request())).status).toBe(500);
  });

  it('records an unknown order independently of the order table', async () => {
    mocks.limit.mockResolvedValue([]);
    expect((await send(paid)).status).toBe(200);
    expect(mocks.values).toHaveBeenCalledWith({ providerPaymentId: 'ORD123', reason: 'unknown_order', orderId: null });
  });

  it('returns an error for retry if exception persistence fails, without logging details', async () => {
    mocks.conflict.mockRejectedValue(new Error('secret provider payload'));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await send({ id: 'ORD123', status: 'charged_back' })).status).toBe(500);
    expect(log).toHaveBeenCalledWith('MP webhook processing failed');
    log.mockRestore();
  });
});
