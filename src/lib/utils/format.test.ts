import { describe, expect, it } from 'vitest';
import { formatDate, formatDateTime, formatPrice, formatRelativeTime } from './format';

describe('formatPrice', () => {
  it('converts cents to pesos and shows cents only when there are any', () => {
    expect(formatPrice(25000)).toBe('$250');
    expect(formatPrice(4859440)).toBe('$48.594,40');
    expect(formatPrice(0)).toBe('$0');
    expect(formatPrice(null)).toBe('—');
  });
});

describe('dates in the store time zone', () => {
  // 02:30 UTC is still the previous evening in Argentina.
  const date = new Date('2026-12-28T02:30:00Z');

  it('uses Argentina, whatever the server time zone is', () => {
    expect(formatDate(date)).toBe('27/12/2026');
    expect(formatDateTime(date)).toBe('27/12/2026, 23:30');
    expect(formatDate(null)).toBe('—');
    expect(formatDateTime(null)).toBe('—');
  });

  it('describes recent dates relative to now', () => {
    const minutesLater = (minutes: number) => new Date(date.getTime() + minutes * 60_000);
    expect(formatRelativeTime(date, minutesLater(0))).toBe('recién');
    expect(formatRelativeTime(date, minutesLater(5))).toBe('hace 5 min');
    expect(formatRelativeTime(date, minutesLater(125))).toBe('hace 2 h');
    expect(formatRelativeTime(date, minutesLater(60 * 24))).toBe('hace 1 día');
    expect(formatRelativeTime(date, minutesLater(60 * 24 * 3))).toBe('hace 3 días');
    expect(formatRelativeTime(date, minutesLater(60 * 24 * 8))).toBe('27/12/2026');
  });
});
