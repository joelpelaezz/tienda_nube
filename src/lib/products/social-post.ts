import { getTransferPriceCents } from '@/lib/checkout-totals';
import { getDiscountPercent, getPricePresentation, isSellablePrice } from '@/lib/products/pricing';
import { formatPrice } from '@/lib/utils/format';

/** Texts and measures of the "share" page of a product. The merchant posts them by hand. */
export const SOCIAL_FORMATS = {
  post: { label: 'Publicación', width: 1080, height: 1350, photoTop: 0, photoBottom: 750, buttonTop: 1192 },
  // Networks cover the top and the last part of a story with their own buttons.
  story: { label: 'Historia', width: 1080, height: 1920, photoTop: 220, photoBottom: 1040, buttonTop: 1482 },
} as const;
export type SocialFormat = keyof typeof SOCIAL_FORMATS;

/** `links`: whether a link inside the text can be tapped. */
export const SHARE_NETWORKS = {
  instagram: { label: 'Instagram', formats: ['post', 'story'], links: false },
  facebook: { label: 'Facebook', formats: ['post', 'story'], links: true },
  tiktok: { label: 'TikTok', formats: ['story'], links: false },
} as const satisfies Record<string, { label: string; formats: readonly SocialFormat[]; links: boolean }>;
export type ShareNetwork = keyof typeof SHARE_NETWORKS;

export type SocialPrice = { label: string; before: string | null; discount: number | null; transfer: string | null };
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
  if (min !== Math.max(...finals)) return { label: `Desde ${formatPrice(min)}`, before: null, discount: null, transfer: null };

  const sameRegular = prices.every(({ regularPrice }) => regularPrice === prices[0].regularPrice);
  const regular = sameRegular && prices[0].isOnSale ? prices[0].regularPrice : null;
  const transfer = transferDiscount === null ? min : getTransferPriceCents(min, product.priceTransfer, transferDiscount);
  return {
    label: formatPrice(min),
    before: regular === null ? null : formatPrice(regular),
    discount: getDiscountPercent(regular, min),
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

/** Pictures cannot carry a link: each network has its own place for it. */
export function getLinkHelp(network: ShareNetwork, format: SocialFormat): string {
  if (network === 'tiktok') return 'TikTok no abre enlaces en el texto. Si tu cuenta lo permite, ponelo en tu perfil.';
  if (format === 'story') return 'En la historia, agregá el sticker Enlace y pegalo ahí. Quien lo toque va al producto.';
  return network === 'facebook'
    ? 'El enlace ya va en el texto. Si querés que al tocar la foto se abra el producto, publicá el enlace en Facebook: muestra la foto del producto, sin este diseño.'
    : 'Instagram no abre enlaces en el texto de una publicación. Ponelo en tu perfil, o compartí una historia con el sticker Enlace.';
}

/** What goes to the clipboard when sharing. Stories have no text, and there the link is what has to be pasted. */
export function getShareClipboard(network: ShareNetwork, format: SocialFormat, text: string, url: string) {
  const isLink = network !== 'tiktok' && format === 'story';
  return { value: isLink ? url : text, isLink };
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
