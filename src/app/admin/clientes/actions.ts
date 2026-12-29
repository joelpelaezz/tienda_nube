'use server';

import { revalidatePath } from 'next/cache';
import { and, eq, ne, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { customers } from '@/drizzle/schema';
import { requirePermission } from '@/lib/auth';
import { validateCustomer, type CustomerErrors, type CustomerInput } from '@/lib/customers';

export async function saveCustomer(id: number, input: CustomerInput): Promise<{ ok: true } | { ok: false; errors: CustomerErrors; error?: string }> {
  await requirePermission('customers');
  const result = validateCustomer(input);
  if (!result.ok) return result;
  const { values } = result;

  if (values.email) {
    // Checkout finds returning customers by email, so two records with the same one would split their orders.
    const [duplicate] = await db.select({ id: customers.id }).from(customers)
      .where(and(eq(sql`lower(${customers.email})`, values.email), ne(customers.id, id))).limit(1);
    if (duplicate) return { ok: false, errors: { email: 'Ya hay otro cliente con ese email.' } };
  }

  const [saved] = await db.update(customers).set(values).where(eq(customers.id, id)).returning({ id: customers.id });
  if (!saved) return { ok: false, errors: {}, error: 'Ese cliente ya no existe.' };
  revalidatePath('/admin/clientes', 'layout');
  return { ok: true };
}
