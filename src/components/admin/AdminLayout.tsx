'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import LogoutButton from '@/components/LogoutButton';
import { ADMIN_NAV_GROUPS, findActiveNavItem, type AdminNavBadge } from '@/lib/admin/navigation';
import AdminSearch from './AdminSearch';
import NavIcon from './NavIcon';

const COLLAPSED_KEY = 'admin-sidebar-collapsed';
const COLLAPSED_EVENT = 'admin-sidebar-change';

function subscribeToCollapsed(onChange: () => void) {
  window.addEventListener(COLLAPSED_EVENT, onChange);
  return () => window.removeEventListener(COLLAPSED_EVENT, onChange);
}

function useCollapsedSidebar() {
  const collapsed = useSyncExternalStore(
    subscribeToCollapsed,
    () => localStorage.getItem(COLLAPSED_KEY) === 'true',
    () => false,
  );
  const toggle = () => {
    localStorage.setItem(COLLAPSED_KEY, String(!collapsed));
    window.dispatchEvent(new Event(COLLAPSED_EVENT));
  };
  return { collapsed, toggle };
}

const BADGE_LABELS: Record<AdminNavBadge, string> = {
  toPack: 'pedidos por empaquetar',
  messages: 'mensajes nuevos',
};

function Sidebar({ collapsed, mobileOpen, onToggle, onNavigate }: {
  collapsed: boolean;
  mobileOpen: boolean;
  onToggle: () => void;
  onNavigate: () => void;
}) {
  const pathname = usePathname();
  const activeHref = findActiveNavItem(pathname)?.href;
  const [badges, setBadges] = useState<Partial<Record<AdminNavBadge, number>>>({});

  // Refresh on navigation so the counters follow the work done on each page.
  useEffect(() => {
    let current = true;
    fetch('/api/admin/navigation-stats')
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => { if (current && data) setBadges(data); })
      .catch(() => undefined);
    return () => { current = false; };
  }, [pathname]);

  return (
    <aside className={`admin-sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
      <Link href="/admin/dashboard" className="admin-sidebar-logo" onClick={onNavigate} aria-label="Tendencia Shop, ir al inicio">
        <span className="admin-sidebar-logo-mark" aria-hidden="true">T</span>
        <span className="admin-nav-label">Tendencia Shop</span>
      </Link>

      <nav className="admin-nav" aria-label="Administración">
        {ADMIN_NAV_GROUPS.map((group) => (
          <div key={group.title ?? 'main'} className="admin-nav-group">
            {group.title && <div className="admin-nav-section-title">{group.title}</div>}
            {group.items.map((item) => {
              const count = item.badge ? badges[item.badge] ?? 0 : 0;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`admin-nav-item ${item.href === activeHref ? 'active' : ''}`}
                  aria-current={item.href === activeHref ? 'page' : undefined}
                  title={collapsed ? item.label : undefined}
                  onClick={onNavigate}
                >
                  <span className="admin-nav-icon"><NavIcon name={item.icon} /></span>
                  <span className="admin-nav-label">{item.label}</span>
                  {item.badge && count > 0 && (
                    <span className="admin-nav-badge" aria-label={`${count} ${BADGE_LABELS[item.badge]}`}>{count}</span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <button type="button" className="admin-sidebar-toggle" onClick={onToggle} aria-expanded={!collapsed}>
        <NavIcon name="collapse" />
        <span className="admin-nav-label">{collapsed ? 'Expandir menú' : 'Contraer menú'}</span>
      </button>
    </aside>
  );
}

function UserMenu() {
  const { data: session } = useSession();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const name = session?.user?.name || session?.user?.email || 'Mi cuenta';
  const initials = name.split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase();

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !menuRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  return (
    <div className="admin-user-menu" ref={menuRef}>
      <button type="button" className="admin-topbar-avatar" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`Cuenta de ${name}`}>
        {initials}
      </button>
      {open && (
        <div className="admin-user-menu-panel">
          <div className="admin-user-menu-name">{name}</div>
          {session?.user?.email && session.user.email !== name && <div className="admin-user-menu-email">{session.user.email}</div>}
          <LogoutButton className="admin-user-menu-action" />
        </div>
      )}
    </div>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { collapsed, toggle } = useCollapsedSidebar();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, []);

  return (
    <div className="admin-app">
      <a href="#admin-content" className="admin-skip-link">Saltar al contenido</a>
      {mobileOpen && <div className="admin-mobile-overlay" onClick={() => setMobileOpen(false)} aria-hidden="true" />}

      <div className="admin-layout">
        <Sidebar collapsed={collapsed} mobileOpen={mobileOpen} onToggle={toggle} onNavigate={() => setMobileOpen(false)} />

        <div className={`admin-main-wrapper ${collapsed ? 'sidebar-collapsed' : ''}`}>
          <header className="admin-topbar">
            <button
              type="button"
              className="admin-topbar-hamburger"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label="Abrir menú"
              aria-expanded={mobileOpen}
            >
              <NavIcon name="menu" size={20} />
            </button>
            <span className="admin-topbar-section">{findActiveNavItem(pathname)?.label ?? 'Administración'}</span>
            <AdminSearch />
            <a href="/" target="_blank" rel="noopener noreferrer" className="admin-topbar-store" aria-label="Ver tienda en una pestaña nueva">
              <NavIcon name="external" size={16} />
              <span>Ver tienda</span>
            </a>
            <UserMenu />
          </header>
          <main className="admin-content" id="admin-content">{children}</main>
        </div>
      </div>
    </div>
  );
}
