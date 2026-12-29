'use server';

import { revalidatePath } from 'next/cache';
import { desc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { newsletterSubscribers } from '@/drizzle/schema';
import { requirePermission } from '@/lib/auth';

export async function getNewsletterSubscribers() {
  await requirePermission('marketing');
  return db.select().from(newsletterSubscribers).orderBy(desc(newsletterSubscribers.createdAt));
}

export async function updateNewsletterSubscriberStatus(formData: FormData) {
  await requirePermission('marketing');
  const id = Number(formData.get('id'));
  const status = String(formData.get('status') || 'subscribed');
  if (!Number.isInteger(id) || !['subscribed', 'unsubscribed'].includes(status)) return;

  const now = new Date();
  await db.update(newsletterSubscribers).set({
    status,
    unsubscribedAt: status === 'unsubscribed' ? now : null,
    subscribedAt: status === 'subscribed' ? now : undefined,
    updatedAt: now,
  }).where(eq(newsletterSubscribers.id, id));

  revalidatePath('/admin/suscripciones');
}
