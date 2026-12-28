import { expect, it } from 'vitest';
import { drizzle } from 'drizzle-orm/postgres-js';
import { products } from '@/drizzle/schema';
import { hasVisibleVariants } from './has-variants';

it('compares variants with the product, not with their own id', () => {
  const { sql } = drizzle.mock().select({ hasVariants: hasVisibleVariants }).from(products).toSQL();
  expect(sql).toContain('pv.product_id = "products"."id"');
});
