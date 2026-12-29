import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ADMIN_NAV_ITEMS, findActiveNavItem, getAdminHome, getNavGroups, searchNavigation } from './navigation';

describe('admin navigation', () => {
  it('only links to sections that exist and are finished', () => {
    for (const item of ADMIN_NAV_ITEMS) {
      const page = path.resolve(import.meta.dirname, '../../app', `.${item.href}`, 'page.tsx');
      expect(existsSync(page), item.href).toBe(true);
      expect(readFileSync(page, 'utf8'), item.href).not.toContain('ComingSoon');
    }
  });

  it('activates only the most specific section', () => {
    expect(findActiveNavItem('/admin/clientes/mensajes')?.href).toBe('/admin/clientes/mensajes');
    expect(findActiveNavItem('/admin/clientes/7')?.href).toBe('/admin/clientes');
    expect(findActiveNavItem('/admin/ventasX')).toBeUndefined();
  });

  it('finds sections by name or related words, ignoring accents', () => {
    expect(searchNavigation('categorias', 'admin').map((item) => item.href)).toEqual(['/admin/categorias']);
    expect(searchNavigation('stock', 'admin').map((item) => item.href)).toContain('/admin/inventario');
    expect(searchNavigation('banner', 'admin').map((item) => item.href)).toContain('/admin/configuracion/banner-carrusel');
    expect(searchNavigation('  ', 'admin')).toEqual([]);
  });

  it('shows each role only its own sections', () => {
    const hrefs = (role: Parameters<typeof getNavGroups>[0]) => getNavGroups(role).flatMap((group) => group.items.map((item) => item.href));
    expect(hrefs('admin')).toEqual(ADMIN_NAV_ITEMS.map((item) => item.href));
    expect(hrefs('moderator')).toEqual(['/admin/notificaciones', '/admin/productos', '/admin/inventario', '/admin/categorias', '/admin/variaciones']);
    expect(hrefs('seller')).toEqual(['/admin/notificaciones', '/admin/ventas', '/admin/clientes', '/admin/clientes/mensajes']);
    expect(hrefs('warehouse')).toEqual(['/admin/notificaciones', '/admin/ventas', '/admin/inventario']);
    expect(searchNavigation('banner', 'moderator')).toEqual([]);
    expect(searchNavigation('usuarios', 'seller')).toEqual([]);
  });

  it('opens on a section the role can use', () => {
    expect([getAdminHome('admin'), getAdminHome('moderator'), getAdminHome('seller'), getAdminHome('warehouse')])
      .toEqual(['/admin/dashboard', '/admin/productos', '/admin/ventas', '/admin/ventas']);
  });
});
