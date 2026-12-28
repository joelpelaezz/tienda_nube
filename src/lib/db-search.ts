import { sql, type SQL, type SQLWrapper } from 'drizzle-orm';

const ACCENTS = 'áéíóúüñ';
const PLAIN = 'aeiouun';

/** `%` and `_` typed by the user are plain characters, not wildcards. */
export function toSearchPattern(search: string): string {
  const text = search.trim().replace(/\s+/g, ' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return `%${text.replace(/[\\%_]/g, '\\$&')}%`;
}

/** Contains the text, ignoring capitals and accents. */
export function matchesText(column: SQLWrapper, search: string): SQL {
  return sql`translate(lower(${column}), ${ACCENTS}, ${PLAIN}) like ${toSearchPattern(search)}`;
}

/** Contains the same digits, ignoring how the number was written ("381 555-1234"). */
export function matchesDigits(column: SQLWrapper, search: string): SQL | undefined {
  const digits = search.replace(/\D/g, '');
  // A search with letters is a name or an email, even if it has numbers.
  if (digits.length < 3 || /[a-z@]/i.test(search)) return undefined;
  return sql`regexp_replace(${column}, '\\D', '', 'g') like ${`%${digits}%`}`;
}
