'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import LogoutButton from '@/components/LogoutButton';
import { findActiveNavItem, getNavGroups, type AdminNavBadge } from '@/lib/admin/navigation';
import { ROLES, type StaffRole } from '@/lib/permissions';
import AdminSearch from './AdminSearch';
import NavIcon from './NavIcon';
import NotificationBell from './NotificationBell';
import { RoleProvider, useStaffRole } from './role-context';
import { useAdminActivity } from './use-admin-activity';
import { usePopover } from './use-popover';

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

function Sidebar({ badges, collapsed, mobileOpen, onToggle, onNavigate }: {
  badges: Partial<Record<AdminNavBadge, number>>;
  collapsed: boolean;
  mobileOpen: boolean;
  onToggle: () => void;
  onNavigate: () => void;
}) {
  const pathname = usePathname();
  const activeHref = findActiveNavItem(pathname)?.href;
  const role = useStaffRole();

  return (
    <aside className={`admin-sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
      <Link href="/admin" className="admin-sidebar-logo" onClick={onNavigate} aria-label="Tendencia Shop, ir al inicio">
        <span className="admin-sidebar-logo-mark" aria-hidden="true">T</span>
        <span className="admin-nav-label">Tendencia Shop</span>
      </Link>

      <nav className="admin-nav" aria-label="Administración">
        {getNavGroups(role).map((group) => (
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
  const { open, setOpen, ref } = usePopover<HTMLDivElement>();
  const role = useStaffRole();
  const name = session?.user?.name || session?.user?.email || 'Mi cuenta';
  const initials = name.split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase();

  return (
    <div className="admin-user-menu" ref={ref}>
      <button type="button" className="admin-topbar-avatar" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`Cuenta de ${name}`}>
        {initials}
      </button>
      {open && (
        <div className="admin-user-menu-panel">
          <div className="admin-user-menu-name">{name}</div>
          {session?.user?.email && session.user.email !== name && <div className="admin-user-menu-email">{session.user.email}</div>}
          <div className="admin-user-menu-email">{ROLES[role].label}</div>
          <LogoutButton className="admin-user-menu-action" />
        </div>
      )}
    </div>
  );
}

export default function AdminLayout({ role, children }: { role: StaffRole; children: React.ReactNode }) {
  const pathname = usePathname();
  const { collapsed, toggle } = useCollapsedSidebar();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { notifications, ...badges } = useAdminActivity();

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, []);

  return (
    <RoleProvider value={role}>
    <div className="admin-app">
      <a href="#admin-content" className="admin-skip-link">Saltar al contenido</a>
      {mobileOpen && <div className="admin-mobile-overlay" onClick={() => setMobileOpen(false)} aria-hidden="true" />}

      <div className="admin-layout">
        <Sidebar badges={badges} collapsed={collapsed} mobileOpen={mobileOpen} onToggle={toggle} onNavigate={() => setMobileOpen(false)} />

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
            <NotificationBell items={notifications} />
            <UserMenu />
          </header>
          <main className="admin-content" id="admin-content">{children}</main>
        </div>
      </div>
    </div>
    </RoleProvider>
  );
}
