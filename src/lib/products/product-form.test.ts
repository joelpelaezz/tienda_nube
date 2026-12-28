import { describe, expect, it } from 'vitest';
import {
  type ProductSource, type VariantTypeOption, createFormState, getMissingVariants, getVariantRows, toProductInput,
  validateProductInput, variantKey,
} from './product-form';

const types: VariantTypeOption[] = [
  { id: 1, name: 'Color', presentation: 'color', isActive: true, options: [{ id: 10, value: 'Rojo', colorHex: '#f00', isActive: true }, { id: 11, value: 'Azul', colorHex: null, isActive: true }] },
  { id: 2, name: 'Talle', presentation: 'text', isActive: true, options: [{ id: 20, value: 'S', colorHex: null, isActive: true }, { id: 21, value: 'M', colorHex: null, isActive: true }] },
];
const variant = (id: number, optionIds: number[], extra = {}) => ({
  id, name: `v${id}`, optionIds, stock: 5, reservedStock: 0, price: 10000, priceOffer: null, imageUrl: null, isVisible: true, ...extra,
});
const source = (extra: Partial<ProductSource> = {}): ProductSource => ({
  id: 7, name: 'Taza', slug: 'taza', description: null, price: 10000, priceOffer: null, priceTransfer: null, stock: 3, reservedStock: 0,
  badge: null, hasFreeShipping: false, isVisible: true, productType: 'physical', weight: null, length: null, width: null, height: null,
  sku: null, barcode: null, seoTitle: null, seoDescription: null, categoryIds: [1], images: [], variants: [], ...extra,
});
const input = (extra: Partial<ProductSource> = {}) => toProductInput(createFormState(source(extra), types), types);

describe('product form', () => {
  it('converts pesos to cents and keeps the stock seen when the page was opened', () => {
    const state = createFormState(source(), types);
    const data = toProductInput({ ...state, price: '1234.5', priceOffer: '1000', stock: '8' }, types);
    expect(data).toMatchObject({ price: 123450, priceOffer: 100000, stock: 8, expectedStock: 3, slug: 'taza' });
    expect(validateProductInput(data)).toEqual({});
  });

  it('requires a name and a price, and accepts 0 as "ask for the price"', () => {
    const empty = toProductInput(createFormState(null, types), types);
    expect(Object.keys(validateProductInput(empty)).sort()).toEqual(['name', 'price']);
    expect(validateProductInput({ ...empty, name: 'Taza', price: 0 })).toEqual({});
  });

  it('drops special prices when the price is 0', () => {
    const state = createFormState(source(), types);
    expect(toProductInput({ ...state, price: '0', priceOffer: '10', priceTransfer: '9' }, types)).toMatchObject({ price: 0, priceOffer: null, priceTransfer: null });
  });

  it('rejects offers that are not lower than the price', () => {
    expect(validateProductInput({ ...input(), priceOffer: 10000 })).toHaveProperty('priceOffer');
    expect(validateProductInput({ ...input(), priceTransfer: 10001 })).toHaveProperty('priceTransfer');
    // An offer equal to the price is old data without any effect: it must not block saving.
    expect(input({ priceOffer: 10000 }).priceOffer).toBeNull();
  });

  it('rejects invalid stock, measures, addresses and oversized numbers', () => {
    expect(validateProductInput({ ...input(), stock: 1.5, weight: -1, slug: 'Con espacios', price: 3_000_000_000 }))
      .toEqual(expect.objectContaining({ stock: expect.any(String), weight: expect.any(String), slug: expect.any(String), price: expect.any(String) }));
  });

  it('keeps variant ids, stock and prices when an option is added', () => {
    const state = createFormState(source({ price: null, variants: [variant(100, [10]), variant(101, [11], { price: 20000 })] }), types);
    const withTypes = { ...state, selection: [{ typeId: 1, optionIds: [10, 11] }] };
    expect(getVariantRows(withTypes, types).map((row) => row.id)).toEqual([100, 101]);
    const sized = { ...state, selection: [{ typeId: 1, optionIds: [10, 11] }, { typeId: 2, optionIds: [20] }] };
    const rows = getVariantRows(sized, types);
    // New combinations take the price of the variant they come from, never its stock.
    expect(rows.map((row) => [row.id, row.name, row.price, row.stock])).toEqual([[undefined, 'Rojo / S', '100', '0'], [undefined, 'Azul / S', '200', '0']]);
    expect(getMissingVariants(sized, types)).toHaveLength(2);
  });

  it('shows combinations that are not sold as excluded and restores hidden variants with their id', () => {
    const state = createFormState(source({ variants: [variant(1, [10, 20]), variant(2, [11, 21]), variant(3, [10, 21], { isVisible: false })] }), types);
    expect(getVariantRows(state, types).map((row) => row.id)).toEqual([1, 2]);
    expect(state.excluded.sort()).toEqual([variantKey([10, 21]), variantKey([11, 20])].sort());
    expect(getVariantRows({ ...state, excluded: [variantKey([11, 20])] }, types).map((row) => row.id)).toEqual([1, 3, 2]);
  });

  it('never loses variants without options', () => {
    const state = createFormState(source({ variants: [variant(9, [], { name: 'Único' })] }), types);
    expect(toProductInput(state, types).variants).toEqual([expect.objectContaining({ id: 9, optionIds: [] })]);
  });

  it('shows the price a variant was really inheriting from the product', () => {
    const state = createFormState(source({ price: 10000, priceOffer: 8000, variants: [variant(1, [10], { price: null })] }), types);
    expect(toProductInput(state, types)).toMatchObject({ price: null, priceOffer: null, variants: [{ price: 10000, priceOffer: 8000 }] });
  });

  it('starts variants with the price already typed and validates each one', () => {
    const state = { ...createFormState(null, types), name: 'Taza', price: '500', selection: [{ typeId: 2, optionIds: [20, 21] }] };
    const data = toProductInput(state, types);
    expect(data.variants.map((row) => row.price)).toEqual([50000, 50000]);
    expect(validateProductInput(data)).toEqual({});
    data.variants[1].priceOffer = 50000;
    expect(validateProductInput(data)).toEqual({ 'variants.1': expect.any(String) });
    data.variants[1] = { ...data.variants[0] };
    expect(validateProductInput(data)).toHaveProperty('variants');
  });

  it('forgets the photo of a variant when it is no longer in the gallery', () => {
    const state = createFormState(source({ images: [{ id: 1, url: '/a.webp', alt: null }], variants: [variant(1, [10], { imageUrl: '/a.webp' })] }), types);
    expect(toProductInput(state, types).variants[0].imageUrl).toBe('/a.webp');
    expect(toProductInput({ ...state, images: [] }, types).variants[0].imageUrl).toBeNull();
  });
});
