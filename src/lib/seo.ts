import { isSellablePrice } from '@/lib/products/pricing';

export function toAbsoluteUrl(url: string, siteUrl: string): string {
  return url.startsWith('/') ? `${siteUrl}${url}` : url;
}

type ProductJsonLdInput = {
  name: string; description: string | null | undefined; images: string[]; url: string; siteUrl: string; brand: string;
  /** One per visible variant, or a single one for a simple product. */
  offers: { priceCents: number | null; available: boolean }[];
};

const toPesos = (cents: number) => (cents / 100).toFixed(2);

/** Product data for search engines. A product with "price on request" carries no offer. */
export function getProductJsonLd({ name, description, images, url, siteUrl, brand, offers }: ProductJsonLdInput): Record<string, unknown> {
  const prices = offers.flatMap(({ priceCents }) => (isSellablePrice(priceCents) ? [priceCents] : []));
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const available = offers.some((offer) => offer.available && isSellablePrice(offer.priceCents));
  const common = { priceCurrency: 'ARS', availability: `https://schema.org/${available ? 'InStock' : 'OutOfStock'}`, url };
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name,
    ...(description ? { description } : {}),
    ...(images.length ? { image: images.map((image) => toAbsoluteUrl(image, siteUrl)) } : {}),
    ...(brand ? { brand: { '@type': 'Brand', name: brand } } : {}),
    ...(prices.length === 0 ? {} : {
      offers: low === high
        ? { '@type': 'Offer', price: toPesos(low), ...common }
        : { '@type': 'AggregateOffer', lowPrice: toPesos(low), highPrice: toPesos(high), offerCount: prices.length, ...common },
    }),
  };
}

/** Product texts come from the store owner, but "</script>" inside them must not end the script tag. */
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
