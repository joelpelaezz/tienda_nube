import { beforeEach, describe, expect, it, vi } from 'vitest';

// C4-TRACE: page authorization uses the same authenticated session as actions/APIs.
vi.mock('server-only', () => ({}));
vi.mock('@/auth', () => ({ auth: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: (url: string) => { throw new Error(`redirect:${url}`); } }));

import { auth } from '@/auth';
import { requirePagePermission, requireStaffPage } from './auth';

const login = (role: string | null) => vi.mocked(auth).mockResolvedValue((role === null ? null : { user: { id: '1', role } }) as never);

describe('admin page session guard', () => {
  beforeEach(() => vi.resetAllMocks());

  it('sends anonymous users to login and customers to the store', async () => {
    login(null);
    await expect(requireStaffPage()).rejects.toThrow('redirect:/ingresar?callbackUrl=/admin');
    for (const role of ['customer', 'root']) {
      login(role);
      await expect(requireStaffPage()).rejects.toThrow(/^redirect:\/$/);
      await expect(requirePagePermission('orders.view')).rejects.toThrow(/^redirect:\/$/);
    }
  });

  it('accepts the role that has the permission and sends the others to their own section', async () => {
    login('admin');
    await expect(requirePagePermission('reports')).resolves.toEqual({ userId: '1', role: 'admin' });
    login('moderator');
    await expect(requirePagePermission('catalog')).resolves.toEqual({ userId: '1', role: 'moderator' });
    await expect(requirePagePermission('orders.view')).rejects.toThrow('redirect:/admin/productos');
    login('seller');
    await expect(requirePagePermission('team')).rejects.toThrow('redirect:/admin/ventas');
  });
});
