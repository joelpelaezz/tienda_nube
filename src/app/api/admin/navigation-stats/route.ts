import { NextResponse } from 'next/server';
import { count, eq, inArray } from 'drizzle-orm';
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
  const [queues, messages, notifications] = await Promise.all([
    !can(role, 'orders.view') ? [] : db.select({ status: orders.status, value: count() }).from(orders)
      .where(inArray(orders.status, can(role, 'orders.manage') ? ['pending', 'confirmed', 'packed'] : ['confirmed', 'packed'])).groupBy(orders.status),
    !can(role, 'customers') ? [] : db.select({ value: count() }).from(contactMessages).where(eq(contactMessages.status, 'new')),
    getNotifications(role, 20),
  ]);

  const inQueue = (status: string) => Number(queues.find((queue) => queue.status === status)?.value ?? 0);

  return NextResponse.json({
    toCollect: inQueue('pending'),
    toPack: inQueue('confirmed'),
    toShip: inQueue('packed'),
    messages: Number(messages[0]?.value ?? 0),
    notifications: notifications.slice(0, 20),
  });
}
