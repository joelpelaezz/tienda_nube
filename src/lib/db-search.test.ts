import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import { customers } from '@/drizzle/schema';
import { matchesDigits, toSearchPattern } from './db-search';

describe('search', () => {
  it('ignores accents, capitals and repeated spaces', () => {
    expect(toSearchPattern('  JOSÉ   Muñoz ')).toBe('%jose munoz%');
  });
  it('treats wildcards as text', () => {
    expect(toSearchPattern('50%_a\\')).toBe('%50\\%\\_a\\\\%');
  });
  it('compares phones by their digits only', () => {
    const query = new PgDialect().sqlToQuery(matchesDigits(customers.phone, '381 555-12')!);
    expect(query.sql).toContain("'\\D'");
    expect(query.params).toEqual(['%38155512%']);
    expect(matchesDigits(customers.phone, 'ana2024@mail.com')).toBeUndefined();
    expect(matchesDigits(customers.phone, '12')).toBeUndefined();
  });
});
