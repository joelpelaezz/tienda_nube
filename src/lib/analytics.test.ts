import { describe, expect, it } from 'vitest';
import { getItemsValue, isPrivatePath, normalizeAnalyticsId, normalizeSiteVerification, toAnalyticsItem } from './analytics';

describe('normalizeAnalyticsId', () => {
  it('accepts the ID, or the whole code that Google gives to paste', () => {
    expect(normalizeAnalyticsId(' g-abc123def4 ')).toEqual({ value: 'G-ABC123DEF4' });
    expect(normalizeAnalyticsId(`<script async src="https://www.googletagmanager.com/gtag/js?id=G-ABC123DEF4"></script>`)).toEqual({ value: 'G-ABC123DEF4' });
  });
  it('can be left empty to turn the measurement off', () => {
    expect(normalizeAnalyticsId('  ')).toEqual({ value: '' });
  });
  it.each(['UA-12345-1', 'GTM-ABC1234', 'AW-123456789', 'hola', 'G-'])('rejects %s', (text) => {
    expect(normalizeAnalyticsId(text).error).toBeTruthy();
  });
});

describe('normalizeSiteVerification', () => {
  const code = 'abcDEF123_-xyz789abcDEF123_-xyz789abcDEF123';
  it.each([code, `<meta name="google-site-verification" content="${code}" />`, `google-site-verification=${code}`])('takes the code out of %s', (text) => {
    expect(normalizeSiteVerification(text)).toEqual({ value: code });
  });
  it('can be empty, and rejects anything else', () => {
    expect(normalizeSiteVerification('')).toEqual({ value: '' });
    expect(normalizeSiteVerification('google1234.html').error).toBeTruthy();
    expect(normalizeSiteVerification('"><script>alert(1)</script>').error).toBeTruthy();
  });
});

describe('items', () => {
  it('sends pesos, not cents', () => {
    const item = toAnalyticsItem({ id: 7, name: 'Mochila', price: 3500050, variant: 'Gris', quantity: 2 });
    expect(item).toEqual({ item_id: '7', item_name: 'Mochila', item_variant: 'Gris', price: 35000.5, quantity: 2 });
    expect(getItemsValue([item])).toBe(70001);
  });
  it('leaves out what it does not know', () => {
    expect(toAnalyticsItem({ id: 7, name: 'Mochila', price: 0 })).toEqual({ item_id: '7', item_name: 'Mochila', quantity: 1 });
  });
});

it('never measures the back office or the pages with a password link', () => {
  for (const path of ['/admin', '/admin/ventas/3', '/recuperar', '/restablecer']) expect(isPrivatePath(path)).toBe(true);
  for (const path of ['/', '/productos', '/administracion']) expect(isPrivatePath(path)).toBe(false);
});
