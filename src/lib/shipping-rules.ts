import { isPickup } from '@/lib/checkout-contact';
import { formatPrice } from '@/lib/utils/format';

/** What each buyer pays for shipping, and the form where the merchant sets it. No database here: the browser uses it too. */

export type ShippingMethodPrices = { name: string; baseCost: number; freeFrom: number | null; estimatedDays: string | null; isActive: boolean };
/** A zone. `postalPrefix` holds a list of codes ("1425"), prefixes ("14") and ranges ("1000-1499"); empty is the whole country. */
export type ShippingRulePrices = { name: string; postalPrefix: string; cost: number; freeFrom: number | null; estimatedDays: string | null; isActive: boolean };

export type ShippingZoneForm = { name: string; codes: string; cost: string; freeFrom: string; estimatedDays: string; isActive: boolean };
/** `cost` and `freeFrom` are for the whole country or, with zones, for the rest of it. */
export type ShippingForm = {
  id: number | null;
  name: string;
  estimatedDays: string;
  isActive: boolean;
  byZone: boolean;
  reachesRest: boolean;
  cost: string;
  freeFrom: string;
  zones: ShippingZoneForm[];
};
export type ShippingErrors = Record<string, string>;

export const MAX_ZONES = 40;
const MAX_CENTS = 1_000_000_000;

export function normalizePostalCode(value: string) {
  return value.trim().toUpperCase().replace(/[\s-]/g, '');
}

/** 1425, C1425 or the full C1425ABC. */
export function isValidPostalCode(value: string) {
  return /^[A-Z]?\d{4}([A-Z]{3})?$/.test(normalizePostalCode(value));
}

export function parseZoneCodes(text: string): { ok: true; value: string } | { ok: false; error: string } {
  const codes: string[] = [];
  for (const part of text.toUpperCase().split(/[,;\n]+/).map((item) => item.trim()).filter(Boolean)) {
    const range = /^[A-Z]?\s*(\d{4})\s*(?:-|A|AL)\s*[A-Z]?\s*(\d{4})$/.exec(part);
    if (range) {
      if (range[1] > range[2]) return { ok: false, error: `El rango ${part} está al revés: va del número más chico al más grande.` };
      codes.push(`${range[1]}-${range[2]}`);
      continue;
    }
    const code = /^([A-Z]?\d{0,4})(?:[A-Z]{3})?$/.exec(normalizePostalCode(part))?.[1];
    if (!code || (/[A-Z]{2}/.test(part) && code.length < 5)) return { ok: false, error: `No entendemos "${part}". Usá números, como 1425, 14 o 1000-1499.` };
    codes.push(code);
  }
  return codes.length > 0 ? { ok: true, value: [...new Set(codes)].join(',') } : { ok: false, error: 'Indicá los códigos postales de la zona.' };
}

/** How many codes the matching part of a zone covers, or null when it does not include that code. */
function getMatchSize(zone: string, postalCode: string): number | null {
  if (!zone) return Infinity;
  const code = /^([A-Z]?)(\d{4})/.exec(postalCode);
  if (!code) return null;
  const sizes = zone.split(',').flatMap((item) => {
    const range = /^(\d{4})-(\d{4})$/.exec(item);
    if (range) return code[2] >= range[1] && code[2] <= range[2] ? [Number(range[2]) - Number(range[1]) + 1] : [];
    const prefix = /^([A-Z]?)(\d{0,4})$/.exec(normalizePostalCode(item));
    if (!prefix || (!prefix[1] && !prefix[2])) return [];
    // Most people type only the numbers, which are enough: the letter matters when both have one.
    const sameLetter = prefix[2] ? !prefix[1] || !code[1] || prefix[1] === code[1] : prefix[1] === code[1];
    return sameLetter && code[2].startsWith(prefix[2]) ? [10 ** (4 - prefix[2].length)] : [];
  });
  return sizes.length > 0 ? Math.min(...sizes) : null;
}

/**
 * C4-TRACE: the only rule for the price of a shipping method, used by the store, the order and the admin preview.
 * With zones, the one that covers fewer codes wins and the base cost of the method is not used.
 */
export function quoteMethod(method: Omit<ShippingMethodPrices, 'name' | 'isActive'>, rules: ShippingRulePrices[], postalCode: string, subtotal: number) {
  const normalized = normalizePostalCode(postalCode);
  const rule = rules
    .flatMap((item) => {
      const size = item.isActive ? getMatchSize(item.postalPrefix, normalized) : null;
      return size === null ? [] : [{ item, size }];
    })
    .sort((a, b) => (a.size === b.size ? 0 : a.size - b.size))[0]?.item;
  if (rules.length > 0 && !rule) return null;
  const freeFrom = rule?.freeFrom ?? method.freeFrom;
  return {
    cost: freeFrom !== null && subtotal >= freeFrom ? 0 : rule?.cost ?? method.baseCost,
    estimatedDays: rule?.estimatedDays ?? method.estimatedDays,
    ruleName: rule?.name ?? null,
  };
}

/** Digital products are not delivered. The badge of a product is only a promise for the whole order when all of them have it. */
export function getCartShipping(products: Array<{ productType: string | null; hasFreeShipping: boolean }>) {
  const delivered = products.filter((product) => product.productType !== 'digital');
  return { needsDelivery: delivered.length > 0, isFree: delivered.length > 0 && delivered.every((product) => product.hasFreeShipping) };
}

/** Only the cheapest delivery is given away: the buyer can still pay for a faster one. */
export function applyFreeShipping<T extends { cost: number; isPickup: boolean }>(quotes: T[]): T[] {
  const deliveries = quotes.filter((quote) => !quote.isPickup);
  const cheapest = deliveries.find((quote) => quote.cost === Math.min(...deliveries.map(({ cost }) => cost)));
  return quotes.map((quote) => (quote === cheapest ? { ...quote, cost: 0 } : quote));
}

/** Pesos as people write them ("5.000,50") to cents, or null when it is not an amount. */
export function parseAmount(text: string): number | null {
  const value = text.replace(/[$\s]/g, '');
  let number: string | null = null;
  if (/^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/.test(value)) number = value.replace(/\./g, '').replace(',', '.');
  else if (/^\d+\.\d{1,2}$/.test(value)) number = value;
  return number === null ? null : Math.round(Number(number) * 100);
}

const toText = (cents: number | null) => (cents == null ? '' : formatPrice(cents).slice(1));
const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, max) : '');

export const createZone = (): ShippingZoneForm => ({ name: '', codes: '', cost: '', freeFrom: '', estimatedDays: '', isActive: true });

/** Shipping methods have no "pickup" type: `needsAddress()` tells them apart by the word "retiro" in the name. */
export function createShippingForm(kind: 'delivery' | 'pickup'): ShippingForm {
  return {
    id: null, isActive: true, byZone: false, reachesRest: true, freeFrom: '', zones: [],
    ...(kind === 'pickup'
      ? { name: 'Retiro en el local', cost: '0', estimatedDays: 'Coordinamos día y horario' }
      : { name: 'Envío a domicilio', cost: '', estimatedDays: '3 a 7 días hábiles' }),
  };
}

/** Shows what buyers pay today, which is not always the base cost. */
export function toShippingForm(id: number, method: ShippingMethodPrices, rules: ShippingRulePrices[]): ShippingForm {
  const general = rules.find((rule) => rule.isActive && !rule.postalPrefix);
  const zones = rules.filter((rule) => rule.postalPrefix);
  const generalDays = general?.estimatedDays ?? method.estimatedDays;
  const prices = (cost: number, freeFrom: number | null) => (freeFrom === 0 ? { cost: '0', freeFrom: '' } : { cost: toText(cost), freeFrom: toText(freeFrom) });
  return {
    id,
    name: method.name,
    estimatedDays: generalDays ?? '',
    isActive: method.isActive,
    byZone: zones.length > 0,
    reachesRest: zones.length === 0 || general !== undefined,
    ...(general || zones.length === 0 ? prices(general?.cost ?? method.baseCost, general?.freeFrom ?? method.freeFrom) : { cost: '', freeFrom: '' }),
    zones: zones.map((rule) => ({
      name: rule.name,
      codes: rule.postalPrefix.split(',').join(', '),
      ...prices(rule.cost, rule.freeFrom ?? method.freeFrom),
      estimatedDays: rule.estimatedDays ?? (method.estimatedDays === generalDays ? '' : method.estimatedDays ?? ''),
      isActive: rule.isActive,
    })),
  };
}

/** Checked in the browser and again by the server, which does not trust the shape of what it gets. */
export function validateShippingForm(input: unknown):
  { ok: true; values: { method: ShippingMethodPrices; rules: Array<ShippingRulePrices & { position: number }> } } | { ok: false; errors: ShippingErrors } {
  const form = (input && typeof input === 'object' ? input : {}) as Partial<Record<keyof ShippingForm, unknown>>;
  const errors: ShippingErrors = {};

  const readPrices = (source: { cost?: unknown; freeFrom?: unknown }, prefix = '') => {
    const cost = parseAmount(text(source.cost, 30));
    if (cost === null) errors[`${prefix}cost`] = 'Indicá el costo. Si es gratis, poné 0.';
    else if (cost > MAX_CENTS) errors[`${prefix}cost`] = 'El costo es demasiado alto.';
    const freeText = text(source.freeFrom, 30);
    const freeFrom = freeText ? parseAmount(freeText) : null;
    if (freeText && (!freeFrom || freeFrom > MAX_CENTS)) errors[`${prefix}freeFrom`] = 'Poné un monto mayor que 0, o dejalo vacío.';
    return { cost: cost ?? 0, freeFrom };
  };

  const name = text(form.name, 80);
  if (!name) errors.name = 'Poné el nombre que va a ver el comprador.';
  const estimatedDays = text(form.estimatedDays, 80) || null;
  const byZone = form.byZone === true;
  const reachesRest = !byZone || form.reachesRest === true;
  const general = reachesRest ? readPrices(form) : { cost: 0, freeFrom: null };

  const rules: Array<ShippingRulePrices & { position: number }> = [];
  if (byZone) {
    const zones = Array.isArray(form.zones) ? form.zones.slice(0, MAX_ZONES + 1) : [];
    if (isPickup(name)) errors.zones = 'Un retiro tiene un solo precio: el comprador no escribe su código postal.';
    else if (zones.length === 0) errors.zones = 'Agregá al menos una zona, o elegí un solo precio para todo el país.';
    if (zones.length > MAX_ZONES) errors.zones = `Podés cargar hasta ${MAX_ZONES} zonas. Juntá las que cuestan lo mismo.`;
    zones.forEach((item: unknown, index) => {
      const zone = (item && typeof item === 'object' ? item : {}) as Partial<Record<keyof ShippingZoneForm, unknown>>;
      const prefix = `zones.${index}.`;
      const zoneName = text(zone.name, 80);
      if (!zoneName) errors[`${prefix}name`] = 'Poné un nombre a la zona.';
      const codes = parseZoneCodes(typeof zone.codes === 'string' ? zone.codes.slice(0, 2000) : '');
      if (!codes.ok) errors[`${prefix}codes`] = codes.error;
      rules.push({
        name: zoneName, postalPrefix: codes.ok ? codes.value : '', ...readPrices(zone, prefix),
        estimatedDays: text(zone.estimatedDays, 80) || null, isActive: zone.isActive !== false, position: index,
      });
    });
    if (reachesRest) rules.push({ name: 'Resto del país', postalPrefix: '', ...general, estimatedDays: null, isActive: true, position: rules.length });
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    // With zones, the free amount belongs to each one: here it would also apply to those without it.
    values: { method: { name, baseCost: general.cost, freeFrom: byZone ? null : general.freeFrom, estimatedDays, isActive: form.isActive === true }, rules },
  };
}

/** Where a method goes and what it costs there. Empty when it reaches nobody. */
export function describeShipping(method: ShippingMethodPrices, rules: ShippingRulePrices[]) {
  const active = rules.filter((rule) => rule.isActive);
  const zones = active.filter((rule) => rule.postalPrefix);
  const general = active.find((rule) => !rule.postalPrefix);
  const line = (place: string, cost: number, freeFrom: number | null) => {
    const isFree = cost === 0 || freeFrom === 0;
    return { place, price: isFree ? 'Gratis' : formatPrice(cost), freeFrom: isFree || freeFrom === null ? null : formatPrice(freeFrom) };
  };
  return [
    ...zones.map((rule) => line(rule.name, rule.cost, rule.freeFrom ?? method.freeFrom)),
    ...(general || rules.length === 0 ? [line(zones.length > 0 ? 'Resto del país' : 'Todo el país', general?.cost ?? method.baseCost, general?.freeFrom ?? method.freeFrom)] : []),
  ];
}
