import { describe, expect, it } from 'vitest';
import { slugify } from './slug';

describe('slugify', () => {
  it.each([
    ['Piñata Ñandú', 'pinata-nandu'],
    ['  Remera de Algodón 100% ', 'remera-de-algodon-100'],
    ['--Taza / Café--', 'taza-cafe'],
    ['🎁', ''],
  ])('turns %j into %j', (name, slug) => expect(slugify(name)).toBe(slug));
});
