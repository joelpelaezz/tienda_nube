export type Category = { id: number; name: string; slug: string; parentId: number | null; position: number };

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

function getAncestors(categories: Category[], id: number): Category[] {
  const ancestors: Category[] = [];
  const seen = new Set([id]);
  let current = categories.find((category) => category.id === id);
  while (current?.parentId != null && !seen.has(current.parentId)) {
    seen.add(current.parentId);
    current = categories.find((category) => category.id === current!.parentId);
    if (current) ancestors.unshift(current);
  }
  return ancestors;
}

/** Parents followed by their children, ordered as in the store. */
export function flattenCategories(categories: Category[]): { category: Category; depth: number }[] {
  const ids = new Set(categories.map((category) => category.id));
  const sorted = [...categories].sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, 'es'));
  const visit = (parentId: number | null, depth: number): { category: Category; depth: number }[] => sorted
    .filter((category) => (parentId === null ? category.parentId == null || !ids.has(category.parentId) : category.parentId === parentId))
    .flatMap((category) => [{ category, depth }, ...visit(category.id, depth + 1)]);
  return visit(null, 0);
}

export function getCategoryPath(categories: Category[], id: number): string {
  const category = categories.find((item) => item.id === id);
  return category ? [...getAncestors(categories, id), category].map((item) => item.name).join(' › ') : '';
}

export function searchCategories(categories: Category[], query: string): Category[] {
  const text = normalize(query);
  if (!text) return categories;
  const ids = new Set(categories
    .filter((category) => normalize(category.name).includes(text))
    .flatMap((category) => [category.id, ...getAncestors(categories, category.id).map((item) => item.id)]));
  return categories.filter((category) => ids.has(category.id));
}

/** The store lists only exact matches, so a subcategory also needs its parents. */
export function toggleCategory(categories: Category[], selected: number[], id: number): number[] {
  if (selected.includes(id)) return selected.filter((item) => item !== id);
  return [...new Set([...selected, ...getAncestors(categories, id).map((item) => item.id), id])];
}
