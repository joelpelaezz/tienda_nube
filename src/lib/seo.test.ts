import { describe, expect, it } from 'vitest';
import { getProductJsonLd, serializeJsonLd } from './seo';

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
