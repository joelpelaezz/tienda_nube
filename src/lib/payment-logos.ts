export const PAYMENT_LOGO_IDS = ['visa', 'mastercard', 'amex', 'diners', 'cabal', 'nativa', 'mercadopago', 'pagofacil', 'rapipago'];

/** Logos are files of this store. The addresses saved in older databases belong to another company's server. */
export function getPaymentLogo(id: string, savedUrl: string | null = null): string | null {
  return PAYMENT_LOGO_IDS.includes(id) ? `/images/payments/${id}.png` : savedUrl;
}
