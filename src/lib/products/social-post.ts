import { getTransferPriceCents } from '@/lib/checkout-totals';
import { getPricePresentation, isSellablePrice } from '@/lib/products/pricing';
import { formatPrice } from '@/lib/utils/format';

/** Texts and measures of the "share" page of a product. The merchant posts them by hand. */
export const SOCIAL_FORMATS = {
  post: { label: 'Publicación', width: 1080, height: 1350, photoHeight: 930 },
  // Networks cover the top and the last part of a story with their own buttons.
  story: { label: 'Historia', width: 1080, height: 1920, photoHeight: 1180 },
} as const;
export type SocialFormat = keyof typeof SOCIAL_FORMATS;

/** `links`: whether a link inside the text can be tapped. */
export const SHARE_NETWORKS = {
  instagram: { label: 'Instagram', formats: ['post', 'story'], links: false },
  facebook: { label: 'Facebook', formats: ['post', 'story'], links: true },
  tiktok: { label: 'TikTok', formats: ['story'], links: false },
} as const satisfies Record<string, { label: string; formats: readonly SocialFormat[]; links: boolean }>;
export type ShareNetwork = keyof typeof SHARE_NETWORKS;

export type SocialPrice = { label: string; before: string | null; transfer: string | null };
export type SocialProduct = {
  name: string;
  description: string;
  categories: string[];
  price: SocialPrice | null;
  url: string;
  site: string;
  storeName: string;
};

type Prices = { price: number | null; priceOffer: number | null };

/** `variants` only holds the visible ones. `transferDiscount` is null when the store does not take transfers. */
export function getSocialPrice(product: Prices & { priceTransfer: number | null; variants: Prices[] }, transferDiscount: number | null): SocialPrice | null {
  const prices = (product.variants.length ? product.variants : [null]).map((variant) => getPricePresentation({
    regularPrice: product.price, offerPrice: product.priceOffer, variantRegularPrice: variant?.price, variantOfferPrice: variant?.priceOffer,
  })).filter(({ finalPrice }) => isSellablePrice(finalPrice));
  if (!prices.length) return null;

  const finals = prices.map(({ finalPrice }) => finalPrice!);
  const min = Math.min(...finals);
  if (min !== Math.max(...finals)) return { label: `Desde ${formatPrice(min)}`, before: null, transfer: null };

  const sameRegular = prices.every(({ regularPrice }) => regularPrice === prices[0].regularPrice);
  const transfer = transferDiscount === null ? min : getTransferPriceCents(min, product.priceTransfer, transferDiscount);
  return {
    label: formatPrice(min),
    before: sameRegular && prices[0].isOnSale ? formatPrice(prices[0].regularPrice) : null,
    transfer: transfer < min ? formatPrice(transfer) : null,
  };
}

export function shorten(text: string, max: number): string {
  const clean = text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max + 1);
  const sentence = Math.max(...['. ', '! ', '? '].map((end) => cut.lastIndexOf(end)));
  if (sentence > 0) return cut.slice(0, sentence + 1);
  const word = cut.lastIndexOf(' ');
  return `${cut.slice(0, word > 0 ? word : max - 1).trim()}…`;
}

export function toHashtag(text: string): string {
  const tag = text.split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((word) => word[0].toUpperCase() + word.slice(1)).join('');
  // Networks ignore tags made only of numbers.
  return /\p{L}/u.test(tag) ? `#${tag}` : '';
}

export function buildSocialText(network: ShareNetwork, product: SocialProduct, showPrice: boolean): string {
  const { price } = product;
  const prices = !showPrice ? '' : !price ? 'Consultanos el precio.' : [
    price.before ? `${price.label} (antes ${price.before})` : price.label,
    price.transfer && `${price.transfer} por transferencia`,
  ].filter(Boolean).join('\n');
  const tags = [...new Set([product.storeName, ...product.categories.slice(0, 3)].map(toHashtag).filter(Boolean))];
  return [
    product.name,
    prices,
    shorten(product.description, 280),
    SHARE_NETWORKS[network].links ? `Conseguilo acá: ${product.url}` : `Conseguilo en ${product.site}`,
    tags.join(' '),
  ].filter(Boolean).join('\n\n');
}

/** Splits a text in lines. What does not fit in the last one ends with "…". */
export function wrapLines(text: string, maxWidth: number, maxLines: number, measure: (text: string) => number): string[] {
  const lines: string[] = [];
  let words = text.trim().split(/\s+/);
  while (words.length && lines.length < maxLines) {
    let count = 1;
    while (count < words.length && measure(words.slice(0, count + 1).join(' ')) <= maxWidth) count++;
    let line = words.slice(0, count).join(' ');
    const rest = words.slice(count);
    if ((rest.length && lines.length === maxLines - 1) || measure(line) > maxWidth) {
      while (line.length > 1 && measure(`${line}…`) > maxWidth) line = line.slice(0, -1).trimEnd();
      return [...lines, `${line.replace(/[\s,;:.-]+$/, '')}…`];
    }
    lines.push(line);
    words = rest;
  }
  return lines;
}

function place(width: number, height: number, areaWidth: number, areaHeight: number, scale: number) {
  const size = { width: width * scale, height: height * scale };
  return { x: (areaWidth - size.width) / 2, y: (areaHeight - size.height) / 2, ...size };
}

export const containRect = (width: number, height: number, areaWidth: number, areaHeight: number) =>
  place(width, height, areaWidth, areaHeight, Math.min(areaWidth / width, areaHeight / height));

export const coverRect = (width: number, height: number, areaWidth: number, areaHeight: number) =>
  place(width, height, areaWidth, areaHeight, Math.max(areaWidth / width, areaHeight / height));
