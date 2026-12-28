import { describe, expect, it } from 'vitest';
import { adjustProductPrices, countViews, filterProducts, sortProducts, summarizePrice, summarizeStock, type ListingProduct } from './listing';

const variant = (id: number, over = {}) => ({ id, name: `V${id}`, sku: null, price: 10000, priceOffer: null, stock: 10, reservedStock: 0, ...over });
const product = (over: Partial<ListingProduct> = {}): ListingProduct => ({
  id: 1, name: 'Acolchado', sku: null, price: null, priceOffer: null, priceTransfer: null, isVisible: true,
  productType: 'physical', stock: 0, reservedStock: 0, categoryIds: [], variants: [], ...over,
});
const raise = { target: 'all', mode: 'percent', direction: 'increase', value: 10, rounding: 1 } as const;

describe('stock in the product list', () => {
  it('subtracts reserved units of every variant and ignores the stock of the product', () => {
    const result = summarizeStock(product({ stock: 99, variants: [variant(1, { stock: 10, reservedStock: 4 }), variant(2, { stock: 0 })] }));
    expect(result).toMatchObject({ available: 6, reserved: 4, out: 1, level: 'low' });
  });
  it('reads simple products and does not track digital ones', () => {
    expect(summarizeStock(product({ stock: 8, reservedStock: 2 }))).toMatchObject({ available: 6, level: 'ok' });
    expect(summarizeStock(product({ stock: 3, reservedStock: 3 })).level).toBe('out');
    expect(summarizeStock(product({ productType: 'digital' })).level).toBe('untracked');
  });
});

describe('price in the product list', () => {
  it('shows the range of the variants', () => {
    expect(summarizePrice(product({ variants: [variant(1), variant(2, { price: 30000, priceOffer: 20000 })] })))
      .toMatchObject({ min: 10000, max: 20000, onSale: true, missing: 0 });
  });
  it('shows what checkout charges when an old product still has its own offer', () => {
    expect(summarizePrice(product({ price: 55000, priceOffer: 50000, variants: [variant(1, { price: 52000 })] })))
      .toMatchObject({ min: 50000, max: 50000, regular: 52000, onSale: true });
  });
  it('never treats zero as a price', () => {
    expect(summarizePrice(product({ price: 0 }))).toMatchObject({ min: null, max: null, missing: 1 });
    expect(summarizePrice(product({ variants: [variant(1), variant(2, { price: 0 })] }))).toMatchObject({ min: 10000, missing: 1 });
  });
});

describe('finding products', () => {
  const list = [
    product({ id: 1, name: 'Acolchado Básico', price: 5000, stock: 9, categoryIds: [7] }),
    product({ id: 2, name: 'Termo', isVisible: false, price: 0, stock: 0 }),
    product({ id: 3, name: 'Remera', stock: 0, variants: [variant(1, { sku: 'REM-01', stock: 2, price: 1000 })] }),
  ];
  const ids = (items: ListingProduct[]) => items.map((item) => item.id);

  it('searches by name without accents, product code or variant code', () => {
    expect(ids(filterProducts(list, { search: 'basico' }))).toEqual([1]);
    expect(ids(filterProducts(list, { search: ' rem-01 ' }))).toEqual([3]);
  });
  it('filters by category and by view', () => {
    expect(ids(filterProducts(list, { categoryId: 7 }))).toEqual([1]);
    expect(ids(filterProducts(list, { view: 'out' }))).toEqual([2]);
    expect(ids(filterProducts(list, { view: 'low' }))).toEqual([3]);
    expect(ids(filterProducts(list, { view: 'no-price' }))).toEqual([2]);
    expect(countViews(list)).toEqual({ all: 3, active: 2, inactive: 1, out: 1, low: 1, 'no-price': 1 });
  });
  it('sorts by the visible price and leaves products without one at the end', () => {
    expect(ids(sortProducts(list, 'price-asc'))).toEqual([3, 1, 2]);
    expect(ids(sortProducts(list, 'price-desc'))).toEqual([1, 3, 2]);
    expect(ids(sortProducts(list, 'stock-asc'))).toEqual([2, 3, 1]);
  });
});

describe('bulk price adjustment', () => {
  it('changes variants, offers and transfer prices together', () => {
    const result = adjustProductPrices(product({ variants: [variant(1, { priceOffer: 8000 })] }), raise);
    expect(result).toMatchObject({ ok: true, changed: true, product: { price: null, variants: [{ price: 11000, priceOffer: 8800 }] } });
    expect(adjustProductPrices(product({ price: 1000, priceTransfer: 900 }), raise)).toMatchObject({ product: { price: 1100, priceTransfer: 990 } });
  });
  it('keeps "ask for the price" products as they are', () => {
    expect(adjustProductPrices(product({ price: 0 }), { ...raise, mode: 'fixed', value: 500 })).toMatchObject({ ok: true, changed: false, product: { price: 0 } });
  });
  it('rounds to the chosen step', () => {
    expect(adjustProductPrices(product({ price: 123400 }), { ...raise, value: 7, rounding: 10000 })).toMatchObject({ product: { price: 130000 } });
  });
  it('rejects results that would break the prices', () => {
    expect(adjustProductPrices(product({ price: 1000 }), { ...raise, mode: 'fixed', direction: 'decrease', value: 10 })).toMatchObject({ ok: false });
    expect(adjustProductPrices(product({ price: 1000, priceOffer: 950 }), { ...raise, target: 'offer' })).toMatchObject({ ok: false });
    expect(adjustProductPrices(product({ price: 1000, priceTransfer: 990 }), { ...raise, target: 'regular', direction: 'decrease' })).toMatchObject({ ok: false });
    expect(adjustProductPrices(product({ variants: [variant(1, { price: 1000, priceOffer: 950 })] }), { ...raise, target: 'offer' })).toMatchObject({ ok: false });
  });
  it('does not block old data that was already inconsistent', () => {
    expect(adjustProductPrices(product({ price: 1000, priceOffer: 1000 }), raise)).toMatchObject({ ok: true, product: { price: 1100, priceOffer: 1100 } });
  });
});
