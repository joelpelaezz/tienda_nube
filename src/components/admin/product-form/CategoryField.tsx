'use client';

import { useState } from 'react';
import { createCategory } from '@/app/admin/categorias/actions';
import { type Category, flattenCategories, getCategoryPath, searchCategories, toggleCategory } from '@/lib/categories';

export default function CategoryField({ initialCategories, selected, onChange }: {
  initialCategories: Category[];
  selected: number[];
  onChange: (ids: number[]) => void;
}) {
  const [categories, setCategories] = useState(initialCategories);
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const visible = searchCategories(categories, query);

  const create = async () => {
    if (!name.trim() || saving) return;
    setSaving(true);
    setError('');
    const data = new FormData();
    data.set('name', name);
    data.set('parentId', parentId);
    try {
      const result = await createCategory(data);
      if (!result.category) return setError(result.error ?? 'No pudimos crear la categoría.');
      const next = [...categories, result.category];
      setCategories(next);
      onChange(toggleCategory(next, selected, result.category.id));
      setName('');
      setParentId('');
      setQuery('');
      setCreating(false);
    } catch {
      setError('No pudimos crear la categoría. Probá de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="admin-card" aria-labelledby="pf-categories">
      <h2 id="pf-categories" className="admin-card-title admin-card-title--sm">Categorías</h2>
      {selected.length > 0 ? (
        <ul className="pf-chips">
          {categories.filter((category) => selected.includes(category.id)).map((category) => (
            <li key={category.id}>
              {getCategoryPath(categories, category.id)}
              <button type="button" onClick={() => onChange(selected.filter((id) => id !== category.id))} aria-label={`Quitar ${category.name}`}>×</button>
            </li>
          ))}
        </ul>
      ) : <p className="admin-form-hint">Sin categoría, el producto solo aparece en el listado general y en el buscador.</p>}

      <input type="search" className="admin-input" placeholder="Buscar categoría" aria-label="Buscar categoría" value={query}
        onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }} />
      <div className="pf-category-list" role="group" aria-label="Categorías disponibles">
        {flattenCategories(visible).map(({ category, depth }) => (
          <label key={category.id} className="admin-checkbox-label" style={{ paddingLeft: depth * 20 }}>
            <input type="checkbox" checked={selected.includes(category.id)} onChange={() => onChange(toggleCategory(categories, selected, category.id))} />
            <span>{category.name}</span>
          </label>
        ))}
        {visible.length === 0 && <p className="admin-form-hint">No hay categorías con ese nombre.</p>}
      </div>
      <p className="admin-form-hint">Al elegir una subcategoría sumamos también la principal, para que el producto aparezca en las dos.</p>

      {creating ? (
        <div className="pf-new-category">
          <input className="admin-input" aria-label="Nombre de la categoría nueva" placeholder="Nombre" value={name} autoFocus
            onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void create(); } }} />
          <select className="admin-input" aria-label="Dentro de" value={parentId} onChange={(event) => setParentId(event.target.value)}>
            <option value="">Categoría principal</option>
            {flattenCategories(categories).map(({ category }) => <option key={category.id} value={category.id}>Dentro de {getCategoryPath(categories, category.id)}</option>)}
          </select>
          {error && <p className="admin-field-error" role="alert">{error}</p>}
          <div className="pf-inline">
            <button type="button" className="admin-btn admin-btn-primary admin-btn-sm" onClick={create} disabled={saving || !name.trim()}>{saving ? 'Creando…' : 'Crear categoría'}</button>
            <button type="button" className="admin-btn admin-btn-secondary admin-btn-sm" onClick={() => setCreating(false)}>Cancelar</button>
          </div>
        </div>
      ) : <button type="button" className="admin-ghost-action" onClick={() => { setName(query); setCreating(true); }}>+ Nueva categoría</button>}
    </section>
  );
}
