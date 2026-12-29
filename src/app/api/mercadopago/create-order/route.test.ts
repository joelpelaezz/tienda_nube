import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({ session: vi.fn(), limit: vi.fn(), settings: vi.fn() }));
vi.mock('@/lib/auth', () => ({ getCurrentSession: mocks.session }));
vi.mock('@/app/admin/configuracion/actions', () => ({ getSettings: mocks.settings }));
vi.mock('@/lib/db', () => {
  const chain = { from: () => chain, innerJoin: () => chain, leftJoin: () => chain, where: () => chain, limit: mocks.limit };
  return { db: { select: () => chain } };
});
import { POST } from './route';

const send = (body: unknown = { orderId: 42 }) =>
  POST(new NextRequest('http://localhost/api/mercadopago/create-order', { method: 'POST', body: JSON.stringify(body) }));
const answer = (data: unknown, ok = true, status = 201) => vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok, status, json: async () => data }));
const order = { orderNumber: 'TS-42', total: 1000, createdAt: new Date(), email: 'ana@prueba.test', userEmail: 'cuenta@prueba.test' };

describe('create Mercado Pago order', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('MERCADOPAGO_ACCESS_TOKEN', 'token');
    vi.stubEnv('MERCADOPAGO_WEBHOOK_SECRET', 'secret');
    vi.stubEnv('NODE_ENV', 'production');
    mocks.session.mockResolvedValue({ userId: '7' });
    mocks.settings.mockResolvedValue({ orderExpiryDays: 3, publicSiteUrl: 'https://tienda.test', storeName: 'Tienda' });
    mocks.limit.mockResolvedValue([order]);
    answer({ id: 'ORD123', checkout_url: 'https://www.mercadopago.com.ar/checkout/v1/redirect?order_id=ORD123' });
  });

  it('returns only the address to pay, using the saved total', async () => {
    const response = await send({ orderId: 42, total: 1 });
    expect(await response.json()).toEqual({ checkoutUrl: 'https://www.mercadopago.com.ar/checkout/v1/redirect?order_id=ORD123' });
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe('https://api.mercadopago.com/v1/orders');
    expect((init!.headers as Record<string, string>)['X-Idempotency-Key']).toMatch(/^[\w-]{36}$/);
    const body = JSON.parse(String(init!.body));
    expect(body).toMatchObject({ total_amount: '10.00', payer: { email: 'ana@prueba.test' } });
    expect(body.expiration_time).toMatch(/^P2DT23H/);
    expect(body.config.online.failure_url).toBe('https://tienda.test/mis-pedidos/42');
  });

  it('asks for a session before anything else', async () => {
    mocks.session.mockResolvedValue(null);
    expect((await send()).status).toBe(401);
    expect(mocks.limit).not.toHaveBeenCalled();
  });

  it('does not charge an order that is missing, free or overdue', async () => {
    for (const rows of [[], [{ ...order, total: 0 }], [{ ...order, createdAt: new Date(Date.now() - 3 * 86_400_000) }]]) {
      mocks.limit.mockResolvedValue(rows);
      expect((await send()).status).toBe(404);
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('does not charge when the store could not find out about the payment', async () => {
    vi.stubEnv('MERCADOPAGO_WEBHOOK_SECRET', '');
    expect((await send()).status).toBe(503);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('reports a refusal or an unexpected answer without logging the details', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    answer({ errors: [{ code: 'property_value', message: 'ana@prueba.test' }] }, false, 400);
    expect((await send()).status).toBe(502);
    expect(log.mock.calls.flat().join()).toContain('property_value');
    expect(log.mock.calls.flat().join()).not.toContain('ana@');
    answer({ id: 'ORD123', checkout_url: 'javascript:alert(1)' });
    expect((await send()).status).toBe(502);
    log.mockRestore();
  });
});
