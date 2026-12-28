import { centsToPesos, normalizeSimpleProductPrices, pesosToCents } from './pricing';

/** Rules shared by the product form (browser) and saveProduct (server). */
export const MAX_IMAGES = 12;
export const MAX_VARIANTS = 100;
export const MAX_VARIANT_TYPES = 3;
const MAX_CENTS = 2_000_000_000; // PostgreSQL integer limit, rounded down.
const MAX_INTEGER = 2_000_000_000;

export type VariantTypeOption = {
  id: number;
  name: string;
  presentation: string;
  isActive: boolean;
  options: { id: number; value: string; colorHex: string | null; isActive: boolean }[];
};

export type ProductImageData = { id?: number; url: string; alt: string | null };

export type ProductVariantSource = {
  id: number;
  name: string;
  optionIds: number[];
  stock: number;
  reservedStock: number;
  price: number | null;
  priceOffer: number | null;
  imageUrl: string | null;
  isVisible: boolean;
};

type ProductBase = {
  name: string;
  description: string | null;
  price: number | null;
  priceOffer: number | null;
  priceTransfer: number | null;
  stock: number;
  badge: string | null;
  hasFreeShipping: boolean;
  isVisible: boolean;
  productType: string;
  weight: number | null;
  length: number | null;
  width: number | null;
  height: number | null;
  sku: string | null;
  barcode: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  categoryIds: number[];
};

/** A saved product, as read from the database. */
export type ProductSource = ProductBase & {
  id: number;
  slug: string;
  reservedStock: number;
  images: (ProductImageData & { id: number })[];
  variants: ProductVariantSource[];
};

/** What the browser sends to be saved. Amounts are cents. */
export type ProductInput = ProductBase & {
  slug: string | null;
  expectedStock: number;
  images: ProductImageData[];
  variants: {
    id?: number;
    optionIds: number[];
    name: string;
    stock: number;
    price: number | null;
    priceOffer: number | null;
    imageUrl: string | null;
  }[];
};

export type VariantRow = {
  key: string;
  id?: number;
  optionIds: number[];
  name: string;
  stock: string;
  reservedStock: number;
  price: string;
  priceOffer: string;
  imageUrl: string;
  wasVisible?: boolean;
};

export type ProductFormState = {
  name: string;
  slug: string;
  description: string;
  price: string;
  priceOffer: string;
  priceTransfer: string;
  stock: string;
  expectedStock: number;
  badge: string;
  hasFreeShipping: boolean;
  isVisible: boolean;
  productType: string;
  weight: string;
  length: string;
  width: string;
  height: string;
  sku: string;
  barcode: string;
  seoTitle: string;
  seoDescription: string;
  categoryIds: number[];
  images: ProductImageData[];
  selection: { typeId: number; optionIds: number[] }[];
  /** Data of every known combination, kept even while it is not shown. */
  rows: Record<string, VariantRow>;
  /** Combinations the merchant does not sell. */
  excluded: string[];
  /** Variants that do not match the selected properties, such as those without options. */
  extras: VariantRow[];
};

export type FormErrors = Record<string, string>;

const pesos = (cents: number | null) => (cents == null ? '' : String(centsToPesos(cents)));
const text = (value: string | number | null) => (value == null ? '' : String(value));
const number = (value: string) => (value.trim() === '' ? null : Number(value));

export const variantKey = (optionIds: number[]) => [...optionIds].sort((a, b) => a - b).join('-');

function getCombinations(selection: ProductFormState['selection']): number[][] {
  const groups = selection.map((item) => item.optionIds).filter((ids) => ids.length > 0);
  if (groups.length === 0) return [];
  return groups.reduce<number[][]>((combos, ids) => combos.flatMap((combo) => ids.map((id) => [...combo, id])), [[]]);
}

export const countCombinations = (selection: ProductFormState['selection']) => getCombinations(selection).length;

export function createFormState(product: ProductSource | null, types: VariantTypeOption[]): ProductFormState {
  const typeByOption = new Map(types.flatMap((type) => type.options.map((option) => [option.id, type.id] as const)));
  const variants = [...(product?.variants ?? [])].sort((a, b) => Number(b.isVisible) - Number(a.isVisible) || a.id - b.id);
  const visible = variants.filter((variant) => variant.isVisible);

  const selected = new Map<number, number[]>();
  for (const optionId of visible.flatMap((variant) => variant.optionIds)) {
    const typeId = typeByOption.get(optionId);
    if (typeId == null) continue;
    const ids = selected.get(typeId) ?? [];
    if (!ids.includes(optionId)) selected.set(typeId, [...ids, optionId]);
  }
  const selection = [...selected].map(([typeId, optionIds]) => ({ typeId, optionIds }));
  const keys = getCombinations(selection).map(variantKey);

  const rows: ProductFormState['rows'] = {};
  const extras: VariantRow[] = [];
  for (const variant of variants) {
    const key = variantKey(variant.optionIds);
    // A variant without its own price sells at the product price, so show that one.
    const price = variant.price ?? product!.price;
    const priceOffer = variant.priceOffer ?? product!.priceOffer;
    const row: VariantRow = {
      key: `${key}`,
      id: variant.id,
      optionIds: variant.optionIds,
      name: variant.name,
      stock: String(variant.stock),
      reservedStock: variant.reservedStock,
      price: pesos(price),
      priceOffer: priceOffer === price ? '' : pesos(priceOffer),
      imageUrl: variant.imageUrl ?? '',
      wasVisible: variant.isVisible,
    };
    if (variant.isVisible && (!keys.includes(key) || rows[key])) extras.push({ ...row, key: `extra-${variant.id}` });
    else if (key && !rows[key]) rows[key] = row;
  }

  return {
    name: product?.name ?? '',
    slug: product?.slug ?? '',
    description: product?.description ?? '',
    price: pesos(product?.price ?? null),
    // An offer equal to the price has no effect; old data may contain it.
    priceOffer: product?.priceOffer === product?.price ? '' : pesos(product?.priceOffer ?? null),
    priceTransfer: pesos(product?.priceTransfer ?? null),
    stock: String(product?.stock ?? 0),
    expectedStock: product?.stock ?? 0,
    badge: product?.badge ?? '',
    hasFreeShipping: product?.hasFreeShipping ?? false,
    isVisible: product?.isVisible ?? true,
    productType: product?.productType === 'digital' ? 'digital' : 'physical',
    weight: text(product?.weight ?? null),
    length: text(product?.length ?? null),
    width: text(product?.width ?? null),
    height: text(product?.height ?? null),
    sku: product?.sku ?? '',
    barcode: product?.barcode ?? '',
    seoTitle: product?.seoTitle ?? '',
    seoDescription: product?.seoDescription ?? '',
    categoryIds: product?.categoryIds ?? [],
    images: product?.images ?? [],
    selection,
    rows,
    excluded: keys.filter((key) => !rows[key]?.wasVisible),
    extras,
  };
}

function optionNames(optionIds: number[], types: VariantTypeOption[]) {
  const options = types.flatMap((type) => type.options);
  return optionIds.map((id) => options.find((option) => option.id === id)?.value ?? String(id)).join(' / ');
}

/** Every combination of the selected options, including the ones not sold. */
export function getAllRows(state: ProductFormState, types: VariantTypeOption[]): VariantRow[] {
  const known = Object.values(state.rows);
  return getCombinations(state.selection).slice(0, MAX_VARIANTS + 1).map((optionIds) => {
    const key = variantKey(optionIds);
    const name = optionNames(optionIds, types);
    const row = state.rows[key];
    if (row) return { ...row, optionIds, name };
    const parent = known
      .filter((candidate) => candidate.optionIds.length > 0 && candidate.optionIds.every((id) => optionIds.includes(id)))
      .sort((a, b) => b.optionIds.length - a.optionIds.length)[0];
    return {
      key,
      optionIds,
      name,
      stock: '0', // Copying stock would count the same units twice.
      reservedStock: 0,
      price: parent?.price ?? state.price,
      priceOffer: parent?.priceOffer ?? '',
      imageUrl: parent?.imageUrl ?? '',
    };
  });
}

export function getVariantRows(state: ProductFormState, types: VariantTypeOption[]): VariantRow[] {
  return [...state.extras, ...getAllRows(state, types).filter((row) => !state.excluded.includes(row.key))];
}

/** Variants on sale today that would stop being sold with the current selection. */
export function getMissingVariants(state: ProductFormState, types: VariantTypeOption[]): VariantRow[] {
  const ids = new Set(getVariantRows(state, types).map((row) => row.id));
  return Object.values(state.rows).filter((row) => row.wasVisible && !ids.has(row.id));
}

export function toProductInput(state: ProductFormState, types: VariantTypeOption[]): ProductInput {
  const rows = getVariantRows(state, types);
  const hasVariants = rows.length > 0;
  const price = hasVariants ? null : pesosToCents(state.price);
  const special = normalizeSimpleProductPrices(price, pesosToCents(state.priceOffer), pesosToCents(state.priceTransfer), false);
  const imageUrls = new Set(state.images.map((image) => image.url));
  const optional = (value: string) => value.trim() || null;

  return {
    name: state.name.trim(),
    slug: optional(state.slug),
    description: optional(state.description),
    price,
    // The product offer wins over variant prices, so it cannot stay behind.
    priceOffer: hasVariants ? null : special.offerPrice || null,
    priceTransfer: hasVariants ? null : special.transferPrice || null,
    stock: state.stock.trim() === '' ? 0 : Number(state.stock),
    expectedStock: state.expectedStock,
    badge: optional(state.badge),
    hasFreeShipping: state.hasFreeShipping,
    isVisible: state.isVisible,
    productType: state.productType,
    weight: number(state.weight) || null,
    length: number(state.length) || null,
    width: number(state.width) || null,
    height: number(state.height) || null,
    sku: optional(state.sku),
    barcode: optional(state.barcode),
    seoTitle: optional(state.seoTitle),
    seoDescription: optional(state.seoDescription),
    categoryIds: state.categoryIds,
    images: state.images.map(({ id, url, alt }) => ({ id, url, alt: alt?.trim() || null })),
    variants: rows.map((row) => ({
      id: row.id,
      optionIds: row.optionIds,
      name: row.name,
      stock: row.stock.trim() === '' ? 0 : Number(row.stock),
      price: pesosToCents(row.price) ?? 0,
      priceOffer: pesosToCents(row.priceOffer) || null,
      imageUrl: imageUrls.has(row.imageUrl) ? row.imageUrl : null,
    })),
  };
}

const isAmount = (value: number) => Number.isInteger(value) && value >= 0;

/** Returns one message per invalid field; an empty object means it can be saved. */
export function validateProductInput(input: ProductInput): FormErrors {
  const errors: FormErrors = {};
  if (!input.name) errors.name = 'Poné un nombre para el producto.';
  else if (input.name.length > 200) errors.name = 'El nombre puede tener hasta 200 caracteres.';
  if (input.slug && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(input.slug)) {
    errors.slug = 'Usá solo minúsculas, números y guiones. Ejemplo: remera-capibara.';
  }
  if (!['physical', 'digital'].includes(input.productType)) errors.productType = 'Elegí un tipo de producto.';

  if (input.variants.length === 0) {
    if (input.price == null) errors.price = 'Ingresá un precio. Con 0 se muestra "Consultar precio".';
    else if (!isAmount(input.price)) errors.price = 'El precio no puede ser negativo.';
    else if (input.price > MAX_CENTS) errors.price = 'El precio es demasiado alto.';
    else {
      if (input.priceOffer != null && (!isAmount(input.priceOffer) || input.priceOffer >= input.price)) {
        errors.priceOffer = 'La oferta tiene que ser menor que el precio.';
      }
      if (input.priceTransfer != null && (!isAmount(input.priceTransfer) || input.priceTransfer > input.price)) {
        errors.priceTransfer = 'El precio por transferencia no puede superar al precio.';
      }
    }
    if (input.productType !== 'digital' && (!isAmount(input.stock) || input.stock > MAX_INTEGER)) {
      errors.stock = 'El stock tiene que ser un número entero, 0 o más.';
    }
  }
  for (const field of ['weight', 'length', 'width', 'height'] as const) {
    const value = input[field];
    if (value != null && (!isAmount(value) || value > MAX_INTEGER)) errors[field] = 'Usá un número entero mayor a 0.';
  }
  if (input.images.length > MAX_IMAGES && input.images.some((image) => image.id == null)) {
    errors.images = `Podés cargar hasta ${MAX_IMAGES} fotos.`;
  }
  if (input.images.some((image) => (image.alt?.length ?? 0) > 250)) errors.images = 'La descripción de cada foto puede tener hasta 250 caracteres.';

  const keys = input.variants.filter((variant) => variant.optionIds.length > 0).map((variant) => variantKey(variant.optionIds));
  if (input.variants.length > MAX_VARIANTS) errors.variants = `Podés tener hasta ${MAX_VARIANTS} variantes por producto.`;
  else if (new Set(keys).size !== keys.length) errors.variants = 'Hay dos variantes con las mismas opciones.';
  input.variants.forEach((variant, index) => {
    const price = variant.price ?? 0;
    if (!isAmount(price) || price > MAX_CENTS) errors[`variants.${index}`] = 'Revisá el precio.';
    else if (variant.priceOffer != null && (!isAmount(variant.priceOffer) || variant.priceOffer >= price)) {
      errors[`variants.${index}`] = 'La oferta tiene que ser menor que el precio.';
    } else if (!isAmount(variant.stock) || variant.stock > MAX_INTEGER) {
      errors[`variants.${index}`] = 'El stock tiene que ser un número entero, 0 o más.';
    }
  });
  return errors;
}
