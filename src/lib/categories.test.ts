import { describe, expect, it } from 'vitest';
import { flattenCategories, getCategoryPath, searchCategories, toggleCategory, type Category } from './categories';

const category = (id: number, name: string, parentId: number | null = null, position = 0): Category => ({ id, name, slug: name, parentId, position });
const all = [category(1, 'Hogar', null, 1), category(2, 'Mundo', null, 0), category(3, 'Peluches', 2), category(4, 'Almohadón', 1), category(5, 'Huérfana', 99)];

describe('category picker', () => {
  it('lists children under their parent and keeps the ones whose parent is missing', () => {
    expect(flattenCategories(all).map((row) => [row.category.id, row.depth])).toEqual([[5, 0], [2, 0], [3, 1], [1, 0], [4, 1]]);
  });
  it('does not hang when categories point to each other', () => {
    const loop = [category(1, 'A', 2), category(2, 'B', 1)];
    expect(getCategoryPath(loop, 1)).toBe('B › A');
    expect(toggleCategory(loop, [], 1).sort()).toEqual([1, 2]);
  });
  it('shows the full path', () => expect(getCategoryPath(all, 3)).toBe('Mundo › Peluches'));
  it('searches without accents and shows the parent for context', () => {
    expect(searchCategories(all, 'almohadon').map((item) => item.id)).toEqual([1, 4]);
  });
  it('adds the parents of a subcategory and removes only the one unticked', () => {
    expect(toggleCategory(all, [], 3).sort()).toEqual([2, 3]);
    expect(toggleCategory(all, [2, 3], 3)).toEqual([2]);
    expect(toggleCategory(all, [2, 3], 2)).toEqual([3]);
  });
});
