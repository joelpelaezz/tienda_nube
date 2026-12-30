import { asc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { shippingMethods, shippingRules } from '@/drizzle/schema';
import { isValidPostalCode, normalizePostalCode, quoteMethod } from '@/lib/shipping-rules';

export type ShippingQuote = {
  methodCode: string;
  methodName: string;
  carrier: string;
  cost: number;
  estimatedDays: string | null;
  ruleName: string | null;
};

export { isValidPostalCode, normalizePostalCode };

export interface ShippingProvider {
  quote(postalCode: string, subtotal: number): Promise<ShippingQuote[]>;
}

class RulesShippingProvider implements ShippingProvider {
  async quote(postalCode: string, subtotal: number) {
    const methods = await db
      .select()
      .from(shippingMethods)
      .where(eq(shippingMethods.isActive, true))
      .orderBy(asc(shippingMethods.position), asc(shippingMethods.id));
    const rules = await db
      .select()
      .from(shippingRules)
      .orderBy(asc(shippingRules.position), asc(shippingRules.id));

    return methods.flatMap((method) => {
      const quote = quoteMethod(method, rules.filter((rule) => rule.shippingMethodId === method.id), postalCode, subtotal);
      return quote ? [{ methodCode: method.code, methodName: method.name, carrier: method.carrier, ...quote }] : [];
    });
  }
}

export const shippingProvider: ShippingProvider = new RulesShippingProvider();

export async function getShippingQuotes(postalCode: string, subtotal: number) {
  if (!isValidPostalCode(postalCode) || !Number.isFinite(subtotal) || subtotal < 0) return [];
  return shippingProvider.quote(postalCode, subtotal);
}
