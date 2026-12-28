/**
 * Format price in Argentine pesos.
 * Todos los precios se almacenan en CENTAVOS en la DB (integer).
 * Esta función los convierte a pesos dividiendo por 100.
 *
 * @example
 *   formatPrice(25000) // "$250"  (25000 cents = $250 ARS)
 *   formatPrice(19999) // "$199,99"
 */

export function formatPrice(amount: number | null | undefined): string {
  if (amount == null) return '—';
  const pesos = amount / 100;
  return `$${pesos.toLocaleString('es-AR', { minimumFractionDigits: amount % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;
}

// Vercel runs in UTC; the merchant reads every date in Argentina's time.
const TIME_ZONE = 'America/Argentina/Buenos_Aires';
const dayFormat = new Intl.DateTimeFormat('es-AR', { timeZone: TIME_ZONE, day: '2-digit', month: '2-digit', year: 'numeric' });
const dayTimeFormat = new Intl.DateTimeFormat('es-AR', {
  timeZone: TIME_ZONE, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function formatDate(date: Date | string | null | undefined): string {
  return date ? dayFormat.format(new Date(date)) : '—';
}

export function formatDateTime(date: Date | string | null | undefined): string {
  return date ? dayTimeFormat.format(new Date(date)) : '—';
}

export function formatRelativeTime(date: Date | string | null | undefined, now = new Date()): string {
  if (!date) return '—';
  const minutes = Math.floor((now.getTime() - new Date(date).getTime()) / 60_000);
  if (minutes < 1) return 'recién';
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days <= 7) return days === 1 ? 'hace 1 día' : `hace ${days} días`;
  return formatDate(date);
}
