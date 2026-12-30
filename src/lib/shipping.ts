import { and, asc, eq, inArray } from 'drizzle-orm';
import { db } from '@/lib/db';
import { products, shippingMethods, shippingRules } from '@/drizzle/schema';
import { isPickup } from '@/lib/checkout-contact';
import { applyFreeShipping, describeShipping, getCartShipping, isValidPostalCode, normalizePostalCode, quoteMethod } from '@/lib/shipping-rules';

export type ShippingQuote = {
  methodCode: string;
  methodName: string;
  carrier: string;
  isPickup: boolean;
  cost: number;
  estimatedDays: string | null;
  ruleName: string | null;
};

export { isValidPostalCode, normalizePostalCode };

export interface ShippingProvider {
  /** Without a postal code there are only pickups. */
  quote(postalCode: string, subtotal: number): Promise<ShippingQuote[]>;
  /** What the store offers somewhere, whatever the postal code. */
  getOffer(): Promise<{ offersDelivery: boolean; offersPickup: boolean }>;
}

async function loadMethods() {
  const methods = await db
    .select()
    .from(shippingMethods)
    .where(eq(shippingMethods.isActive, true))
    .orderBy(asc(shippingMethods.position), asc(shippingMethods.id));
  const rules = await db
    .select()
    .from(shippingRules)
    .orderBy(asc(shippingRules.position), asc(shippingRules.id));
  return methods.map((method) => ({ ...method, rules: rules.filter((rule) => rule.shippingMethodId === method.id) }));
}

class RulesShippingProvider implements ShippingProvider {
  async quote(postalCode: string, subtotal: number) {
    return (await loadMethods()).flatMap((method) => {
      const pickup = isPickup(method.name);
      if (!pickup && !postalCode) return [];
      const quote = quoteMethod(method, method.rules, pickup ? '' : postalCode, subtotal);
      return quote ? [{ methodCode: method.code, methodName: method.name, carrier: method.carrier, isPickup: pickup, ...quote }] : [];
    });
  }

  async getOffer() {
    const reachable = (await loadMethods()).filter((method) => describeShipping(method, method.rules).length > 0);
    return { offersDelivery: reachable.some(({ name }) => !isPickup(name)), offersPickup: reachable.some(({ name }) => isPickup(name)) };
  }
}

export const shippingProvider: ShippingProvider = new RulesShippingProvider();

type ProductToDeliver = { productType: string | null; hasFreeShipping: boolean };

export async function getProductsToDeliver(ids: number[]): Promise<ProductToDeliver[]> {
  return db.select({ productType: products.productType, hasFreeShipping: products.hasFreeShipping })
    .from(products).where(and(inArray(products.id, ids), eq(products.isVisible, true)));
}

export type Delivery = {
  /** False when everything in the cart is digital. */
  needsDelivery: boolean;
  /** The buyer has to choose one of the quotes. */
  required: boolean;
  offersDelivery: boolean;
  offersPickup: boolean;
  quotes: ShippingQuote[];
};

/**
 * C4-TRACE: how an order can be received and at what price. The checkout shows it and createOrder asks again,
 * so nobody can skip choosing a delivery (`required`) or keep an old price.
 */
export async function getDelivery({ products: items, postalCode, subtotal }: { products: ProductToDeliver[]; postalCode: string; subtotal: number }): Promise<Delivery> {
  const { needsDelivery, isFree } = getCartShipping(items);
  if (!needsDelivery) return { needsDelivery, required: false, offersDelivery: false, offersPickup: false, quotes: [] };
  const offer = await shippingProvider.getOffer();
  const isValidAmount = Number.isFinite(subtotal) && subtotal >= 0;
  const quotes = isValidAmount ? await shippingProvider.quote(isValidPostalCode(postalCode) ? postalCode : '', subtotal) : [];
  return { needsDelivery, required: offer.offersDelivery || offer.offersPickup, ...offer, quotes: isFree ? applyFreeShipping(quotes) : quotes };
}
