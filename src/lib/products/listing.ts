import { getPricePresentation, isSellablePrice } from './pricing';

export const LOW_STOCK_THRESHOLD = 5;

export interface ListingVariant {
  id: number;
  name: string;
  sku: string | null;
  price: number | null;
  priceOffer: number | null;
  stock: number;
  reservedStock: number;
}

/** What the admin list needs to know about a product. `variants` only holds the visible ones. */
export interface ListingProduct {
  id: number;
  name: string;
  sku: string | null;
  price: number | null;
  priceOffer: number | null;
  priceTransfer: number | null;
  isVisible: boolean;
  productType: string | null;
  stock: number;
  reservedStock: number;
  categoryIds: number[];
  variants: ListingVariant[];
}

export type StockLevel = 'out' | 'low' | 'ok';

export function getStockLevel(available: number): StockLevel {
  if (available <= 0) return 'out';
  return available <= LOW_STOCK_THRESHOLD ? 'low' : 'ok';
}

export const getAvailable = (item: { stock: number; reservedStock: number }) => Math.max(0, item.stock - item.reservedStock);

/** "low" also covers products with some variant that ran out or is about to. */
export function summarizeStock(product: ListingProduct) {
  const units = product.variants.length > 0 ? product.variants : [product];
  const available = units.map(getAvailable);
  const total = available.reduce((sum, value) => sum + value, 0);
  const level: StockLevel | 'untracked' = product.productType === 'digital'
    ? 'untracked'
    : total === 0 ? 'out' : available.some((value) => getStockLevel(value) !== 'ok') ? 'low' : 'ok';
  return {
    available: total,
    reserved: units.reduce((sum, item) => sum + item.reservedStock, 0),
    out: available.filter((value) => value === 0).length,
    level,
  };
}

/** The price the store charges for one variant, or for a simple product. */
export function getListingPrice(product: ListingProduct, variant?: ListingVariant) {
  return getPricePresentation({
    regularPrice: product.price,
    offerPrice: product.priceOffer,
    variantRegularPrice: variant?.price,
    variantOfferPrice: variant?.priceOffer,
  });
}

export function summarizePrice(product: ListingProduct) {
  const prices = product.variants.length > 0
    ? product.variants.map((variant) => getListingPrice(product, variant))
    : [getListingPrice(product)];
  const sellable = prices.filter((price) => isSellablePrice(price.finalPrice));
  const finals = sellable.map((price) => price.finalPrice!);
  const regulars = new Set(sellable.map((price) => price.regularPrice));
  return {
    min: finals.length > 0 ? Math.min(...finals) : null,
    max: finals.length > 0 ? Math.max(...finals) : null,
    /** Only when it is the same for every variant, so it can be shown crossed out. */
    regular: regulars.size === 1 ? [...regulars][0] : null,
    onSale: sellable.some((price) => price.isOnSale),
    missing: prices.length - sellable.length,
  };
}

export const LISTING_VIEWS = [
  { value: 'all', label: 'Todos' },
  { value: 'active', label: 'En la tienda' },
  { value: 'inactive', label: 'Ocultos' },
  { value: 'out', label: 'Sin stock' },
  { value: 'low', label: 'Poco stock' },
  { value: 'no-price', label: 'Sin precio' },
] as const;
export type ListingView = (typeof LISTING_VIEWS)[number]['value'];

function matchesView(product: ListingProduct, view: ListingView) {
  switch (view) {
    case 'active': return product.isVisible;
    case 'inactive': return !product.isVisible;
    case 'out':
    case 'low': return summarizeStock(product).level === view;
    case 'no-price': return summarizePrice(product).missing > 0;
    default: return true;
  }
}

const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function filterProducts<T extends ListingProduct>(
  products: T[],
  { search = '', categoryId, view = 'all' }: { search?: string; categoryId?: number; view?: ListingView },
): T[] {
  const term = normalize(search);
  return products.filter((product) => (
    (!term || [product.name, product.sku, ...product.variants.map((variant) => variant.sku)].some((text) => text && normalize(text).includes(term)))
    && (!categoryId || product.categoryIds.includes(categoryId))
    && matchesView(product, view)
  ));
}

export function countViews(products: ListingProduct[]) {
  return Object.fromEntries(
    LISTING_VIEWS.map(({ value }) => [value, products.filter((product) => matchesView(product, value)).length]),
  ) as Record<ListingView, number>;
}

export const LISTING_SORTS = [
  { value: 'newest', label: 'Más nuevos' },
  { value: 'oldest', label: 'Más antiguos' },
  { value: 'name-asc', label: 'Nombre A-Z' },
  { value: 'name-desc', label: 'Nombre Z-A' },
  { value: 'price-asc', label: 'Menor precio' },
  { value: 'price-desc', label: 'Mayor precio' },
  { value: 'stock-asc', label: 'Menos stock' },
] as const;
export type ListingSort = (typeof LISTING_SORTS)[number]['value'];

/** Expects the products from newest to oldest. */
export function sortProducts<T extends ListingProduct>(products: T[], sort: ListingSort): T[] {
  const byPrice = (direction: 1 | -1) => (a: T, b: T) => {
    const [first, second] = [summarizePrice(a).min, summarizePrice(b).min];
    if (first == null || second == null) return Number(first == null) - Number(second == null);
    return (first - second) * direction;
  };
  const stock = (product: T) => (product.productType === 'digital' ? Infinity : summarizeStock(product).available);
  switch (sort) {
    case 'oldest': return [...products].reverse();
    case 'name-asc': return [...products].sort((a, b) => a.name.localeCompare(b.name, 'es'));
    case 'name-desc': return [...products].sort((a, b) => b.name.localeCompare(a.name, 'es'));
    case 'price-asc': return [...products].sort(byPrice(1));
    case 'price-desc': return [...products].sort(byPrice(-1));
    case 'stock-asc': return [...products].sort((a, b) => (stock(a) === stock(b) ? 0 : stock(a) - stock(b)));
    default: return [...products];
  }
}

export interface PriceAdjustment {
  target: 'all' | 'regular' | 'offer';
  mode: 'percent' | 'fixed';
  direction: 'increase' | 'decrease';
  /** Percentage, or pesos. */
  value: number;
  /** Step in cents. */
  rounding: number;
}

interface Prices {
  price: number | null;
  priceOffer: number | null;
  priceTransfer?: number | null;
}

export type AdjustedProduct<T> = { ok: true; product: T; changed: boolean } | { ok: false; error: string };

/** Used by the preview and by the server, so what is shown is what is saved. */
export function adjustProductPrices<T extends Prices & { name: string; variants: Array<Prices & { name: string }> }>(
  product: T,
  { target, mode, direction, value, rounding }: PriceAdjustment,
): AdjustedProduct<T> {
  const adjust = (current: number | null) => {
    // C4-TRACE: zero means "ask for the price"; a bulk change must not turn it into a real price.
    if (!isSellablePrice(current)) return current;
    const delta = mode === 'percent' ? (current * value) / 100 : value * 100;
    return Math.round((direction === 'increase' ? current + delta : current - delta) / rounding) * rounding;
  };
  let error: string | null = null;
  let changed = false;

  const apply = <P extends Prices>(before: P, name: string): P => {
    const after = { ...before };
    if (target !== 'offer') after.price = adjust(before.price);
    if (target !== 'regular') after.priceOffer = adjust(before.priceOffer);
    if (target === 'all' && before.priceTransfer != null) after.priceTransfer = adjust(before.priceTransfer);

    const amounts: Array<[number | null | undefined, number | null | undefined]> = [
      [before.price, after.price], [before.priceOffer, after.priceOffer], [before.priceTransfer, after.priceTransfer],
    ];
    if (amounts.some(([previous, next]) => isSellablePrice(previous) && !isSellablePrice(next))) {
      error ??= `${name} quedaría en $0 o menos.`;
    }
    // Data that was already inconsistent does not block the rest of the selection.
    const offerIsValid = (prices: Prices) => prices.price == null || prices.priceOffer == null || prices.priceOffer < prices.price;
    const transferIsValid = (prices: Prices) => prices.price == null || prices.priceTransfer == null || prices.priceTransfer <= prices.price;
    if (offerIsValid(before) && !offerIsValid(after)) error ??= `La oferta de ${name} quedaría igual o mayor que su precio.`;
    if (transferIsValid(before) && !transferIsValid(after)) error ??= `El precio por transferencia de ${name} quedaría mayor que su precio.`;
    changed ||= amounts.some(([previous, next]) => previous !== next);
    return after;
  };

  const next = {
    ...apply(product, product.name),
    variants: product.variants.map((variant) => apply(variant, `${product.name} (${variant.name})`)),
  };
  return error ? { ok: false, error } : { ok: true, product: next, changed };
}
