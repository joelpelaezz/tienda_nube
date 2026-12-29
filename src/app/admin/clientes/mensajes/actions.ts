'use server';

import { revalidatePath } from 'next/cache';
import { and, count, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { contactMessages, customers, orders } from '@/drizzle/schema';
import { requirePermission } from '@/lib/auth';
import { matchesText } from '@/lib/db-search';
import { getMessageStatusChange, getMessageStatusesForFilter, isMessageStatus, type MessageFilter, type MessageStatus } from '@/lib/messages';

const PER_PAGE = 30;

export async function getMessages({ filter, search, page }: { filter: MessageFilter; search: string; page: number }) {
  await requirePermission('customers');
  const statuses = getMessageStatusesForFilter(filter);
  const where = and(
    statuses ? inArray(contactMessages.status, statuses) : undefined,
    search ? or(...[contactMessages.name, contactMessages.email, contactMessages.phone, contactMessages.message].map((column) => matchesText(column, search))) : undefined,
  );
  const [messages, total, byStatus] = await Promise.all([
    db.select({
      id: contactMessages.id, name: contactMessages.name, email: contactMessages.email,
      message: contactMessages.message, status: contactMessages.status, createdAt: contactMessages.createdAt,
    }).from(contactMessages).where(where).orderBy(desc(contactMessages.createdAt)).limit(PER_PAGE).offset((page - 1) * PER_PAGE),
    db.select({ value: count() }).from(contactMessages).where(where),
    db.select({ status: contactMessages.status, value: count() }).from(contactMessages).groupBy(contactMessages.status),
  ]);
  return { messages, pages: Math.max(1, Math.ceil((total[0]?.value ?? 0) / PER_PAGE)), byStatus };
}

export async function getMessage(id: number) {
  await requirePermission('customers');
  const [message] = await db.select().from(contactMessages).where(eq(contactMessages.id, id)).limit(1);
  if (!message) return null;
  const email = message.email.toLowerCase();
  const [[customer], [previous]] = await Promise.all([
    db.select({ id: customers.id, firstName: customers.firstName, lastName: customers.lastName, orders: count(orders.id) })
      .from(customers).leftJoin(orders, eq(orders.customerId, customers.id))
      .where(eq(sql`lower(${customers.email})`, email)).groupBy(customers.id).orderBy(customers.id).limit(1),
    db.select({ value: count() }).from(contactMessages).where(eq(sql`lower(${contactMessages.email})`, email)),
  ]);
  return { ...message, customer: customer ?? null, fromSameSender: previous?.value ?? 1 };
}

export async function updateMessageStatus(id: number, status: MessageStatus): Promise<{ ok: true } | { ok: false; error: string }> {
  await requirePermission('customers');
  if (!Number.isInteger(id) || !isMessageStatus(status)) return { ok: false, error: 'Ese estado no es válido.' };
  const [current] = await db.select({ readAt: contactMessages.readAt, repliedAt: contactMessages.repliedAt })
    .from(contactMessages).where(eq(contactMessages.id, id)).limit(1);
  if (!current) return { ok: false, error: 'Ese mensaje ya no existe.' };
  await db.update(contactMessages).set(getMessageStatusChange(current, status, new Date())).where(eq(contactMessages.id, id));
  revalidatePath('/admin/clientes/mensajes');
  return { ok: true };
}

/** Opening a message must not undo a reply or an archive made meanwhile, so it only changes new ones. */
export async function markMessageRead(id: number) {
  await requirePermission('customers');
  if (!Number.isInteger(id)) return;
  await db.update(contactMessages).set({ status: 'read', readAt: new Date() })
    .where(and(eq(contactMessages.id, id), eq(contactMessages.status, 'new')));
  revalidatePath('/admin/clientes/mensajes');
}
