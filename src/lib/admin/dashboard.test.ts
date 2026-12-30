import { describe, expect, it } from 'vitest';
import { fillDays, getChange, getStoreDay } from './dashboard';

describe('getStoreDay', () => {
  it("uses Argentina's day, not the server's", () => {
    expect(getStoreDay(0, new Date('2026-03-02T01:00:00Z'))).toBe('2026-03-01');
    expect(getStoreDay(1, new Date('2026-03-01T15:00:00Z'))).toBe('2026-02-28');
  });
});

describe('fillDays', () => {
  it('adds the days without sales, from oldest to today', () => {
    const days = fillDays([{ day: '2026-03-01', total: '1500', orders: 2 }], 3, new Date('2026-03-02T15:00:00Z'));
    expect(days).toEqual([
      { day: '2026-02-28', total: 0, orders: 0 },
      { day: '2026-03-01', total: 1500, orders: 2 },
      { day: '2026-03-02', total: 0, orders: 0 },
    ]);
  });
});

describe('getChange', () => {
  it('compares with the previous period', () => {
    expect(getChange(150, 100)).toEqual({ direction: 'up', text: '50% más' });
    expect(getChange(80, 100)).toEqual({ direction: 'down', text: '20% menos' });
    expect(getChange(100, 100)).toEqual({ direction: 'same', text: 'Igual' });
    expect(getChange(1001, 1000)).toEqual({ direction: 'same', text: 'Igual' });
  });

  it('says nothing without something to compare with', () => {
    expect(getChange(100, 0)).toBeNull();
    expect(getChange(0, 0)).toBeNull();
  });
});
