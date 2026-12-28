/**
 * wa.me only works with the full international number, but customers type theirs as they say it
 * ("0381 15 555-1234"). Returns null when the number cannot be completed (no area code, for example).
 */
export function toWhatsAppNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, '');
  const international = phone.trim().startsWith('+') || digits.startsWith('00');
  digits = digits.replace(/^0+/, '');

  if (digits.startsWith('54') && digits.length >= 12) digits = digits.slice(2).replace(/^9/, '');
  else if (international) return digits.length >= 8 && digits.length <= 15 ? digits : null;

  digits = digits.replace(/^0/, '');
  // The local mobile prefix "15" goes after the area code, which has 2 (only 11), 3 or 4 digits.
  if (digits.length === 12) digits = digits.replace(/^(11|[23]\d{2}|[23]\d{3})15(?=\d+$)/, '$1');
  return digits.length === 10 ? `549${digits}` : null;
}

export function getWhatsAppLink(phone: string | null | undefined, text: string): string | null {
  const number = toWhatsAppNumber(phone);
  return number && `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

export function getMailLink(email: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\r?\n/g, '\r\n'))}`
    .replace(/^mailto:([^?]*)%40/, 'mailto:$1@');
}
