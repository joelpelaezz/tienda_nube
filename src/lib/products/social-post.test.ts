import { describe, expect, it } from 'vitest';
import { buildSocialText, containRect, coverRect, getLinkHelp, getShareClipboard, getSocialPrice, shorten, toHashtag, wrapLines, type SocialProduct } from './social-post';

const product: SocialProduct = {
  name: 'Mochila maternal', description: 'Muy cómoda. Tiene tres bolsillos.', categories: ['Bolsos y mochilas'],
  price: { label: '$35.000', before: '$40.000', discount: 13, transfer: '$30.000' },
  url: 'https://www.tienda.test/productos/mochila', site: 'tienda.test', storeName: 'Mi Tienda',
};
const base = { price: 4000000, priceOffer: 3500000, priceTransfer: null, variants: [] };

describe('getSocialPrice', () => {
  it('shows the offer, the previous price and what a transfer costs', () => {
    expect(getSocialPrice(base, 10)).toEqual({ label: '$35.000', before: '$40.000', discount: 13, transfer: '$31.500' });
    expect(getSocialPrice({ ...base, priceTransfer: 3000000 }, 10)?.transfer).toBe('$30.000');
  });

  it('leaves out the transfer when the store does not take it or it costs the same', () => {
    expect(getSocialPrice(base, null)?.transfer).toBeNull();
    expect(getSocialPrice(base, 0)?.transfer).toBeNull();
  });

  it('says "Desde" when variants have different prices', () => {
    const variants = [{ price: 1000, priceOffer: null }, { price: 2000, priceOffer: null }, { price: 0, priceOffer: null }];
    expect(getSocialPrice({ price: null, priceOffer: null, priceTransfer: null, variants }, 10)).toEqual({ label: 'Desde $10', before: null, discount: null, transfer: null });
  });

  it('has no price when it is on request', () => {
    expect(getSocialPrice({ price: 0, priceOffer: null, priceTransfer: null, variants: [] }, 10)).toBeNull();
  });
});

describe('buildSocialText', () => {
  it('links to the product only where links work', () => {
    const facebook = buildSocialText('facebook', product, true);
    expect(facebook).toContain('https://www.tienda.test/productos/mochila');
    for (const network of ['instagram', 'tiktok'] as const) {
      expect(buildSocialText(network, product, true)).not.toContain('https://');
      expect(buildSocialText(network, product, true)).toContain('tienda.test');
    }
  });

  it('includes the prices unless they are hidden', () => {
    expect(buildSocialText('instagram', product, true)).toContain('$35.000 (antes $40.000)\n$30.000 por transferencia');
    expect(buildSocialText('instagram', product, false)).not.toContain('$');
    expect(buildSocialText('instagram', { ...product, price: null }, true)).toContain('Consultanos el precio');
  });

  it('ends with hashtags and has no empty blocks', () => {
    const text = buildSocialText('instagram', { ...product, description: '' }, true);
    expect(text).toMatch(/#MiTienda #BolsosYMochilas$/);
    expect(text).not.toMatch(/\n{3}/);
  });
});

describe('link to the product', () => {
  it('explains where the link goes in each network', () => {
    expect(getLinkHelp('instagram', 'story')).toContain('sticker');
    expect(getLinkHelp('instagram', 'post')).toContain('perfil');
    expect(getLinkHelp('facebook', 'post')).toContain('texto');
    expect(getLinkHelp('facebook', 'story')).not.toContain('ya va');
    expect(getLinkHelp('tiktok', 'story')).toContain('perfil');
  });

  it('copies the link for stories, which have no text, and the text otherwise', () => {
    expect(getShareClipboard('instagram', 'story', 'Texto', product.url)).toEqual({ value: product.url, isLink: true });
    expect(getShareClipboard('instagram', 'post', 'Texto', product.url)).toEqual({ value: 'Texto', isLink: false });
    expect(getShareClipboard('tiktok', 'story', 'Texto', product.url)).toEqual({ value: 'Texto', isLink: false });
  });
});

describe('text helpers', () => {
  it('cuts long descriptions at a sentence, or at a word', () => {
    expect(shorten('Uno dos.  <b>Tres</b> cuatro cinco.', 20)).toBe('Uno dos.');
    expect(shorten('palabra '.repeat(10), 20)).toBe('palabra palabra…');
    expect(shorten('Corta', 20)).toBe('Corta');
  });

  it('builds hashtags that networks accept', () => {
    expect(toHashtag('Bebés & niños 0-3')).toBe('#BebésNiños03');
    expect(toHashtag('2026')).toBe('');
    expect(toHashtag('  ')).toBe('');
  });

  it('wraps the name and marks what does not fit', () => {
    const measure = (text: string) => text.length;
    expect(wrapLines('uno dos tres', 7, 2, measure)).toEqual(['uno dos', 'tres']);
    expect(wrapLines('uno dos tres cuatro cinco', 8, 2, measure)).toEqual(['uno dos', 'tres…']);
    expect(wrapLines('termo, mate, bombilla', 13, 1, measure)).toEqual(['termo, mate…']);
    expect(wrapLines('superlarguisima', 8, 2, measure)).toEqual(['superla…']);
  });
});

describe('photo placement', () => {
  it('fits or fills the area without deforming the photo', () => {
    expect(containRect(200, 100, 100, 100)).toEqual({ x: 0, y: 25, width: 100, height: 50 });
    expect(coverRect(200, 100, 100, 100)).toEqual({ x: -50, y: 0, width: 200, height: 100 });
  });
});
