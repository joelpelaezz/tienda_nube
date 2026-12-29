import { getSettings } from '@/app/admin/configuracion/actions';
import { PAYMENT_CONFIRMATION_GRACE_MINUTES } from '@/lib/orders/expiry';
import { parseExpiryAge } from '@/lib/payment-security';
import { expirePendingOrders } from './actions';

export const dynamic = 'force-dynamic';

/**
 * Vercel Cron calls it once a day with GET (vercel.json) and the merchant's own waiting time.
 * `maxAgeMinutes` replaces that time for a manual run.
 */
async function handle(request: Request) {
  const cronSecret = process.env.CRON_SECRET;

  // C4-TRACE: no configured secret means no cron access.
  if (!cronSecret?.trim() || request.headers.get('authorization') !== `Bearer ${cronSecret}`) {
    return new Response('Unauthorized', { status: 401 });
  }

  try {
    const ages = new URL(request.url).searchParams.getAll('maxAgeMinutes');
    let maxAge: number | null;
    if (ages.length === 0) {
      const { orderExpiryDays } = await getSettings();
      if (orderExpiryDays === 0) return Response.json({ ok: true, expired: 0, releasedItems: 0, failed: 0, disabled: true });
      maxAge = orderExpiryDays * 1440 + PAYMENT_CONFIRMATION_GRACE_MINUTES;
    } else {
      maxAge = ages.length > 1 ? null : parseExpiryAge(ages[0]);
    }
    if (maxAge === null) return Response.json({ ok: false, error: 'Invalid age' }, { status: 400 });

    const result = await expirePendingOrders(maxAge);
    // A failed order needs attention, so the run is shown as failed.
    return Response.json({ ok: result.failed === 0, ...result, timestamp: new Date().toISOString() }, { status: result.failed ? 500 : 200 });
  } catch (error) {
    console.error('[expirePendingOrders] error:', error);
    return Response.json({ ok: false, error: 'Internal error' }, { status: 500 });
  }
}

export { handle as GET, handle as POST };
