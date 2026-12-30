import { describe, expect, it } from 'vitest';
import {
  applyFreeShipping, createShippingForm, describeShipping, getCartShipping, isValidPostalCode, normalizePostalCode, parseAmount, parseZoneCodes, quoteMethod, toShippingForm, validateShippingForm,
  type ShippingForm, type ShippingMethodPrices, type ShippingRulePrices,
} from './shipping-rules';

const method = (values: Partial<ShippingMethodPrices> = {}): ShippingMethodPrices => ({ name: 'Envío', baseCost: 500000, freeFrom: null, estimatedDays: '5 días', isActive: true, ...values });
const rule = (values: Partial<ShippingRulePrices> = {}): ShippingRulePrices => ({ name: 'Zona', postalPrefix: '', cost: 0, freeFrom: null, estimatedDays: null, isActive: true, ...values });
const form = (values: Partial<ShippingForm> = {}): ShippingForm => ({ ...createShippingForm('delivery'), name: 'Envío a domicilio', cost: '5000', ...values });
const zone = (values: Partial<ShippingForm['zones'][number]> = {}) => ({ name: 'CABA', codes: '1000-1499', cost: '3000', freeFrom: '', estimatedDays: '', isActive: true, ...values });

function valid(input: ShippingForm) {
  const result = validateShippingForm(input);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.values;
}
function errors(input: unknown) {
  const result = validateShippingForm(input);
  return result.ok ? {} : result.errors;
}

describe('postal codes', () => {
  it('accepts the short code, the one with the province letter and the full one', () => {
    for (const code of ['1425', 'C1425', 'c-1425 abc']) expect(isValidPostalCode(code), code).toBe(true);
    for (const code of ['142', '14255', 'CC1425', 'C1425AB', '']) expect(isValidPostalCode(code), code).toBe(false);
    expect(normalizePostalCode(' c-1425 abc ')).toBe('C1425ABC');
  });

  it('reads lists of codes, prefixes and ranges', () => {
    expect(parseZoneCodes('1425')).toEqual({ ok: true, value: '1425' });
    expect(parseZoneCodes(' 1000 - 1499, c14 ; A4000abc\n16 ')).toEqual({ ok: true, value: '1000-1499,C14,A4000,16' });
    expect(parseZoneCodes('1000 a 1499')).toEqual({ ok: true, value: '1000-1499' });
  });

  it('explains what is wrong with a code', () => {
    expect(parseZoneCodes('')).toMatchObject({ ok: false });
    expect(parseZoneCodes('1499-1000')).toMatchObject({ ok: false, error: expect.stringContaining('1499-1000') });
    expect(parseZoneCodes('CABA')).toMatchObject({ ok: false, error: expect.stringContaining('CABA') });
  });
});

describe('quoteMethod', () => {
  const cost = (rules: ShippingRulePrices[], code: string, subtotal = 1000) => quoteMethod(method(), rules, code, subtotal)?.cost;

  it('charges the base cost when there are no zones', () => {
    expect(quoteMethod(method(), [], '1425', 1000)).toEqual({ cost: 500000, estimatedDays: '5 días', ruleName: null });
  });

  it('finds the zone with or without the province letter', () => {
    for (const prefix of ['14', 'C14', '1000-1499', '16,14']) {
      for (const code of ['1425', 'C1425', 'C1425ABC']) expect(cost([rule({ postalPrefix: prefix, cost: 1 })], code), `${prefix} ${code}`).toBe(1);
    }
    expect(cost([rule({ postalPrefix: 'B14' })], 'C1425')).toBeUndefined();
    expect(cost([rule({ postalPrefix: 'C', cost: 1 })], 'C1425')).toBe(1);
    expect(cost([rule({ postalPrefix: 'C' })], '1425')).toBeUndefined();
  });

  it('prefers the zone that covers fewer codes, in any order', () => {
    const rules = [rule({ cost: 9 }), rule({ postalPrefix: '1000-1499', cost: 5 }), rule({ postalPrefix: '1425', cost: 1 }), rule({ postalPrefix: '14', cost: 3 })];
    for (const list of [rules, [...rules].reverse()]) {
      expect(['1425', '1430', '1100', '4000'].map((code) => cost(list, code))).toEqual([1, 3, 5, 9]);
    }
  });

  it('does not reach places without a zone, nor uses paused zones', () => {
    expect(cost([rule({ postalPrefix: '14' })], '4000')).toBeUndefined();
    expect(cost([rule({ isActive: false })], '4000')).toBeUndefined();
  });

  it('is free from the amount of the zone', () => {
    const rules = [rule({ cost: 9, freeFrom: 5000 })];
    expect([4999, 5000].map((subtotal) => cost(rules, '1425', subtotal))).toEqual([9, 0]);
  });
});

describe('cart', () => {
  const physical = { productType: 'physical', hasFreeShipping: false };
  const free = { productType: null, hasFreeShipping: true };
  const digital = { productType: 'digital', hasFreeShipping: false };

  it('needs delivery unless everything is digital', () => {
    expect(getCartShipping([physical, digital])).toEqual({ needsDelivery: true, isFree: false });
    expect(getCartShipping([digital])).toEqual({ needsDelivery: false, isFree: false });
  });

  it('is free only when every product to deliver offers it', () => {
    expect(getCartShipping([free, digital]).isFree).toBe(true);
    expect(getCartShipping([free, physical]).isFree).toBe(false);
  });

  it('gives away the cheapest delivery and charges the others', () => {
    const quotes = [{ cost: 900, isPickup: false }, { cost: 500, isPickup: false }, { cost: 100, isPickup: true }];
    expect(applyFreeShipping(quotes).map(({ cost }) => cost)).toEqual([900, 0, 100]);
    expect(applyFreeShipping([{ cost: 0, isPickup: false }, { cost: 5, isPickup: false }]).map(({ cost }) => cost)).toEqual([0, 5]);
    expect(applyFreeShipping([])).toEqual([]);
  });
});

describe('form', () => {
  it('reads amounts the way people write them', () => {
    expect(['5000', '5.000', '$ 5.000,50', '5000.5', '0', '1.234.567'].map(parseAmount)).toEqual([500000, 500000, 500050, 500050, 0, 123456700]);
    expect(['', 'gratis', '-5', '5,000,0', '1.2.3'].map(parseAmount)).toEqual([null, null, null, null, null]);
  });

  it('a single price leaves no zones that could hide it', () => {
    expect(valid(form({ zones: [zone()], freeFrom: '50.000' }))).toMatchObject({ method: { baseCost: 500000, freeFrom: 5000000 }, rules: [] });
  });

  it('never takes an empty cost as free', () => {
    expect(errors(form({ cost: '' }))).toHaveProperty('cost');
    expect(errors(form({ byZone: true, zones: [zone({ cost: '' })] }))).toHaveProperty(['zones.0.cost']);
    expect(valid(form({ cost: '0' })).method.baseCost).toBe(0);
  });

  it('saves the zones and the rest of the country', () => {
    const values = valid(form({ byZone: true, reachesRest: true, zones: [zone()] }));
    expect(values.method.freeFrom).toBeNull();
    expect(values.rules).toEqual([
      expect.objectContaining({ name: 'CABA', postalPrefix: '1000-1499', cost: 300000, position: 0 }),
      expect.objectContaining({ postalPrefix: '', cost: 500000, position: 1 }),
    ]);
    expect(valid(form({ byZone: true, reachesRest: false, cost: '', zones: [zone()] })).rules).toHaveLength(1);
  });

  it('rejects incomplete or broken data', () => {
    expect(errors(form({ name: ' ' }))).toHaveProperty('name');
    expect(errors(form({ byZone: true, zones: [] }))).toHaveProperty('zones');
    expect(errors(form({ byZone: true, zones: [zone({ codes: 'norte' })] }))).toHaveProperty(['zones.0.codes']);
    expect(errors(form({ freeFrom: '0' }))).toHaveProperty('freeFrom');
    expect(errors(form({ cost: '99999999999' }))).toHaveProperty('cost');
    expect(errors(form({ name: 'Retiro en el local', byZone: true, zones: [zone()] }))).toHaveProperty('zones');
    expect(errors(null)).toHaveProperty('name');
    expect(errors({ name: 5, zones: 'x', byZone: true })).toHaveProperty('name');
  });

  it('opens what is saved with the price that buyers really pay', () => {
    // How the first method of every store is created: the general rule hides the cost of the method.
    expect(toShippingForm(1, method(), [rule({ name: 'Regla general' })])).toMatchObject({ id: 1, byZone: false, cost: '0' });
    expect(toShippingForm(1, method({ freeFrom: 0 }), [])).toMatchObject({ cost: '0', freeFrom: '' });
  });

  it('opening and saving does not change any price', () => {
    const cases: Array<[ShippingMethodPrices, ShippingRulePrices[]]> = [
      [method(), []],
      [method({ freeFrom: 2000 }), [rule({ cost: 7 })]],
      [method({ freeFrom: 2000, estimatedDays: 'x' }), [rule({ postalPrefix: '14', cost: 7 }), rule({ cost: 9, estimatedDays: 'y' })]],
      [method(), [rule({ postalPrefix: '14', cost: 7, freeFrom: 0 }), rule({ postalPrefix: '16', isActive: false })]],
    ];
    for (const [saved, rules] of cases) {
      const next = valid(toShippingForm(1, saved, rules));
      for (const code of ['1425', '1600', '4000']) {
        for (const subtotal of [0, 2000]) {
          const price = (quote: ReturnType<typeof quoteMethod>) => quote && { cost: quote.cost, days: quote.estimatedDays };
          expect(price(quoteMethod({ ...next.method }, next.rules, code, subtotal))).toEqual(price(quoteMethod(saved, rules, code, subtotal)));
        }
      }
    }
  });

  it('sums up where it goes and what it costs', () => {
    expect(describeShipping(method({ freeFrom: 5000000 }), [])).toEqual([{ place: 'Todo el país', price: '$5.000', freeFrom: '$50.000' }]);
    expect(describeShipping(method(), [rule({ name: 'CABA', postalPrefix: '14' }), rule({ cost: 900000 })])).toEqual([
      { place: 'CABA', price: 'Gratis', freeFrom: null }, { place: 'Resto del país', price: '$9.000', freeFrom: null },
    ]);
    expect(describeShipping(method(), [rule({ isActive: false })])).toEqual([]);
  });
});
