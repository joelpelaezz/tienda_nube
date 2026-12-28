import { sql } from 'drizzle-orm';
import { products } from '@/drizzle/schema';

/**
 * True when a product has variants on sale. For queries on `products`.
 * C4-TRACE: `${products.id}` inside a select becomes a bare "id", which here would mean the variant's own id.
 */
export const hasVisibleVariants = sql<boolean>`exists (select 1 from product_variants pv where pv.product_id = ${products}."id" and pv.is_visible)`;
