import { describe, expect, it } from 'vitest';
import { getPaymentDeadline, parseOrderExpiryDays } from './expiry';

describe('parseOrderExpiryDays', () => {
  it('uses three days until the merchant chooses', () => {
    expect(parseOrderExpiryDays(undefined)).toBe(3);
    expect(parseOrderExpiryDays('')).toBe(3);
  });
  it('accepts only the offered options, zero meaning never', () => {
    expect(parseOrderExpiryDays('0')).toBe(0);
    expect(parseOrderExpiryDays(7)).toBe(7);
    for (const value of ['1', '-3', '2.5', 'abc', '365']) expect(parseOrderExpiryDays(value)).toBe(3);
  });
});

describe('getPaymentDeadline', () => {
  const created = new Date('2026-12-29T15:00:00Z');
  it('adds whole days to the order date', () => {
    expect(getPaymentDeadline(created, 3)?.toISOString()).toBe('2027-01-01T15:00:00.000Z');
  });
  it('has no deadline when orders never expire or have no date', () => {
    expect(getPaymentDeadline(created, 0)).toBeNull();
    expect(getPaymentDeadline(null, 3)).toBeNull();
  });
});
