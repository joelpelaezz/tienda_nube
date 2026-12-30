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

/** Search engines show about 160 characters, on a single line. */
export function getMetaDescription(text: string): string {
  const line = text.replace(/\s+/g, ' ').trim();
  if (line.length <= 160) return line;
  return `${line.slice(0, 160).replace(/\s+\S*$/, '')}…`;
}

export function getBreadcrumbJsonLd(steps: { name: string; path: string }[], siteUrl: string): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: steps.map(({ name, path }, index) => ({ '@type': 'ListItem', position: index + 1, name, item: `${siteUrl}${path}` })),
  };
}

export function getStoreJsonLd({ name, siteUrl, logo, email, phone, address, profiles }: {
  name: string; siteUrl: string; logo: string; email: string; phone: string; address: string; profiles: string[];
}): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'OnlineStore',
    name,
    url: siteUrl,
    logo: toAbsoluteUrl(logo, siteUrl),
    ...(email ? { email } : {}),
    ...(phone ? { telephone: phone } : {}),
    ...(address ? { address } : {}),
    ...(profiles.length ? { sameAs: profiles } : {}),
  };
}

/** Product texts come from the store owner, but "</script>" inside them must not end the script tag. */
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
