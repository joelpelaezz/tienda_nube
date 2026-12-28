import 'server-only';
import { asc, desc, eq, inArray } from 'drizzle-orm';
import { db } from '@/lib/db';
import { productCategories, productImages, productVariants, products } from '@/drizzle/schema';
import type { ListingProduct, ListingVariant } from './listing';

/**
 * Every product, newest first, without photos. The whole catalog is read so that
 * filters, counts and sorting use the same rules as the rows; it is small enough
 * for a single store. Move the rules to SQL if it reaches several thousand products.
 */
export async function loadListing(): Promise<Array<ListingProduct & { slug: string; badge: string | null }>> {
  const [productRows, variantRows, categoryRows] = await Promise.all([
    db.select({
      id: products.id, name: products.name, slug: products.slug, sku: products.sku, badge: products.badge,
      price: products.price, priceOffer: products.priceOffer, priceTransfer: products.priceTransfer,
      isVisible: products.isVisible, productType: products.productType, stock: products.stock, reservedStock: products.reservedStock,
    }).from(products).orderBy(desc(products.createdAt), desc(products.id)),
    db.select({
      id: productVariants.id, productId: productVariants.productId, name: productVariants.name, sku: productVariants.sku,
      price: productVariants.price, priceOffer: productVariants.priceOffer, stock: productVariants.stock, reservedStock: productVariants.reservedStock,
    }).from(productVariants).where(eq(productVariants.isVisible, true)).orderBy(asc(productVariants.id)),
    db.select().from(productCategories),
  ]);

  const variants = new Map<number, ListingVariant[]>();
  for (const { productId, ...variant } of variantRows) {
    variants.set(productId, [...(variants.get(productId) ?? []), { ...variant, stock: variant.stock ?? 0 }]);
  }
  const categoryIds = new Map<number, number[]>();
  for (const row of categoryRows) categoryIds.set(row.productId, [...(categoryIds.get(row.productId) ?? []), row.categoryId]);

  return productRows.map((product) => ({
    ...product,
    isVisible: product.isVisible ?? false,
    variants: variants.get(product.id) ?? [],
    categoryIds: categoryIds.get(product.id) ?? [],
  }));
}

/** Main photo of each product. */
export async function loadMainImages(productIds: number[]): Promise<Map<number, string>> {
  if (productIds.length === 0) return new Map();
  const rows = await db.selectDistinctOn([productImages.productId], { productId: productImages.productId, url: productImages.url })
    .from(productImages)
    .where(inArray(productImages.productId, productIds))
    .orderBy(productImages.productId, asc(productImages.position), asc(productImages.id));
  return new Map(rows.map((row) => [row.productId, row.url]));
}
