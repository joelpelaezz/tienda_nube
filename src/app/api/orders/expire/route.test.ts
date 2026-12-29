import { beforeEach, describe, expect, it, vi } from 'vitest';

// C4-TRACE: the externally reachable cron endpoint never runs without authorization and bounded age.
vi.mock('./actions', () => ({ expirePendingOrders: vi.fn().mockResolvedValue({ expired: 0, releasedItems: 0, failed: 0 }) }));
vi.mock('@/app/admin/configuracion/actions', () => ({ getSettings: vi.fn().mockResolvedValue({ orderExpiryDays: 3 }) }));
import { getSettings } from '@/app/admin/configuracion/actions';
import { expirePendingOrders } from './actions';
import { parseExpiryAge } from '@/lib/payment-security';
import { GET, POST } from './route';

describe('order expiry endpoint', () => {
  beforeEach(() => { vi.clearAllMocks(); delete process.env.CRON_SECRET; });

  it('fails closed when the secret is absent or incorrect', async () => {
    expect((await POST(new Request('http://localhost/api/orders/expire'))).status).toBe(401);
    process.env.CRON_SECRET = 'secret';
    expect((await POST(new Request('http://localhost/api/orders/expire', { headers: { authorization: 'Bearer wrong' } }))).status).toBe(401);
    expect(expirePendingOrders).not.toHaveBeenCalled();
  });

  it('rejects unsafe ages before invoking expiry', async () => {
    process.env.CRON_SECRET = 'secret';
    const request = new Request('http://localhost/api/orders/expire?maxAgeMinutes=0', { headers: { authorization: 'Bearer secret' } });
    expect((await POST(request)).status).toBe(400);
    expect(expirePendingOrders).not.toHaveBeenCalled();
  });

  const cron = () => {
    process.env.CRON_SECRET = 'secret';
    return GET(new Request('http://localhost/api/orders/expire', { headers: { authorization: 'Bearer secret' } }));
  };

  it('waits as long as the merchant chose', async () => {
    expect((await cron()).status).toBe(200);
    expect(expirePendingOrders).toHaveBeenCalledWith(3 * 1440 + 180);
  });

  it('accepts the longest wait the merchant can choose', async () => {
    vi.mocked(getSettings).mockResolvedValueOnce({ orderExpiryDays: 7 } as Awaited<ReturnType<typeof getSettings>>);
    await cron();
    expect(parseExpiryAge(String(vi.mocked(expirePendingOrders).mock.calls[0][0]))).toBe(7 * 1440 + 180);
  });

  it('cancels nothing when the merchant turned it off', async () => {
    vi.mocked(getSettings).mockResolvedValueOnce({ orderExpiryDays: 0 } as Awaited<ReturnType<typeof getSettings>>);
    expect((await cron()).status).toBe(200);
    expect(expirePendingOrders).not.toHaveBeenCalled();
  });

  it('reports the run as failed when an order could not be released', async () => {
    vi.mocked(expirePendingOrders).mockResolvedValueOnce({ expired: 1, releasedItems: 1, failed: 1 });
    expect((await cron()).status).toBe(500);
  });
});
