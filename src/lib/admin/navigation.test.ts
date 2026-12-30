import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONFIG_SECTIONS } from '@/app/admin/configuracion/sections';
import { ORDER_QUEUES } from '@/lib/orders/status';
import { ADMIN_NAV_ITEMS, ADMIN_NAV_SECTIONS, countPendingWork, findActiveNavItem, getAdminHome, getNavSections, searchNavigation } from './navigation';

type Role = Parameters<typeof getNavSections>[0];
const outline = (role: Role) => Object.fromEntries(getNavSections(role).map((section) => [section.label, section.items.map((item) => item.label)]));

describe('admin navigation', () => {
  it('only links to sections that exist and are finished', () => {
    for (const { href } of ADMIN_NAV_ITEMS) {
      const [pathname, query] = href.split('?');
      const page = path.resolve(import.meta.dirname, '../../app', `.${pathname}`, 'page.tsx');
      expect(existsSync(page), href).toBe(true);
      expect(readFileSync(page, 'utf8'), href).not.toContain('ComingSoon');
      if (query) expect(ORDER_QUEUES.map(({ value }) => `status=${value}`), href).toContain(query);
    }
  });

  it('reaches every settings page, once', () => {
    const hrefs = ADMIN_NAV_ITEMS.map(({ href }) => href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const section of CONFIG_SECTIONS) expect(hrefs).toContain(section.href);
  });

  it('activates only the most specific option', () => {
    expect(findActiveNavItem('/admin/clientes/mensajes')?.href).toBe('/admin/clientes/mensajes');
    expect(findActiveNavItem('/admin/clientes/7')?.href).toBe('/admin/clientes');
    expect(findActiveNavItem('/admin/productos/new')?.href).toBe('/admin/productos/new');
    expect(findActiveNavItem('/admin/configuracion/footer')?.href).toBe('/admin/configuracion/footer');
    expect(findActiveNavItem('/admin/ventasX')).toBeUndefined();
  });

  it('activates an order queue by its filter', () => {
    expect(findActiveNavItem('/admin/ventas', 'por-enviar')?.label).toBe('Por enviar');
    expect(findActiveNavItem('/admin/ventas', 'entregadas')?.href).toBe('/admin/ventas');
    expect(findActiveNavItem('/admin/ventas')?.href).toBe('/admin/ventas');
    expect(findActiveNavItem('/admin/ventas/12', 'por-enviar')?.href).toBe('/admin/ventas');
  });

  it('finds options by name or related words, ignoring accents', () => {
    const search = (query: string, role: Role = 'admin') => searchNavigation(query, role).map((item) => item.href);
    expect(search('categorias')).toEqual(['/admin/categorias']);
    expect(search('stock')).toContain('/admin/inventario');
    expect(search('banner')).toContain('/admin/configuracion/banner-carrusel');
    expect(search('nuevo producto')).toContain('/admin/productos/new');
    expect(search('por enviar')).toContain('/admin/ventas?status=por-enviar');
    expect(search('  ')).toEqual([]);
    expect(search('banner', 'moderator')).toEqual([]);
    expect(search('usuarios', 'seller')).toEqual([]);
  });

  it('shows each role only its own options', () => {
    expect(outline('admin')).toEqual(Object.fromEntries(ADMIN_NAV_SECTIONS.map((section) => [section.label, section.items.map((item) => item.label)])));
    expect(outline('moderator')).toEqual({ Notificaciones: ['Notificaciones'], Productos: ['Todos los productos', 'Agregar producto', 'Inventario', 'Categorías', 'Variaciones'] });
    expect(outline('seller')).toEqual({ Notificaciones: ['Notificaciones'], Ventas: ['Todas las ventas', 'Por cobrar', 'Por empaquetar', 'Por enviar'], Clientes: ['Todos los clientes', 'Mensajes'] });
    expect(outline('warehouse')).toEqual({ Notificaciones: ['Notificaciones'], Ventas: ['Todas las ventas', 'Por empaquetar', 'Por enviar'], Inventario: ['Inventario'] });
  });

  it('opens on a section the role can use', () => {
    expect((['admin', 'moderator', 'seller', 'warehouse'] as const).map(getAdminHome))
      .toEqual(['/admin/dashboard', '/admin/productos', '/admin/ventas', '/admin/ventas']);
  });

  it('counts in a closed section only the work that waits for the store', () => {
    const sales = getNavSections('admin').find(({ label }) => label === 'Ventas')!;
    expect(countPendingWork(sales, { toCollect: 13, toPack: 2, toShip: 1, messages: 4 })).toBe(3);
    expect(countPendingWork(sales, {})).toBe(0);
  });
});
