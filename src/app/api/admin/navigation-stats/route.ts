import { NextResponse } from 'next/server';
import { count, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { contactMessages, orders } from '@/drizzle/schema';
import { assertAdminRequest } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const authorization = await assertAdminRequest();
  if (!authorization.ok) return authorization.response;
  const [toPack, messages] = await Promise.all([
    db.select({ value: count() }).from(orders).where(eq(orders.status, 'confirmed')),
    db.select({ value: count() }).from(contactMessages).where(eq(contactMessages.status, 'new')),
  ]);

  return NextResponse.json({
    toPack: Number(toPack[0]?.value ?? 0),
    messages: Number(messages[0]?.value ?? 0),
  });
}
