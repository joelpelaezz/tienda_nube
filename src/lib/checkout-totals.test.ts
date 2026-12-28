import { describe, expect, it } from 'vitest';
import { getCheckoutMethods, getCheckoutTotals, getTransferPriceCents } from './checkout-totals';

describe('transfer price', () => {
  it('uses the price of the product before the general discount', () => {
    expect(getTransferPriceCents(10000, 8500, 10)).toBe(8500);
    expect(getTransferPriceCents(10000, null, 10)).toBe(9000);
    expect(getTransferPriceCents(999, null, 10)).toBe(899);
  });
  it('is never higher than the regular price nor free', () => {
    expect(getTransferPriceCents(8000, 8500, 10)).toBe(8000);
    expect(getTransferPriceCents(10000, null, null)).toBe(10000);
    expect(getTransferPriceCents(10000, 0, null)).toBe(10000);
    expect(getTransferPriceCents(10000, null, 100)).toBe(10000);
  });
});

describe('checkout totals', () => {
  const items = [{ price: 10000, transferPrice: 8500, quantity: 2 }, { price: 5000, quantity: 1 }];

  it('only changes the total when paying by transfer', () => {
    expect(getCheckoutTotals(items, { method: 'mercadopago', transferDiscountPercent: 10 })).toEqual({ unitPrices: [10000, 5000], subtotal: 25000, discount: 0, total: 25000 });
    expect(getCheckoutTotals(items, { method: 'transferencia', transferDiscountPercent: 10 })).toEqual({ unitPrices: [8500, 4500], subtotal: 21500, discount: 0, total: 21500 });
  });
  it('applies the coupon to the price of the chosen method', () => {
    expect(getCheckoutTotals(items, { method: 'transferencia', transferDiscountPercent: 10, coupon: { type: 'percent', discountValue: 10 } })).toMatchObject({ discount: 2150, total: 19350 });
    expect(getCheckoutTotals(items, { method: 'whatsapp', transferDiscountPercent: null, coupon: { type: 'fixed', discountValue: 99999 } })).toMatchObject({ discount: 25000, total: 0 });
  });
});

describe('checkout methods', () => {
  const settings = { paymentWhatsappEnabled: true, whatsappCheckoutEnabled: true, whatsappOrderMode: 'formal', whatsappNumber: '+549381' };
  it('offers only what the store can charge', () => {
    expect(getCheckoutMethods(['visa', 'transferencia', 'mercadopago'], settings)).toEqual(['mercadopago', 'transferencia', 'whatsapp']);
    expect(getCheckoutMethods(['transferencia'], { ...settings, whatsappOrderMode: 'quick' })).toEqual(['transferencia']);
    expect(getCheckoutMethods([], { ...settings, whatsappNumber: '' })).toEqual([]);
  });
});
