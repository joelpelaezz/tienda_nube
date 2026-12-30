'use server';

import { revalidatePath } from 'next/cache';
import { asc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { orders, shippingMethods, shippingRules } from '@/drizzle/schema';
import { requirePermission } from '@/lib/auth';
import { describeShipping, validateShippingForm, type ShippingErrors, type ShippingForm } from '@/lib/shipping-rules';

/** Next.js hides thrown messages in production, so what the merchant can fix is returned. */
export type ShippingResult = { ok: true; message: string } | { ok: false; error: string; errors?: ShippingErrors };

const NOT_FOUND: ShippingResult = { ok: false, error: 'Ese medio de envío ya no existe. Recargá la página.' };

export async function getShippingConfiguration() {
  await requirePermission('settings');
  const methods = await db.select().from(shippingMethods).orderBy(asc(shippingMethods.position), asc(shippingMethods.id));
  const rules = await db.select().from(shippingRules).orderBy(asc(shippingRules.position), asc(shippingRules.id));
  return { methods, rules };
}

/** Internal code saved in each order. It never changes, even if the method is renamed. */
function createCode(name: string, used: string[]) {
  const base = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'envio';
  let code = base;
  for (let suffix = 2; used.includes(code); suffix++) code = `${base}-${suffix}`;
  return code;
}

/** Saves the method and all its zones together, so no old zone can change the price without being seen. */
export async function saveShippingMethod(form: ShippingForm): Promise<ShippingResult> {
  await requirePermission('settings');
  const result = validateShippingForm(form);
  if (!result.ok) return { ok: false, error: 'Revisá los datos marcados.', errors: result.errors };
  const { method, rules } = result.values;
  const id = form.id;
  if (id !== null && !Number.isSafeInteger(id)) return NOT_FOUND;

  const saved = await db.transaction(async (tx): Promise<ShippingResult> => {
    // Locks every method: the name, the code and the position are compared with the others.
    const existing = await tx.select().from(shippingMethods).orderBy(asc(shippingMethods.position), asc(shippingMethods.id)).for('update');
    if (id !== null && !existing.some((item) => item.id === id)) return NOT_FOUND;
    if (existing.some((item) => item.id !== id && item.name.toLowerCase() === method.name.toLowerCase())) {
      return { ok: false, error: 'Revisá los datos marcados.', errors: { name: 'Ya tenés un medio de envío con ese nombre.' } };
    }

    let methodId = id;
    if (methodId === null) {
      const [created] = await tx.insert(shippingMethods).values({
        ...method,
        code: createCode(method.name, existing.map((item) => item.code)),
        position: Math.max(-1, ...existing.map((item) => item.position)) + 1,
      }).returning({ id: shippingMethods.id });
      methodId = created.id;
    } else {
      await tx.update(shippingMethods).set({ ...method, updatedAt: new Date() }).where(eq(shippingMethods.id, methodId));
      await tx.delete(shippingRules).where(eq(shippingRules.shippingMethodId, methodId));
    }
    if (rules.length > 0) await tx.insert(shippingRules).values(rules.map((rule) => ({ ...rule, shippingMethodId: methodId })));
    return { ok: true, message: `Guardamos "${method.name}". ${method.isActive ? 'Ya se ofrece en la tienda.' : 'Está pausado: todavía no se ofrece en la tienda.'}` };
  });
  if (saved.ok) revalidatePath('/admin/envios');
  return saved;
}

export async function setShippingMethodActive(id: number, isActive: boolean): Promise<ShippingResult> {
  await requirePermission('settings');
  const [method] = await db.select().from(shippingMethods).where(eq(shippingMethods.id, Number(id)));
  if (!method) return NOT_FOUND;
  if (isActive) {
    const rules = await db.select().from(shippingRules).where(eq(shippingRules.shippingMethodId, method.id));
    if (describeShipping(method, rules).length === 0) return { ok: false, error: `"${method.name}" no llega a ningún lugar. Editalo e indicá a dónde enviás.` };
  }
  await db.update(shippingMethods).set({ isActive: isActive === true, updatedAt: new Date() }).where(eq(shippingMethods.id, method.id));
  revalidatePath('/admin/envios');
  return { ok: true, message: isActive ? `"${method.name}" ya se ofrece en la tienda.` : `Pausamos "${method.name}": ya no se ofrece en la tienda.` };
}

export async function moveShippingMethod(id: number, direction: 'up' | 'down'): Promise<ShippingResult> {
  await requirePermission('settings');
  const moved = await db.transaction(async (tx): Promise<ShippingResult> => {
    const methods = await tx.select({ id: shippingMethods.id, name: shippingMethods.name }).from(shippingMethods)
      .orderBy(asc(shippingMethods.position), asc(shippingMethods.id)).for('update');
    const index = methods.findIndex((method) => method.id === id);
    if (index < 0) return NOT_FOUND;
    const target = direction === 'up' ? index - 1 : index + 1;
    if (methods[target]) {
      [methods[index], methods[target]] = [methods[target], methods[index]];
      // Older methods share the same position, so all of them are numbered again.
      for (const [position, method] of methods.entries()) await tx.update(shippingMethods).set({ position }).where(eq(shippingMethods.id, method.id));
    }
    return { ok: true, message: 'Cambiamos el orden.' };
  });
  if (moved.ok) revalidatePath('/admin/envios');
  return moved;
}

export async function deleteShippingMethod(id: number): Promise<ShippingResult> {
  await requirePermission('settings');
  const deleted = await db.transaction(async (tx): Promise<ShippingResult> => {
    const [method] = await tx.select().from(shippingMethods).where(eq(shippingMethods.id, Number(id))).for('update');
    if (!method) return NOT_FOUND;
    // C4-TRACE: orders only keep the code, so deleting a used method would leave them without the name of their shipping.
    const [order] = await tx.select({ id: orders.id }).from(orders).where(eq(orders.shippingMethod, method.code)).limit(1);
    if (order) return { ok: false, error: `"${method.name}" tiene ventas y no se puede borrar, para que no pierdan ese dato. Pausalo y deja de ofrecerse.` };
    await tx.delete(shippingMethods).where(eq(shippingMethods.id, method.id));
    return { ok: true, message: `Borramos "${method.name}".` };
  });
  if (deleted.ok) revalidatePath('/admin/envios');
  return deleted;
}
