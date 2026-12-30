import { describe, expect, it } from 'vitest';
import { getCatalogSeo } from './catalog-seo';

const store = { storeName: 'Mi Tienda', category: null, hasProducts: true };
const category = { name: 'Peluches', slug: 'peluches' };

describe('getCatalogSeo', () => {
  it('gives each category its own page', () => {
    expect(getCatalogSeo({ categoria: 'peluches' }, { ...store, category })).toMatchObject({
      title: 'Peluches - Mi Tienda', heading: 'Peluches', path: '/productos?categoria=peluches', index: true,
    });
    expect(getCatalogSeo({}, store)).toMatchObject({ title: 'Productos - Mi Tienda', heading: 'Productos', path: '/productos', index: true });
  });
  it('sends filters and sorting to the page they come from', () => {
    expect(getCatalogSeo({ categoria: 'peluches', color: 'rojo', orden: 'nombre-az', page: '2' }, { ...store, category }).path).toBe('/productos?categoria=peluches');
    expect(getCatalogSeo({ precio_desde: '100' }, store).path).toBe('/productos');
  });
  it('keeps the next pages apart, so their products are found', () => {
    expect(getCatalogSeo({ page: '2' }, store)).toMatchObject({ path: '/productos?page=2', title: 'Productos (página 2) - Mi Tienda', index: true });
    expect(getCatalogSeo({ page: 'x' }, store).path).toBe('/productos');
  });
  it('hides searches, empty lists and unknown categories', () => {
    expect(getCatalogSeo({ q: 'taza' }, store).index).toBe(false);
    expect(getCatalogSeo({ categoria: 'peluches' }, { ...store, category, hasProducts: false }).index).toBe(false);
    expect(getCatalogSeo({ categoria: 'nada' }, store).index).toBe(false);
    expect(getCatalogSeo({}, { ...store, hasProducts: false }).index).toBe(true);
  });
});
