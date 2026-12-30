import { beforeEach, describe, expect, it, vi } from 'vitest';
import { shippingMethods, shippingRules } from '@/drizzle/schema';

const { db } = vi.hoisted(() => ({ db: {
  select: vi.fn(),
} }));

vi.mock('@/lib/db', () => ({ db }));

import { getDelivery, isValidPostalCode, normalizePostalCode, shippingProvider } from './shipping';

const method = {
  id: 1,
  code: 'standard',
  name: 'Envío estándar',
  carrier: 'Correo',
  baseCost: 1200,
  freeFrom: null,
  estimatedDays: '3 a 5 días',
  isActive: true,
  position: 0,
};

function mockDatabase(methods: typeof method[], rules: Array<Record<string, unknown>>) {
  db.select.mockImplementation(() => ({
    from: (table: unknown) => {
      if (table === shippingMethods) {
        return {
          where: () => ({ orderBy: async () => methods }),
        };
      }

      return { orderBy: async () => rules };
    },
  }));
}

describe('shipping helpers', () => {
  it('normalizes postal codes', () => {
    expect(normalizePostalCode('  a-4000 ')).toBe('A4000');
  });

  it('accepts Argentine numeric and CPA postal codes', () => {
    expect(isValidPostalCode('4000')).toBe(true);
    expect(isValidPostalCode('A4000')).toBe(true);
    expect(isValidPostalCode('400')).toBe(false);
  });
});

describe('RulesShippingProvider', () => {
  beforeEach(() => db.select.mockReset());

  it('uses the most specific active postal rule', async () => {
    mockDatabase([method], [
      { id: 1, shippingMethodId: 1, postalPrefix: '', cost: 1200, freeFrom: null, estimatedDays: '5 días', name: 'General', isActive: true, position: 0 },
      { id: 2, shippingMethodId: 1, postalPrefix: 'A4', cost: 800, freeFrom: null, estimatedDays: '3 días', name: 'Noroeste', isActive: true, position: 1 },
    ]);

    const quotes = await shippingProvider.quote('a-4000', 5000);

    expect(quotes).toEqual([expect.objectContaining({ cost: 800, ruleName: 'Noroeste', estimatedDays: '3 días' })]);
  });

  it('returns no quote when configured rules are all inactive', async () => {
    mockDatabase([method], [
      { id: 1, shippingMethodId: 1, postalPrefix: '', cost: 1200, freeFrom: null, estimatedDays: '5 días', name: 'General', isActive: false, position: 0 },
    ]);

    expect(await shippingProvider.quote('4000', 5000)).toEqual([]);
  });

  it('applies free shipping threshold from the matching rule', async () => {
    mockDatabase([method], [
      { id: 1, shippingMethodId: 1, postalPrefix: '', cost: 1200, freeFrom: 5000, estimatedDays: '5 días', name: 'General', isActive: true, position: 0 },
    ]);

    const quotes = await shippingProvider.quote('4000', 5000);

    expect(quotes[0].cost).toBe(0);
  });
});

describe('getDelivery', () => {
  const pickup = { ...method, id: 2, code: 'pickup', name: 'Retiro en el local', baseCost: 0, estimatedDays: 'Mañana' };
  const zone = { id: 1, shippingMethodId: 1, postalPrefix: '14', cost: 800, freeFrom: null, estimatedDays: null, name: 'CABA', isActive: true, position: 0 };
  const product = { productType: 'physical', hasFreeShipping: false };
  const ask = (postalCode: string, products = [product], subtotal = 5000) => getDelivery({ products, postalCode, subtotal });

  beforeEach(() => db.select.mockReset());

  it('offers the pickup before knowing the postal code', async () => {
    mockDatabase([method, pickup], [zone]);
    expect(await ask('')).toEqual({ needsDelivery: true, required: true, offersDelivery: true, offersPickup: true, quotes: [expect.objectContaining({ methodCode: 'pickup', isPickup: true, cost: 0 })] });
    expect((await ask('1425')).quotes.map(({ methodCode, cost }) => [methodCode, cost])).toEqual([['standard', 800], ['pickup', 0]]);
    expect((await ask('4000')).quotes.map(({ methodCode }) => methodCode)).toEqual(['pickup']);
  });

  it('honours the free shipping of the products', async () => {
    mockDatabase([method], []);
    expect((await ask('1425', [{ ...product, hasFreeShipping: true }])).quotes[0].cost).toBe(0);
    expect((await ask('1425', [{ ...product, hasFreeShipping: true }, product])).quotes[0].cost).toBe(1200);
  });

  it('is not required for digital products, nor when no method reaches anybody', async () => {
    mockDatabase([method], []);
    expect(await ask('1425', [{ ...product, productType: 'digital' }])).toMatchObject({ needsDelivery: false, required: false, quotes: [] });
    mockDatabase([], []);
    expect(await ask('1425')).toMatchObject({ needsDelivery: true, required: false, quotes: [] });
    mockDatabase([method], [{ ...zone, isActive: false }]);
    expect(await ask('1425')).toMatchObject({ required: false, offersDelivery: false });
  });

  it('gives no delivery prices for a wrong postal code or amount', async () => {
    mockDatabase([method], []);
    expect((await ask('12')).quotes).toEqual([]);
    expect((await ask('4000', [product], -1)).quotes).toEqual([]);
  });
});
