import { describe, expect, it } from 'vitest';
import { getInitials, parseCustomerFilters, validateCustomer } from './customers';

describe('parseCustomerFilters', () => {
  it('falls back to safe values', () => {
    expect(parseCustomerFilters({})).toEqual({ page: 1, search: '', segment: 'todos', sort: 'recientes' });
    expect(parseCustomerFilters({ page: 'abc', segment: 'x', sort: 'drop' })).toEqual({ page: 1, search: '', segment: 'todos', sort: 'recientes' });
    expect(parseCustomerFilters({ page: '-3' }).page).toBe(1);
  });
  it('keeps valid values', () => {
    expect(parseCustomerFilters({ page: '2', search: '  ana ', segment: 'recurrentes', sort: 'mas-gastaron' }))
      .toEqual({ page: 2, search: 'ana', segment: 'recurrentes', sort: 'mas-gastaron' });
  });
});

describe('validateCustomer', () => {
  const valid = { firstName: ' Ana ', lastName: 'Paz', email: ' ANA@Mail.com ', phone: '', dni: '30.111.222' };
  it('cleans the values', () => {
    expect(validateCustomer(valid)).toEqual({ ok: true, values: { firstName: 'Ana', lastName: 'Paz', email: 'ana@mail.com', phone: null, dni: '30111222' } });
  });
  it('returns one error per field', () => {
    const result = validateCustomer({ firstName: ' ', lastName: 'x'.repeat(121), email: 'ana', phone: '12', dni: 'abc' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.errors).sort()).toEqual(['dni', 'email', 'firstName', 'lastName', 'phone']);
  });
});

it('getInitials copes with missing names', () => {
  expect(getInitials('Ana', 'Paz')).toBe('AP');
  expect(getInitials('', '')).toBe('?');
});
