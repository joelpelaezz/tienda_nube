import 'server-only';
import { asc, eq, inArray } from 'drizzle-orm';
import { db } from '@/lib/db';
import { productCategories, productImages, productVariantOptions, productVariants, products, variantOptions, variantTypes } from '@/drizzle/schema';
import type { ProductSource, VariantTypeOption } from './product-form';

// Callers must check admin access first.

export async function loadProductForm(productId: number): Promise<ProductSource | null> {
  const [[product], images, variants, categoryRows] = await Promise.all([
    db.select().from(products).where(eq(products.id, productId)),
    db.select().from(productImages).where(eq(productImages.productId, productId)).orderBy(asc(productImages.position), asc(productImages.id)),
    db.select().from(productVariants).where(eq(productVariants.productId, productId)).orderBy(asc(productVariants.id)),
    db.select({ categoryId: productCategories.categoryId }).from(productCategories).where(eq(productCategories.productId, productId)),
  ]);
  if (!product) return null;
  const relations = variants.length > 0
    ? await db.select().from(productVariantOptions)
        .where(inArray(productVariantOptions.productVariantId, variants.map((variant) => variant.id)))
        .orderBy(asc(productVariantOptions.position))
    : [];

  return {
    ...product,
    isVisible: product.isVisible ?? true,
    productType: product.productType ?? 'physical',
    categoryIds: categoryRows.map((row) => row.categoryId),
    images: images.map(({ id, url, alt }) => ({ id, url, alt })),
    variants: variants.map((variant) => ({
      id: variant.id,
      name: variant.name,
      optionIds: relations.filter((row) => row.productVariantId === variant.id).map((row) => row.variantOptionId),
      stock: variant.stock ?? 0,
      reservedStock: variant.reservedStock,
      price: variant.price,
      priceOffer: variant.priceOffer,
      imageUrl: variant.imageUrl,
      isVisible: variant.isVisible ?? true,
    })),
  };
}

/** Includes archived properties, because existing products may still use them. */
export async function loadVariantTypes(): Promise<VariantTypeOption[]> {
  const [types, options] = await Promise.all([
    db.select().from(variantTypes).orderBy(asc(variantTypes.position), asc(variantTypes.id)),
    db.select().from(variantOptions).orderBy(asc(variantOptions.position), asc(variantOptions.id)),
  ]);
  return types.map(({ id, name, presentation, isActive }) => ({
    id, name, presentation, isActive,
    options: options.filter((option) => option.variantTypeId === id).map((option) => ({
      id: option.id, value: option.value, colorHex: option.colorHex, isActive: option.isActive,
    })),
  }));
}
