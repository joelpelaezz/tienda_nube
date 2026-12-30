import { describe, expect, it } from 'vitest';
import { getBreadcrumbJsonLd, getMetaDescription, getProductJsonLd, getStoreJsonLd, serializeJsonLd } from './seo';

const base = { name: 'Taza', description: null, images: ['/a.webp', 'https://cdn.com/b.webp'], url: 'https://t.com/productos/taza', siteUrl: 'https://t.com', brand: 'T' };

describe('getProductJsonLd', () => {
  it('describes one price and absolute images', () => {
    const data = getProductJsonLd({ ...base, offers: [{ priceCents: 1500050, available: true }] });
    expect(data.image).toEqual(['https://t.com/a.webp', 'https://cdn.com/b.webp']);
    expect(data.offers).toMatchObject({ '@type': 'Offer', price: '15000.50', priceCurrency: 'ARS', availability: 'https://schema.org/InStock' });
  });
  it('gives a range when the variants have different prices', () => {
    const data = getProductJsonLd({ ...base, offers: [{ priceCents: 20000, available: false }, { priceCents: 10000, available: true }] });
    expect(data.offers).toMatchObject({ '@type': 'AggregateOffer', lowPrice: '100.00', highPrice: '200.00', offerCount: 2, availability: 'https://schema.org/InStock' });
  });
  it('never publishes a product without a price as free', () => {
    const data = getProductJsonLd({ ...base, offers: [{ priceCents: null, available: true }, { priceCents: 0, available: true }] });
    expect(data).not.toHaveProperty('offers');
  });
});

it('serializeJsonLd cannot close the script tag', () => {
  expect(serializeJsonLd({ name: '</script><b>' })).not.toContain('<');
});

describe('getMetaDescription', () => {
  it('joins the lines and cuts at a word', () => {
    expect(getMetaDescription('La mochila\n\nLo esencial:\n 3 bolsillos')).toBe('La mochila Lo esencial: 3 bolsillos');
    const long = getMetaDescription('palabra '.repeat(60));
    expect(long.length).toBeLessThanOrEqual(160);
    expect(long).toMatch(/palabra…$/);
  });
});

it('getBreadcrumbJsonLd numbers the steps with full addresses', () => {
  const data = getBreadcrumbJsonLd([{ name: 'Inicio', path: '/' }, { name: 'Taza', path: '/productos/taza' }], 'https://t.com');
  expect(data.itemListElement).toEqual([
    { '@type': 'ListItem', position: 1, name: 'Inicio', item: 'https://t.com/' },
    { '@type': 'ListItem', position: 2, name: 'Taza', item: 'https://t.com/productos/taza' },
  ]);
});

it('getStoreJsonLd only tells what the store has configured', () => {
  const store = { name: 'T', siteUrl: 'https://t.com', logo: '/logo.webp', email: '', phone: '', address: '', profiles: [] };
  expect(getStoreJsonLd(store)).toEqual({ '@context': 'https://schema.org', '@type': 'OnlineStore', name: 'T', url: 'https://t.com', logo: 'https://t.com/logo.webp' });
  expect(getStoreJsonLd({ ...store, email: 'a@t.com', phone: '388', address: 'Calle 1', profiles: ['https://facebook.com/t'] }))
    .toMatchObject({ email: 'a@t.com', telephone: '388', address: 'Calle 1', sameAs: ['https://facebook.com/t'] });
});
