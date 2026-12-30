import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

// C4-TRACE: invoke handlers and server actions directly, bypassing middleware.
vi.mock('server-only', () => ({}));
vi.mock('@/auth', () => ({ auth: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/db', () => {
  const query: Record<string, unknown> = {};
  for (const method of ['from', 'where', 'orderBy', 'innerJoin', 'leftJoin', 'groupBy', 'for', 'returning', 'limit', 'offset', 'values', 'set', 'onConflictDoNothing', 'onConflictDoUpdate']) {
    query[method] = vi.fn(() => query);
  }
  query.then = (resolve: (rows: unknown[]) => unknown) => Promise.resolve([]).then(resolve);
  return { db: { transaction: vi.fn(), select: vi.fn(() => query), selectDistinct: vi.fn(() => query), insert: vi.fn(() => query), update: vi.fn(() => query) } };
});

import { auth } from '@/auth';
import { db } from '@/lib/db';
import { GET as inventory } from '@/app/api/inventory/route';
import { POST as stock } from '@/app/api/inventory/stock/route';
import { GET as productHistory } from '@/app/api/inventory/product-history/route';
import { GET as variantHistory } from '@/app/api/inventory/[variantId]/history/route';
import { POST as availability } from '@/app/api/inventory/availability/route';
import { GET as navigation } from '@/app/api/admin/navigation-stats/route';
import { getInventoryProducts } from '@/app/admin/inventario/actions';
import { deleteShippingMethod, getShippingConfiguration, moveShippingMethod, saveShippingMethod, setShippingMethodActive } from '@/app/admin/envios/actions';
import { getMessage, getMessages, markMessageRead, updateMessageStatus } from '@/app/admin/clientes/mensajes/actions';
import { saveCustomer } from '@/app/admin/clientes/actions';
import { getNewsletterSubscribers, updateNewsletterSubscriberStatus } from '@/app/admin/suscripciones/actions';
import { bulkUpdateProducts, saveProduct } from '@/app/admin/productos/actions';
import { createFormState, toProductInput } from '@/lib/products/product-form';
import { getMercadoPagoReady, saveSettings } from '@/app/admin/configuracion/actions';
import { middleware } from '@/middleware';
import { POST as upload } from '@/app/api/upload/route';
import { updateOrderStatus } from '@/app/admin/ventas/actions';
import { deleteCategory } from '@/app/admin/categorias/actions';
import { changeMemberRole, inviteMember, removeMember, resendInvitation } from '@/app/admin/usuarios/actions';
import { createShippingForm } from '@/lib/shipping-rules';
import { can, STAFF_ROLES, type Permission, type Role } from '@/lib/permissions';

const request = (path: string, body?: unknown) => new NextRequest(`http://localhost${path}`, body === undefined ? undefined : {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});
const routes = [
  ['inventory', 'stock', () => inventory(request('/api/inventory'))],
  ['product history', 'stock', () => productHistory(request('/api/inventory/product-history?productId=1'))],
  ['variant history', 'stock', () => variantHistory(request('/api/inventory/1/history'), { params: Promise.resolve({ variantId: '1' }) })],
  ['navigation stats', null, () => navigation()],
  ['stock mutation', 'stock', () => stock(request('/api/inventory/stock', { variantId: 0, newStock: 1 }))],
  ['image upload', 'catalog', () => upload(request('/api/upload', {}))],
] as const;

const form = () => {
  const data = new FormData();
  data.set('id', '1');
  return data;
};
const actions = [
  ['settings save', 'settings', () => saveSettings({ instagramUrl: '@mitienda' })],
  ['inventory read', 'stock', () => getInventoryProducts()],
  ['shipping read', 'settings', () => getShippingConfiguration()],
  ['shipping switch', 'settings', () => setShippingMethodActive(1, true)],
  ['messages read', 'customers', () => getMessages({ filter: 'todos', search: '', page: 1 })],
  ['message detail', 'customers', () => getMessage(1)],
  ['message opened', 'customers', () => markMessageRead(1)],
  ['message update', 'customers', () => updateMessageStatus(1, 'replied')],
  ['customer update', 'customers', () => saveCustomer(1, { firstName: 'Ana', lastName: 'Paz', email: 'ana@mail.com', phone: '', dni: '' })],
  ['subscriptions read', 'marketing', () => getNewsletterSubscribers()],
  ['subscription update', 'marketing', () => updateNewsletterSubscriberStatus(form())],
] as const;

function session(role: 'anonymous' | Role) {
  vi.mocked(auth).mockResolvedValue((role === 'anonymous' ? null : { user: { id: '1', role } }) as never);
}

const admitted = (permission: Permission | null) => STAFF_ROLES.filter((role) => permission === null || can(role, permission));
const refused = (permission: Permission | null) => [
  ['anonymous', 401] as const,
  ...(['customer', ...STAFF_ROLES] as const).filter((role) => role === 'customer' || !(admitted(permission) as string[]).includes(role)).map((role) => [role, 403] as const),
];

describe('privileged request and action boundaries', () => {
  beforeEach(() => vi.clearAllMocks());
  for (const [name, permission, invoke] of routes) {
    it(`${name} only admits the roles with its permission, before database access`, async () => {
      for (const [role, status] of refused(permission)) {
        session(role);
        expect((await invoke()).status).toBe(status);
        expect(db.select).not.toHaveBeenCalled();
        expect(db.update).not.toHaveBeenCalled();
      }
      for (const role of admitted(permission)) {
        session(role);
        expect([200, 400], role).toContain((await invoke()).status);
      }
    });
  }
  for (const [name, permission, invoke] of actions) {
    it(`${name} only admits the roles with its permission, before database access`, async () => {
      for (const [role, status] of refused(permission)) {
        session(role);
        await expect(invoke()).rejects.toMatchObject({ status });
        expect(db.select).not.toHaveBeenCalled();
        expect(db.insert).not.toHaveBeenCalled();
        expect(db.update).not.toHaveBeenCalled();
      }
      for (const role of admitted(permission)) {
        session(role);
        await invoke();
      }
      expect(vi.mocked(db.select).mock.calls.length + vi.mocked(db.insert).mock.calls.length + vi.mocked(db.update).mock.calls.length).toBeGreaterThan(0);
    });
  }
  it('payment keys status is only for admins', async () => {
    for (const [role, status] of [['anonymous', 401], ['customer', 403]] as const) {
      session(role);
      await expect(getMercadoPagoReady()).rejects.toMatchObject({ status });
    }
    session('admin');
    expect(typeof await getMercadoPagoReady()).toBe('boolean');
  });
  it('product save and delete reject anonymous and customer actions before database access', async () => {
    const input = { ...toProductInput(createFormState(null, []), []), name: 'Taza', price: 100 };
    for (const [role, status] of [['anonymous', 401], ['customer', 403]] as const) {
      session(role);
      await expect(saveProduct(1, input)).rejects.toMatchObject({ status });
      await expect(bulkUpdateProducts([1], { type: 'delete' })).rejects.toMatchObject({ status });
      expect(db.transaction).not.toHaveBeenCalled();
      expect(db.select).not.toHaveBeenCalled();
    }
  });
  it('product save validates on the server even for admins', async () => {
    session('admin');
    const input = { ...toProductInput(createFormState(null, []), []), name: '', price: -1 };
    expect(await saveProduct(null, input)).toMatchObject({ ok: false, errors: { name: expect.any(String), price: expect.any(String) } });
    expect(db.transaction).not.toHaveBeenCalled();
  });
  it('allows anonymous availability through middleware and the handler', async () => {
    session('anonymous');
    const req = request('/api/inventory/availability', { items: [{ productId: 123 }] });
    expect((await middleware(req)).headers.get('x-middleware-next')).toBe('1');
    const response = await availability(req);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ availability: { '123:base': 0 } });
    expect(auth).not.toHaveBeenCalled();
  });
  it('only admins manage the team and shipping, delete from the catalog or see the payment keys', async () => {
    const onlyAdmin = [
      () => inviteMember({ name: 'Ana', email: 'ana@mail.com', role: 'admin' }), () => changeMemberRole(1, 'admin'), () => removeMember(1), () => resendInvitation(1),
      () => deleteCategory(1), () => bulkUpdateProducts([1], { type: 'delete' }), () => getMercadoPagoReady(),
      () => saveShippingMethod({ ...createShippingForm('pickup') }), () => moveShippingMethod(1, 'up'), () => deleteShippingMethod(1),
    ];
    for (const role of ['anonymous', 'customer', 'moderator', 'seller', 'warehouse'] as const) {
      session(role);
      for (const invoke of onlyAdmin) await expect(invoke()).rejects.toMatchObject({ name: 'AdminAuthError' });
    }
    expect(db.transaction).not.toHaveBeenCalled();
    expect(db.select).not.toHaveBeenCalled();
  });
  it('the warehouse cannot approve a payment or cancel, and the moderator cannot touch orders', async () => {
    const change = async (role: Role, from: string, to: string) => {
      session(role);
      const rows = [{ id: 1, status: from }];
      const tx: Record<string, unknown> = {};
      for (const method of ['select', 'from', 'innerJoin', 'where', 'for', 'limit', 'update', 'set']) tx[method] = vi.fn(() => tx);
      tx.then = (resolve: (value: unknown[]) => unknown) => Promise.resolve(rows).then(resolve);
      vi.mocked(db.transaction).mockImplementationOnce(((run: (value: unknown) => unknown) => run(tx)) as never);
      await updateOrderStatus(1, to);
    };
    await expect(change('warehouse', 'confirmed', 'shipped')).resolves.toBeUndefined();
    for (const [from, to] of [['pending', 'confirmed'], ['pending', 'shipped'], ['pending', 'cancelled'], ['confirmed', 'cancelled'], ['cancelled', 'confirmed']]) {
      await expect(change('warehouse', from, to), `${from} → ${to}`).rejects.toMatchObject({ status: 403 });
    }
    await expect(change('seller', 'confirmed', 'cancelled')).resolves.toBeUndefined();
    vi.mocked(db.transaction).mockReset();
    session('moderator');
    await expect(updateOrderStatus(1, 'shipped')).rejects.toMatchObject({ status: 403 });
    expect(db.transaction).not.toHaveBeenCalled();
  });
});

// The layout is not rendered again between sections, so a page without its own guard would show its data to any role.
describe('every admin page and action declares its permission', () => {
  const root = path.resolve(import.meta.dirname, 'app/admin');
  const files = readdirSync(root, { recursive: true, encoding: 'utf8' });
  const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

  it.each(files.filter((file) => path.basename(file) === 'page.tsx'))('%s', (file) => {
    const source = read(file);
    if (source.includes('ComingSoon')) return;
    // Client pages read their data through guarded actions, and their section has a guarded layout.
    if (/^'use client'/.test(source)) return expect(file).toMatch(/^configuracion/);
    expect(source).toMatch(/await requirePagePermission\('|await requireStaffPage\(\)/);
  });

  it('the settings layout is guarded', () => expect(read('configuracion/layout.tsx')).toContain("await requirePagePermission('settings')"));

  // The store reads these without a session.
  const PUBLIC = ['getSettings', 'getHomeBanner', 'getHomeCarouselSlides', 'getPaymentMethods'];
  it.each(files.filter((file) => file.endsWith('actions.ts')))('%s', (file) => {
    for (const body of read(file).split(/^export async function /m).slice(1)) {
      const name = body.match(/^\w+/)![0];
      if (!PUBLIC.includes(name)) expect(body, name).toMatch(/await requirePermission\(|await changeTeam\(/);
    }
  });
});
