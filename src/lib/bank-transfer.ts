export const normalizeCbu = (value: string) => value.replace(/[\s.-]/g, '');

function hasValidCheckDigit(block: string) {
  const weights = [3, 1, 7, 9];
  const digits = [...block].map(Number);
  const check = digits.pop()!;
  // Weights 3, 1, 7, 9 repeat from right to left.
  const sum = digits.reverse().reduce((total, digit, index) => total + digit * weights[index % 4], 0);
  return (10 - (sum % 10)) % 10 === check;
}

/** Null when it is empty or valid. CVU numbers use the same check digits. */
export function getCbuError(value: string): string | null {
  const cbu = normalizeCbu(value);
  if (!cbu) return null;
  if (!/^\d{22}$/.test(cbu)) return 'El CBU o CVU tiene 22 números.';
  return hasValidCheckDigit(cbu.slice(0, 8)) && hasValidCheckDigit(cbu.slice(8))
    ? null
    : 'Hay un número mal escrito. Copialo de nuevo desde tu banco.';
}

export function getAliasError(value: string): string | null {
  return !value.trim() || /^[a-z0-9.-]{6,20}$/i.test(value.trim())
    ? null
    : 'El alias tiene entre 6 y 20 letras, números, puntos o guiones.';
}

export const hasBankDetails = (settings: { bankTransferAlias: string; bankTransferCbu: string }) =>
  Boolean(settings.bankTransferAlias || settings.bankTransferCbu);
