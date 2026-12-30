import { describe, expect, it } from 'vitest';
import { getDefaultPrivacy, getDefaultTerms, parseLegalText } from './legal';

const store = { storeName: 'Mi Tienda', storeEmail: 'hola@tienda.com', storePhone: '', storeAddress: '', legalName: '', legalTaxId: '', orderExpiryDays: 3 };

describe('parseLegalText', () => {
  it('splits headings, paragraphs and lists', () => {
    expect(parseLegalText('Intro\r\n\r\n## Pagos\nUno\n- a\n- b\n\nFin')).toEqual([
      { type: 'paragraph', text: 'Intro' },
      { type: 'heading', text: 'Pagos' },
      { type: 'paragraph', text: 'Uno' },
      { type: 'list', items: ['a', 'b'] },
      { type: 'paragraph', text: 'Fin' },
    ]);
  });
});

describe('default legal texts', () => {
  it('uses only the store data that exists', () => {
    const terms = getDefaultTerms(store);
    expect(terms).toContain('Mi Tienda');
    expect(terms).not.toContain('CUIT');
    expect(terms).not.toMatch(/undefined|null/);
    expect(getDefaultTerms({ ...store, legalName: 'Ana Pérez', legalTaxId: '20-1-1' })).toContain('Ana Pérez, CUIT 20-1-1');
  });
  it('says how long an unpaid order is kept only when it expires', () => {
    expect(getDefaultTerms(store)).toContain('3 días');
    expect(getDefaultTerms({ ...store, orderExpiryDays: 0 })).not.toContain('se cancela');
  });
  it('tells where to ask about personal data', () => {
    expect(getDefaultPrivacy(store)).toContain('hola@tienda.com');
    expect(getDefaultPrivacy({ ...store, storeEmail: '' })).toContain('página de contacto');
  });
  it('tells about Google Analytics only when the store uses it', () => {
    expect(getDefaultPrivacy(store)).not.toContain('Analytics');
    expect(getDefaultPrivacy({ ...store, googleAnalyticsId: 'G-ABC123' })).toContain('Google Analytics');
  });
});
