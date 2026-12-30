const storeDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' });

/** Date in Argentina as YYYY-MM-DD. */
export const getStoreDay = (daysAgo: number, now = new Date()): string => storeDay.format(new Date(now.getTime() - daysAgo * 24 * 60 * 60_000));

export type DayResult = { day: string; total: number; orders: number };

/** The database only returns days with sales; the chart needs all of them. */
export function fillDays(rows: { day: string; total: string | number; orders: number }[], days: number, now = new Date()): DayResult[] {
  const byDay = new Map(rows.map((row) => [row.day, row]));
  return Array.from({ length: days }, (_, index) => {
    const day = getStoreDay(days - 1 - index, now);
    const row = byDay.get(day);
    return { day, total: Number(row?.total ?? 0), orders: row?.orders ?? 0 };
  });
}

/** Null when there is nothing to compare with: "infinite growth" says nothing. */
export function getChange(current: number, previous: number): { direction: 'up' | 'down' | 'same'; text: string } | null {
  if (previous <= 0) return null;
  const percent = Math.round(((current - previous) / previous) * 100);
  if (percent === 0) return { direction: 'same', text: 'Igual' };
  return percent > 0 ? { direction: 'up', text: `${percent}% más` } : { direction: 'down', text: `${-percent}% menos` };
}
