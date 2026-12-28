import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ADMIN_NAV_ITEMS, findActiveNavItem, searchNavigation } from './navigation';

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
    expect(searchNavigation('categorias').map((item) => item.href)).toEqual(['/admin/categorias']);
    expect(searchNavigation('stock').map((item) => item.href)).toContain('/admin/inventario');
    expect(searchNavigation('banner').map((item) => item.href)).toContain('/admin/configuracion/banner-carrusel');
    expect(searchNavigation('  ')).toEqual([]);
  });
});
