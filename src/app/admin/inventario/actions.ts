'use server';

import { db } from '@/lib/db';
import { productImages, products, productVariants, productVariantOptions, productStockMovements, stockMovements, variantOptions } from '@/drizzle/schema';
import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { requirePermission } from '@/lib/auth';
import { LOW_STOCK_THRESHOLD } from '@/lib/products/listing';
import type { InventoryProduct, InventoryVariant, InventoryResult, InventoryStatusFilter } from './types';

const DEFAULT_PAGE = 1;
const PER_PAGE = 20;

/** A problem the admin can fix. Next.js hides thrown messages in production, so it is returned instead. */
class StockError extends Error {}

async function reportStockError<T>(run: () => Promise<T>): Promise<T | { success: false; error: string }> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof StockError) return { success: false, error: error.message };
    throw error;
  }
}

function checkNewStock(newStock: number, current: { stock: number | null; reservedStock: number | null }, expectedStock?: number) {
  const stock = current.stock ?? 0;
  const reserved = current.reservedStock ?? 0;
  if (expectedStock !== undefined && expectedStock !== stock) {
    throw new StockError(`El stock cambió mientras editabas: ahora hay ${stock}. Cerrá esta ventana y volvé a intentarlo.`);
  }
  if (newStock < reserved) {
    throw new StockError(`Hay ${reserved} unidades reservadas por pedidos pendientes: el stock no puede ser menor.`);
  }
  return newStock - stock;
}

function normalizePage(page?: number) {
  if (!page || Number.isNaN(page) || page < 1) return DEFAULT_PAGE;
  return Math.floor(page);
}

function normalizeStatus(status?: string): InventoryStatusFilter {
  return status === 'bajo' || status === 'sin' ? status : 'todos';
}

function statusCondition(status: InventoryStatusFilter) {
  if (status === 'bajo') {
    return sql`coalesce(${products.productType}, 'physical') <> 'digital' and (
      exists (
        select 1 from product_variants pv
        where pv.product_id = ${products.id} and pv.is_visible
          and (coalesce(pv.stock, 0) - coalesce(pv.reserved_stock, 0)) between 1 and ${LOW_STOCK_THRESHOLD}
      ) or (
        not exists (select 1 from product_variants pv where pv.product_id = ${products.id} and pv.is_visible)
        and (coalesce(${products.stock}, 0) - coalesce(${products.reservedStock}, 0)) between 1 and ${LOW_STOCK_THRESHOLD}
      )
    )`;
  }

  if (status === 'sin') {
    return sql`coalesce(${products.productType}, 'physical') <> 'digital' and (
      exists (
        select 1 from product_variants pv
        where pv.product_id = ${products.id} and pv.is_visible
          and (coalesce(pv.stock, 0) - coalesce(pv.reserved_stock, 0)) <= 0
      ) or (
        not exists (select 1 from product_variants pv where pv.product_id = ${products.id} and pv.is_visible)
        and (coalesce(${products.stock}, 0) - coalesce(${products.reservedStock}, 0)) <= 0
      )
    )`;
  }

  return undefined;
}

function buildWhere(search?: string, status?: string) {
  const conditions = [];
  const cleanSearch = search?.trim();
  const normalizedStatus = normalizeStatus(status);

  if (cleanSearch) {
    const term = `%${cleanSearch}%`;
    conditions.push(or(
      ilike(products.name, term),
      ilike(products.sku, term),
      sql`exists (select 1 from product_variants pv where pv.product_id = ${products.id} and pv.is_visible and pv.sku ilike ${term})`,
    ));
  }

  const stockCondition = statusCondition(normalizedStatus);
  if (stockCondition) {
    conditions.push(stockCondition);
  }

  return conditions.length > 0 ? and(...conditions) : undefined;
}

function mapInventoryProducts(
  productRows: Awaited<ReturnType<typeof getProductRows>>,
  imageRows: Awaited<ReturnType<typeof getImageRows>>,
  variantRows: Awaited<ReturnType<typeof getVariantRows>>,
): InventoryProduct[] {
  const imageByProduct = new Map<number, { url: string; alt: string | null }>();
  for (const image of imageRows) {
    if (!imageByProduct.has(image.productId)) {
      imageByProduct.set(image.productId, { url: image.url, alt: image.alt });
    }
  }

  const variantsByProduct = new Map<number, InventoryVariant[]>();
  for (const variant of variantRows) {
    const list = variantsByProduct.get(variant.productId) ?? [];
    list.push({
      id: variant.id,
      name: variant.name,
      stock: variant.stock,
      reservedStock: variant.reservedStock,
      availableStock: variant.availableStock,
      sku: variant.sku,
      isVisible: variant.isVisible,
    });
    variantsByProduct.set(variant.productId, list);
  }

  return productRows.map((product) => {
    const image = imageByProduct.get(product.id);
    return {
      ...product,
      imageUrl: image?.url ?? null,
      imageAlt: image?.alt ?? null,
      variants: variantsByProduct.get(product.id) ?? [],
    };
  });
}

async function getProductRows(whereClause: ReturnType<typeof buildWhere>, perPage: number, offset: number) {
  return db
    .select({
      id: products.id,
      name: products.name,
      slug: products.slug,
      sku: products.sku,
      isVisible: products.isVisible,
      productType: products.productType,
      stock: sql<number | null>`case when coalesce(${products.productType}, 'physical') = 'digital' then null else coalesce(${products.stock}, 0) end`,
      reservedStock: sql<number>`case when coalesce(${products.productType}, 'physical') = 'digital' then 0 else coalesce(${products.reservedStock}, 0) end`,
      availableStock: sql<number | null>`case when coalesce(${products.productType}, 'physical') = 'digital' then null else greatest(0, coalesce(${products.stock}, 0) - coalesce(${products.reservedStock}, 0)) end`,
    })
    .from(products)
    .where(whereClause)
    .orderBy(desc(products.createdAt), asc(products.name))
    .limit(perPage)
    .offset(offset);
}

async function getImageRows(productIds: number[]) {
  if (productIds.length === 0) return [];

  return db
    .select({
      productId: productImages.productId,
      url: productImages.url,
      alt: productImages.alt,
      position: productImages.position,
    })
    .from(productImages)
    .where(inArray(productImages.productId, productIds))
    .orderBy(asc(productImages.position));
}

async function getVariantRows(productIds: number[]) {
  if (productIds.length === 0) return [];

  const variants = await db
    .select({
      id: productVariants.id,
      productId: productVariants.productId,
      name: productVariants.name,
      stock: sql<number>`coalesce(${productVariants.stock}, 0)`,
      reservedStock: sql<number>`coalesce(${productVariants.reservedStock}, 0)`,
      sku: productVariants.sku,
      isVisible: productVariants.isVisible,
    })
    .from(productVariants)
    .innerJoin(products, eq(productVariants.productId, products.id))
    .where(and(
      inArray(productVariants.productId, productIds),
      eq(productVariants.isVisible, true),
      sql`coalesce(${products.productType}, 'physical') <> 'digital'`,
    ))
    .orderBy(asc(productVariants.id));

  if (variants.length === 0) return [];

  const relations = await db
    .select()
    .from(productVariantOptions)
    .where(inArray(productVariantOptions.productVariantId, variants.map((variant) => variant.id)));
  const allOptionIds = Array.from(new Set(relations.map((relation) => relation.variantOptionId)));

  const options = allOptionIds.length
    ? await db
        .select({ id: variantOptions.id, value: variantOptions.value })
        .from(variantOptions)
        .where(inArray(variantOptions.id, allOptionIds))
    : [];

  const optionMap = new Map(options.map((option) => [option.id, option.value]));

  return variants.map((variant) => {
    const optionNames = relations
      .filter((relation) => relation.productVariantId === variant.id)
      .sort((a, b) => a.position - b.position)
      .map((relation) => optionMap.get(relation.variantOptionId) ?? String(relation.variantOptionId))
      .join(' / ');

    const stock = variant.stock ?? 0;
    const reserved = variant.reservedStock ?? 0;

    return {
      id: variant.id,
      productId: variant.productId,
      name: optionNames || variant.name,
      stock,
      reservedStock: reserved,
      availableStock: Math.max(0, stock - reserved),
      sku: variant.sku,
      isVisible: variant.isVisible,
    };
  });
}

async function getStats() {
  const [[variantStats], [productStats]] = await Promise.all([
    db
    .select({
      totalStock: sql<number>`coalesce(sum(coalesce(${productVariants.stock}, 0)), 0)::int`,
      totalAvailable: sql<number>`coalesce(sum(greatest(0, coalesce(${productVariants.stock}, 0) - coalesce(${productVariants.reservedStock}, 0))), 0)::int`,
      lowStock: sql<number>`count(*) filter (where (coalesce(${productVariants.stock}, 0) - coalesce(${productVariants.reservedStock}, 0)) between 1 and ${LOW_STOCK_THRESHOLD})::int`,
      outOfStock: sql<number>`count(*) filter (where (coalesce(${productVariants.stock}, 0) - coalesce(${productVariants.reservedStock}, 0)) <= 0)::int`,
    })
    .from(productVariants)
    .innerJoin(products, eq(productVariants.productId, products.id))
    .where(and(eq(productVariants.isVisible, true), sql`coalesce(${products.productType}, 'physical') <> 'digital'`)),
    db
      .select({
        totalStock: sql<number>`coalesce(sum(coalesce(${products.stock}, 0)), 0)::int`,
        totalAvailable: sql<number>`coalesce(sum(greatest(0, coalesce(${products.stock}, 0) - coalesce(${products.reservedStock}, 0))), 0)::int`,
        lowStock: sql<number>`count(*) filter (where (coalesce(${products.stock}, 0) - coalesce(${products.reservedStock}, 0)) between 1 and ${LOW_STOCK_THRESHOLD})::int`,
        outOfStock: sql<number>`count(*) filter (where (coalesce(${products.stock}, 0) - coalesce(${products.reservedStock}, 0)) <= 0)::int`,
      })
      .from(products)
      .where(and(
        sql`coalesce(${products.productType}, 'physical') <> 'digital'`,
        sql`not exists (select 1 from product_variants pv where pv.product_id = ${products.id} and pv.is_visible)`,
      )),
  ]);

  return {
    totalStock: (variantStats?.totalStock ?? 0) + (productStats?.totalStock ?? 0),
    totalAvailable: (variantStats?.totalAvailable ?? 0) + (productStats?.totalAvailable ?? 0),
    lowStock: (variantStats?.lowStock ?? 0) + (productStats?.lowStock ?? 0),
    outOfStock: (variantStats?.outOfStock ?? 0) + (productStats?.outOfStock ?? 0),
  };
}

export async function getInventoryProducts(options: {
  page?: number;
  search?: string;
  status?: InventoryStatusFilter;
} = {}): Promise<InventoryResult> {
  await requirePermission('stock');
  const page = normalizePage(options.page);
  const perPage = PER_PAGE;
  const offset = (page - 1) * perPage;
  const whereClause = buildWhere(options.search, options.status);

  const [productRows, countRow, stats] = await Promise.all([
    getProductRows(whereClause, perPage, offset),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(products)
      .where(whereClause)
      .then((rows) => rows[0]),
    getStats(),
  ]);

  const productIds = productRows.map((product) => product.id);
  const [imageRows, variantRows] = await Promise.all([
    getImageRows(productIds),
    getVariantRows(productIds),
  ]);

  const total = countRow?.count ?? 0;

  return {
    products: mapInventoryProducts(productRows, imageRows, variantRows),
    total,
    page,
    perPage,
    totalPages: Math.max(1, Math.ceil(total / perPage)),
    stats,
  };
}

/** `expectedStock` is the amount the admin saw: it prevents overwriting a sale made meanwhile. */
export async function updateVariantStock(variantId: number, newStock: number, expectedStock?: number) {
  const admin = await requirePermission('stock');
  return reportStockError(() => saveVariantStock(admin.userId, variantId, newStock, expectedStock));
}

async function saveVariantStock(userId: unknown, variantId: number, newStock: number, expectedStock?: number) {
  if (!Number.isInteger(variantId) || variantId <= 0) {
    throw new StockError('Variante inválida');
  }

  if (!Number.isInteger(newStock) || newStock < 0) {
    throw new StockError('El stock debe ser un número entero mayor o igual a 0');
  }

  const [movement] = await db.transaction(async (tx) => {
    // The reservation checkout updates this same row atomically. Locking it
    // first makes the reserved-stock validation and movement snapshot current.
    const [variant] = await tx
      .select({ id: productVariants.id, stock: productVariants.stock, reservedStock: productVariants.reservedStock, productId: productVariants.productId })
      .from(productVariants)
      .where(eq(productVariants.id, variantId))
      .for('update')
      .limit(1);

    if (!variant) throw new StockError('Variante no encontrada');

    const [product] = await tx
      .select({ productType: products.productType })
      .from(products)
      .where(eq(products.id, variant.productId))
      .limit(1);
    if (!product || product.productType === 'digital') throw new StockError('Variante no encontrada');

    const quantity = checkNewStock(newStock, variant, expectedStock);
    if (quantity === 0) return [];

    await tx.update(productVariants).set({ stock: newStock }).where(eq(productVariants.id, variantId));
    return tx.insert(stockMovements).values({
      variantId,
      movementType: 'ajuste',
      quantity,
      stockAfter: newStock,
      createdBy: Number.isSafeInteger(Number(userId)) && Number(userId) > 0 ? Number(userId) : null,
    }).returning();
  });

  if (!movement) return { success: true as const, movement: null, unchanged: true };

  revalidatePath('/admin/inventario');
  revalidatePath('/admin/productos');
  revalidatePath('/');
  revalidatePath('/productos');
  revalidatePath('/productos/[slug]', 'page');

  return {
    success: true as const,
    movement: movement
      ? {
          ...movement,
          createdAt: movement.createdAt?.toISOString() ?? null,
        }
      : null,
    unchanged: false,
  };
}

export async function updateProductStock(productId: number, newStock: number, expectedStock?: number) {
  const admin = await requirePermission('stock');
  return reportStockError(() => saveProductStock(admin.userId, productId, newStock, expectedStock));
}

async function saveProductStock(userId: unknown, productId: number, newStock: number, expectedStock?: number) {
  if (!Number.isInteger(productId) || productId <= 0) throw new StockError('Producto inválido');
  if (!Number.isInteger(newStock) || newStock < 0) {
    throw new StockError('El stock debe ser un número entero mayor o igual a 0');
  }

  const [movement] = await db.transaction(async (tx) => {
    const [product] = await tx
      .select({ id: products.id, stock: products.stock, reservedStock: products.reservedStock, productType: products.productType })
      .from(products)
      .where(eq(products.id, productId))
      .for('update')
      .limit(1);
    if (!product || product.productType === 'digital') throw new StockError('Producto físico no encontrado');

    const [variant] = await tx.select({ id: productVariants.id }).from(productVariants).where(and(eq(productVariants.productId, productId), eq(productVariants.isVisible, true))).limit(1);
    if (variant) throw new StockError('Este producto controla stock por variante');

    const quantity = checkNewStock(newStock, product, expectedStock);
    if (quantity === 0) return [];

    await tx.update(products).set({ stock: newStock }).where(eq(products.id, productId));
    return tx.insert(productStockMovements).values({
      productId,
      movementType: 'ajuste',
      quantity,
      stockAfter: newStock,
      createdBy: Number.isSafeInteger(Number(userId)) && Number(userId) > 0 ? Number(userId) : null,
    }).returning();
  });

  if (!movement) return { success: true as const, movement: null, unchanged: true };

  revalidatePath('/admin/inventario');
  revalidatePath('/admin/productos');
  revalidatePath(`/admin/productos/${productId}`);
  revalidatePath('/');
  revalidatePath('/productos');
  revalidatePath('/productos/[slug]', 'page');
  return {
    success: true as const,
    movement: movement ? { ...movement, createdAt: movement.createdAt?.toISOString() ?? null } : null,
    unchanged: false,
  };
}
