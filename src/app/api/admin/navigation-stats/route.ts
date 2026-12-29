import { NextResponse } from 'next/server';
import { count, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { contactMessages, orders } from '@/drizzle/schema';
import { getNotifications } from '@/lib/admin/notifications-data';
import { assertStaffRequest } from '@/lib/auth';
import { can } from '@/lib/permissions';

export const dynamic = 'force-dynamic';

/** Menu counters and the bell's notifications, in one request. */
export async function GET() {
  const authorization = await assertStaffRequest();
  if (!authorization.ok) return authorization.response;
  const { role } = authorization.session;
  const [toPack, messages, notifications] = await Promise.all([
    !can(role, 'orders.view') ? [] : db.select({ value: count() }).from(orders).where(eq(orders.status, 'confirmed')),
    !can(role, 'customers') ? [] : db.select({ value: count() }).from(contactMessages).where(eq(contactMessages.status, 'new')),
    getNotifications(role, 20),
  ]);

  return NextResponse.json({
    toPack: Number(toPack[0]?.value ?? 0),
    messages: Number(messages[0]?.value ?? 0),
    notifications: notifications.slice(0, 20),
  });
}
