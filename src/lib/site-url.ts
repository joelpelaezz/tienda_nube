/** Returns the address without a final slash, or '' if it is not a web address. */
export function normalizeSiteUrl(value: string): string {
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(value.trim()) ? value.trim() : `https://${value.trim()}`);
    return ['https:', 'http:'].includes(url.protocol) ? (url.origin + url.pathname).replace(/\/+$/, '') : '';
  } catch {
    return '';
  }
}

/** Address used until the merchant saves one. */
export function getDefaultSiteUrl(): string {
  return normalizeSiteUrl(process.env.NEXT_PUBLIC_SITE_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || '') || 'http://localhost:3090';
}

/** Start of the links sent to customers and to Mercado Pago. C4-TRACE: it comes from the settings, never from the request. */
export const getLinkBase = (publicSiteUrl: string) => (process.env.NODE_ENV === 'production' ? publicSiteUrl : 'http://localhost:3090');
