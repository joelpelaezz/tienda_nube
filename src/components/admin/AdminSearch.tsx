'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { searchNavigation } from '@/lib/admin/navigation';
import NavIcon from './NavIcon';
import { can, type Permission } from '@/lib/permissions';
import { useStaffRole } from './role-context';

const SEARCHES: { label: string; path: string; permission: Permission }[] = [
  { label: 'productos', path: '/admin/productos', permission: 'catalog' },
  { label: 'ventas', path: '/admin/ventas', permission: 'orders.view' },
  { label: 'clientes', path: '/admin/clientes', permission: 'customers' },
];

export default function AdminSearch() {
  const router = useRouter();
  const role = useStaffRole();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(0);

  useEffect(() => {
    const focusSearch = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
      if (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      event.preventDefault();
      inputRef.current?.focus();
    };
    document.addEventListener('keydown', focusSearch);
    return () => document.removeEventListener('keydown', focusSearch);
  }, []);

  const term = query.trim();
  const encoded = encodeURIComponent(term);
  const options = term
    ? [
        ...searchNavigation(term, role).slice(0, 5).map((section) => ({ label: section.label, href: section.href, hint: section.section === section.label ? 'Ir a la sección' : section.section })),
        ...SEARCHES.filter(({ permission }) => can(role, permission))
          .map(({ label, path }) => ({ label: `“${term}” en ${label}`, href: `${path}?search=${encoded}`, hint: 'Buscar' })),
      ]
    : [];
  const expanded = open && options.length > 0;

  const goTo = (href: string) => {
    setQuery('');
    setOpen(false);
    inputRef.current?.blur();
    router.push(href);
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      setOpen(false);
      inputRef.current?.blur();
    }
    if (!options.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setSelected((current) => (current + step + options.length) % options.length);
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      goTo(options[selected].href);
    }
  };

  return (
    <div className="admin-topbar-search" role="search">
      <span className="admin-topbar-search-icon"><NavIcon name="search" size={16} /></span>
      <input
        ref={inputRef}
        type="text"
        className="admin-topbar-search-input"
        placeholder="Buscar en el admin"
        aria-label="Buscar en el admin"
        role="combobox"
        aria-expanded={expanded}
        aria-controls="admin-search-results"
        aria-activedescendant={expanded ? `admin-search-option-${selected}` : undefined}
        autoComplete="off"
        value={query}
        onChange={(event) => { setQuery(event.target.value); setSelected(0); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={handleKeyDown}
      />
      {!query && <kbd className="admin-topbar-search-key" aria-hidden="true">/</kbd>}
      {expanded && (
        <ul className="admin-search-results" id="admin-search-results" role="listbox" aria-label="Resultados">
          {options.map((option, index) => (
            <li
              key={option.href}
              id={`admin-search-option-${index}`}
              role="option"
              aria-selected={index === selected}
              className="admin-search-option"
              onMouseEnter={() => setSelected(index)}
              // Keep focus in the input so blur does not close the list before the click.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => goTo(option.href)}
            >
              <span>{option.label}</span>
              <span className="admin-search-option-hint">{option.hint}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
