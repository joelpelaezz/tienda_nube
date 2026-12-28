import { describe, expect, it } from 'vitest';
import { formatPrice } from './format';

describe('formatPrice', () => {
  it('converts cents to pesos and shows cents only when there are any', () => {
    expect(formatPrice(25000)).toBe('$250');
    expect(formatPrice(4859440)).toBe('$48.594,40');
    expect(formatPrice(0)).toBe('$0');
    expect(formatPrice(null)).toBe('—');
  });
});
