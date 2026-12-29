'use server';

import { db } from '@/lib/db';
import { products, productImages, productVariants, productVariantOptions, productStockMovements, stockMovements, variantOptions, productCategories, orderItems } from '@/drizzle/schema';
import { eq, inArray, and, like } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { isUploadedImageUrl, validateImageUrl } from '@/lib/image-validation';
import { getDiscountPercent } from '@/lib/products/pricing';
import { adjustProductPrices, type PriceAdjustment } from '@/lib/products/listing';
import { type FormErrors, type ProductInput, type ProductSource, validateProductInput } from '@/lib/products/product-form';
import { loadProductForm } from '@/lib/products/product-form-data';
import { slugify } from '@/lib/slug';
import { requirePermission } from '@/lib/auth';

export type SaveProductResult =
  | { ok: true; product: ProductSource }
  | { ok: false; errors: FormErrors };

/** Rolls back the transaction and reports the problem next to its field. */
class FieldError extends Error {
  constructor(readonly field: string, message: string) {
    super(message);
  }
}

async function findFreeSlug(tx: Pick<typeof db, 'select'>, name: string) {
  const base = slugify(name) || 'producto';
  const rows = await tx.select({ slug: products.slug }).from(products).where(like(products.slug, `${base}%`));
  const taken = new Set(rows.map((row) => row.slug));
  let slug = base;
  for (let suffix = 1; taken.has(slug); suffix++) slug = `${base}-${suffix}`;
  return slug;
}

/**
 * Creates (productId null) or updates a product with its photos, categories
 * and variants. Everything is saved in one transaction, or nothing is.
 * Problems are returned because Next.js hides thrown messages in production.
 */
export async function saveProduct(productId: number | null, input: ProductInput): Promise<SaveProductResult> {
  // C4-TRACE: admin-only mutation; the browser validation is only UX.
  const admin = await requirePermission('catalog');
  const errors = validateProductInput(input);
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const createdBy = Number.isSafeInteger(Number(admin.userId)) && Number(admin.userId) > 0 ? Number(admin.userId) : null;
  const hasVariants = input.variants.length > 0;
  const tracksStock = input.productType !== 'digital';
  let previousSlug: string | null = null;
  let savedId: number;

  try {
    savedId = await db.transaction(async (tx) => {
      const values = {
        name: input.name,
        description: input.description,
        price: hasVariants ? null : input.price,
        priceOffer: hasVariants ? null : input.priceOffer,
        priceTransfer: hasVariants ? null : input.priceTransfer,
        discount: hasVariants ? null : getDiscountPercent(input.price, input.priceOffer)?.toString() ?? null,
        badge: input.badge,
        hasFreeShipping: input.hasFreeShipping,
        isVisible: input.isVisible,
        productType: input.productType,
        weight: input.weight,
        length: input.length,
        width: input.width,
        height: input.height,
        sku: input.sku,
        barcode: input.barcode,
        seoTitle: input.seoTitle,
        seoDescription: input.seoDescription,
      };

      let id: number;
      if (productId === null) {
        const stock = hasVariants || !tracksStock ? 0 : input.stock;
        const slug = input.slug ?? await findFreeSlug(tx, input.name);
        const [created] = await tx.insert(products).values({ ...values, slug, stock }).returning({ id: products.id });
        id = created.id;
        if (stock > 0) {
          await tx.insert(productStockMovements).values({ productId: id, movementType: 'creacion', quantity: stock, stockAfter: stock, createdBy });
        }
      } else {
        id = productId;
        // C4-TRACE: checkout reserves stock on this same row, so lock it before comparing.
        const [current] = await tx.select().from(products).where(eq(products.id, id)).for('update').limit(1);
        if (!current) throw new FieldError('form', 'Este producto ya no existe.');
        previousSlug = current.slug;
        // The URL never changes on its own: a new name must not break shared links.
        await tx.update(products).set({ ...values, slug: input.slug ?? current.slug }).where(eq(products.id, id));

        if (!hasVariants && tracksStock && input.stock !== input.expectedStock) {
          if (current.stock !== input.expectedStock) {
            throw new FieldError('stock', `El stock cambió mientras editabas: ahora hay ${current.stock}. Recargá la página para corregirlo.`);
          }
          if (input.stock < current.reservedStock) {
            throw new FieldError('stock', `Hay ${current.reservedStock} unidades reservadas por pedidos: el stock no puede ser menor.`);
          }
          await tx.update(products).set({ stock: input.stock }).where(eq(products.id, id));
          await tx.insert(productStockMovements).values({
            productId: id, movementType: 'ajuste', quantity: input.stock - current.stock, stockAfter: input.stock, createdBy,
          });
        }
      }

      await tx.delete(productCategories).where(eq(productCategories.productId, id));
      const categoryIds = [...new Set(input.categoryIds)];
      if (categoryIds.length > 0) {
        await tx.insert(productCategories).values(categoryIds.map((categoryId) => ({ productId: id, categoryId })));
      }

      await saveImages(tx, id, input.images);
      await saveVariants(tx, id, input, tracksStock, createdBy);
      return id;
    });
  } catch (error) {
    if (error instanceof FieldError) return { ok: false, errors: { [error.field]: error.message } };
    const cause = (error as { cause?: { code?: string; constraint_name?: string } })?.cause;
    if (cause?.code === '23505' && cause.constraint_name?.includes('slug')) {
      return { ok: false, errors: { slug: 'Ya hay otro producto con esa dirección. Probá con otra.' } };
    }
    if (cause?.code === '23503') {
      return { ok: false, errors: { form: 'Una categoría u opción elegida ya no existe. Recargá la página y revisá la selección.' } };
    }
    console.error('Error saving product:', error);
    return { ok: false, errors: { form: 'No pudimos guardar el producto. Tus datos siguen acá: probá de nuevo.' } };
  }

  revalidatePath('/admin/productos');
  revalidatePath('/admin/inventario');
  revalidatePath('/');
  revalidatePath('/productos');
  revalidatePath('/productos/[slug]', 'page');
  const product = await loadProductForm(savedId);
  if (!product) return { ok: false, errors: { form: 'Este producto ya no existe.' } };
  if (previousSlug && previousSlug !== product.slug) revalidatePath(`/productos/${previousSlug}`);
  return { ok: true, product };
}

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function saveImages(tx: Transaction, productId: number, images: ProductInput['images']) {
  const current = await tx.select({ id: productImages.id }).from(productImages).where(eq(productImages.productId, productId));
  const currentIds = new Set(current.map((image) => image.id));
  const keptIds = images.flatMap((image) => (image.id == null ? [] : [image.id]));
  if (new Set(keptIds).size !== keptIds.length || keptIds.some((id) => !currentIds.has(id))) {
    throw new FieldError('images', 'Las fotos cambiaron en otra ventana. Recargá la página.');
  }

  const removedIds = [...currentIds].filter((id) => !keptIds.includes(id));
  if (removedIds.length > 0) await tx.delete(productImages).where(inArray(productImages.id, removedIds));
  for (const [position, image] of images.entries()) {
    if (image.id != null) {
      await tx.update(productImages).set({ alt: image.alt, position }).where(eq(productImages.id, image.id));
      continue;
    }
    const uploaded = isUploadedImageUrl(image.url);
    if (!uploaded) {
      const validation = validateImageUrl(image.url);
      if (!validation.valid) throw new FieldError('images', validation.reason ?? 'Una foto tiene una dirección no permitida.');
    }
    await tx.insert(productImages).values({ productId, url: image.url, alt: image.alt, position, src: uploaded ? 'file' : 'url' });
  }
}

async function saveVariants(tx: Transaction, productId: number, input: ProductInput, tracksStock: boolean, createdBy: number | null) {
  const current = await tx.select({ id: productVariants.id }).from(productVariants).where(eq(productVariants.productId, productId));
  const currentIds = new Set(current.map((variant) => variant.id));
  const keptIds = input.variants.flatMap((variant) => (variant.id == null ? [] : [variant.id]));
  if (new Set(keptIds).size !== keptIds.length || keptIds.some((id) => !currentIds.has(id))) {
    throw new FieldError('variants', 'Las variantes cambiaron en otra ventana. Recargá la página.');
  }
  // Hidden instead of deleted: orders, reservations and stock history point to them.
  const removedIds = [...currentIds].filter((id) => !keptIds.includes(id));
  if (removedIds.length > 0) await tx.update(productVariants).set({ isVisible: false }).where(inArray(productVariants.id, removedIds));
  if (input.variants.length === 0) return;

  const optionIds = [...new Set(input.variants.flatMap((variant) => variant.optionIds))];
  const options = optionIds.length > 0
    ? await tx.select({ id: variantOptions.id, value: variantOptions.value, variantTypeId: variantOptions.variantTypeId }).from(variantOptions).where(inArray(variantOptions.id, optionIds))
    : [];
  const optionById = new Map(options.map((option) => [option.id, option]));
  if (optionById.size !== optionIds.length) throw new FieldError('variants', 'Una opción elegida ya no existe. Recargá la página.');
  const allowedImages = new Set(input.images.map((image) => image.url));

  for (const variant of input.variants) {
    const values = {
      price: variant.price ?? 0,
      priceOffer: variant.priceOffer,
      imageUrl: variant.imageUrl && allowedImages.has(variant.imageUrl) ? variant.imageUrl : null,
      isVisible: true,
      ...(variant.optionIds.length > 0 && {
        name: variant.optionIds.map((id) => optionById.get(id)!.value).join(' / '),
        variantTypeId: optionById.get(variant.optionIds[0])!.variantTypeId,
      }),
    };
    let variantId = variant.id;
    if (variantId != null) {
      // Stock of existing variants is only changed from the inventory module.
      await tx.update(productVariants).set(values).where(eq(productVariants.id, variantId));
      if (variant.optionIds.length > 0) await tx.delete(productVariantOptions).where(eq(productVariantOptions.productVariantId, variantId));
    } else {
      const stock = tracksStock ? variant.stock : 0;
      const [created] = await tx.insert(productVariants).values({ name: variant.name, ...values, productId, stock }).returning({ id: productVariants.id });
      variantId = created.id;
      if (stock > 0) {
        await tx.insert(stockMovements).values({ variantId, movementType: 'creacion', quantity: stock, stockAfter: stock, createdBy });
      }
    }
    if (variant.optionIds.length > 0) {
      await tx.insert(productVariantOptions).values(variant.optionIds.map((variantOptionId, position) => ({ productVariantId: variantId!, variantOptionId, position })));
    }
  }
}

export type BulkProductAction =
  | { type: 'visibility'; isVisible: boolean }
  | { type: 'category'; mode: 'add' | 'replace' | 'remove'; categoryId: number }
  | { type: 'badge'; badge: string | null }
  | { type: 'price'; adjustment: PriceAdjustment }
  | { type: 'delete' };

export type BulkUpdateResult =
  | { ok: true; deletedIds: number[]; blockedIds: number[] }
  | { ok: false; error: string };

/** A problem the admin can fix: rolls back everything and is returned, not thrown. */
class BulkError extends Error {}

export async function bulkUpdateProducts(productIds: number[], action: BulkProductAction): Promise<BulkUpdateResult> {
  // C4-TRACE: deleting cannot be undone, so it needs its own permission.
  await requirePermission(action.type === 'delete' ? 'catalog.delete' : 'catalog');

  const ids = Array.from(new Set(productIds.filter((id) => Number.isInteger(id) && id > 0)));
  if (ids.length === 0 || ids.length > 100) return { ok: false, error: 'Seleccioná entre 1 y 100 productos.' };
  let deletionResult: { deletedIds: number[]; blockedIds: number[] } = { deletedIds: [], blockedIds: [] };

  try {
    await db.transaction(async (tx) => {
      if (action.type === 'delete') {
        const selectedVariants = await tx
          .select({ id: productVariants.id, productId: productVariants.productId })
          .from(productVariants)
          .where(inArray(productVariants.productId, ids));
        const variantIds = selectedVariants.map((variant) => variant.id);
        const variantProductIds = new Map(selectedVariants.map((variant) => [variant.id, variant.productId]));
        const usedProductIds = new Set<number>();

        const directOrderItems = await tx
          .select({ productId: orderItems.productId })
          .from(orderItems)
          .where(inArray(orderItems.productId, ids));
        directOrderItems.forEach((item) => {
          if (item.productId != null) usedProductIds.add(item.productId);
        });

        if (variantIds.length > 0) {
          const variantOrderItems = await tx
            .select({ variantId: orderItems.variantId })
            .from(orderItems)
            .where(inArray(orderItems.variantId, variantIds));
          variantOrderItems.forEach((item) => {
            const productId = item.variantId == null ? undefined : variantProductIds.get(item.variantId);
            if (productId != null) usedProductIds.add(productId);
          });
        }

        const deletableIds = ids.filter((id) => !usedProductIds.has(id));
        deletionResult = { deletedIds: deletableIds, blockedIds: ids.filter((id) => usedProductIds.has(id)) };
        if (deletableIds.length > 0) {
          const deletableVariants = selectedVariants.filter((variant) => deletableIds.includes(variant.productId));
          const deletableVariantIds = deletableVariants.map((variant) => variant.id);
          if (deletableVariantIds.length > 0) {
            await tx.delete(productVariantOptions).where(inArray(productVariantOptions.productVariantId, deletableVariantIds));
            await tx.delete(productVariants).where(inArray(productVariants.id, deletableVariantIds));
          }
          await tx.delete(productImages).where(inArray(productImages.productId, deletableIds));
          await tx.delete(productCategories).where(inArray(productCategories.productId, deletableIds));
          await tx.delete(products).where(inArray(products.id, deletableIds));
        }
        return;
      }

      if (action.type === 'visibility') {
        await tx.update(products).set({ isVisible: action.isVisible }).where(inArray(products.id, ids));
        return;
      }

      if (action.type === 'badge') {
        await tx.update(products).set({ badge: action.badge?.trim() || null }).where(inArray(products.id, ids));
        return;
      }

      if (action.type === 'category') {
        if (!Number.isInteger(action.categoryId) || action.categoryId <= 0) throw new BulkError('Elegí una categoría.');
        if (action.mode === 'replace') {
          await tx.delete(productCategories).where(inArray(productCategories.productId, ids));
        }
        if (action.mode === 'remove') {
          await tx.delete(productCategories).where(and(
            inArray(productCategories.productId, ids),
            eq(productCategories.categoryId, action.categoryId),
          ));
          return;
        }
        await tx.insert(productCategories).values(ids.map((productId) => ({ productId, categoryId: action.categoryId }))).onConflictDoNothing();
        return;
      }

      await adjustPrices(tx, ids, action.adjustment);
    });
  } catch (error) {
    if (error instanceof BulkError) return { ok: false, error: error.message };
    console.error('Error updating products:', error);
    return { ok: false, error: 'No pudimos aplicar el cambio y no se modificó ningún producto. Probá de nuevo.' };
  }

  revalidatePath('/admin/productos');
  revalidatePath('/admin/inventario');
  revalidatePath('/');
  revalidatePath('/productos');
  revalidatePath('/productos/[slug]', 'page');
  return { ok: true, ...deletionResult };
}

async function adjustPrices(tx: Transaction, ids: number[], adjustment: PriceAdjustment) {
  if (!Number.isFinite(adjustment.value) || adjustment.value <= 0) throw new BulkError('Escribí un valor mayor que cero.');
  if (!Number.isInteger(adjustment.rounding) || adjustment.rounding < 1) throw new BulkError('Elegí un redondeo válido.');

  // C4-TRACE: lock before reading, so two adjustments at once cannot lose one of them.
  const productRows = await tx.select({ id: products.id, name: products.name, price: products.price, priceOffer: products.priceOffer, priceTransfer: products.priceTransfer })
    .from(products).where(inArray(products.id, ids)).orderBy(products.id).for('update');
  const variantRows = await tx.select({ id: productVariants.id, productId: productVariants.productId, name: productVariants.name, price: productVariants.price, priceOffer: productVariants.priceOffer })
    .from(productVariants).where(and(inArray(productVariants.productId, ids), eq(productVariants.isVisible, true))).orderBy(productVariants.id).for('update');

  for (const row of productRows) {
    const variants = variantRows.filter((variant) => variant.productId === row.id);
    const result = adjustProductPrices({ ...row, variants }, adjustment);
    if (!result.ok) throw new BulkError(`${result.error} No se cambió ningún precio.`);
    if (!result.changed) continue;
    const { price, priceOffer, priceTransfer } = result.product;
    await tx.update(products)
      .set({ price, priceOffer, priceTransfer, discount: getDiscountPercent(price, priceOffer)?.toString() ?? null })
      .where(eq(products.id, row.id));
    for (const variant of result.product.variants) {
      await tx.update(productVariants).set({ price: variant.price, priceOffer: variant.priceOffer }).where(eq(productVariants.id, variant.id));
    }
  }
}
