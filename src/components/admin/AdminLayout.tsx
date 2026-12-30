'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import LogoutButton from '@/components/LogoutButton';
import { countPendingWork, findActiveNavItem, getNavSections, type AdminNavBadge, type AdminNavCounts, type AdminNavItem, type AdminNavSection } from '@/lib/admin/navigation';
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
  toCollect: 'pedidos por cobrar',
  toShip: 'pedidos por enviar',
  toPack: 'pedidos por empaquetar',
  messages: 'mensajes nuevos',
};

function NavBadge({ count, label }: { count: number; label: string }) {
  return count > 0 ? <span className="admin-nav-badge" aria-label={`${count} ${label}`}>{count}</span> : null;
}

/** The name opens the first option; the arrow only shows the rest. */
function NavSection({ section, active, badges, collapsed, onNavigate }: {
  section: AdminNavSection;
  active: AdminNavItem | undefined;
  badges: AdminNavCounts;
  collapsed: boolean;
  onNavigate: () => void;
}) {
  const [first] = section.items;
  const hasMenu = section.items.length > 1;
  const isActive = section.items.some((item) => item.href === active?.href);
  // The choice lasts until the page changes: then only the section in use stays open.
  const [toggled, setToggled] = useState<{ from: string | undefined; open: boolean } | null>(null);
  const open = hasMenu && (toggled && toggled.from === active?.href ? toggled.open : isActive);
  const [flyoutTop, setFlyoutTop] = useState(0);
  const menuId = `admin-nav-${section.icon}`;

  // Collapsed, the options float beside the icon, always inside the screen.
  const placeFlyout = (event: React.SyntheticEvent<HTMLLIElement>) => {
    if (!collapsed || !hasMenu) return;
    const height = section.items.length * 36 + 48;
    setFlyoutTop(Math.max(8, Math.min(event.currentTarget.getBoundingClientRect().top, window.innerHeight - height)));
  };

  return (
    <li className={`admin-nav-section ${open ? 'is-open' : ''}`} onMouseEnter={placeFlyout} onFocus={placeFlyout}>
      <div className="admin-nav-row">
        <Link
          href={first.href}
          className={`admin-nav-item ${isActive ? 'active' : ''}`}
          aria-current={!hasMenu && isActive ? 'page' : undefined}
          title={collapsed && !hasMenu ? section.label : undefined}
          onClick={onNavigate}
        >
          <span className="admin-nav-icon"><NavIcon name={section.icon} /></span>
          <span className="admin-nav-label">{section.label}</span>
          {!open && <NavBadge count={countPendingWork(section, badges)} label="pendientes" />}
        </Link>
        {hasMenu && (
          <button
            type="button"
            className="admin-nav-toggle"
            aria-expanded={open}
            aria-controls={menuId}
            aria-label={`Opciones de ${section.label}`}
            onClick={() => setToggled({ from: active?.href, open: !open })}
          >
            <NavIcon name="chevron" size={16} />
          </button>
        )}
      </div>
      {hasMenu && (
        <ul className="admin-nav-sub" id={menuId} style={collapsed ? { top: flyoutTop } : undefined}>
          <li className="admin-nav-sub-title" aria-hidden="true">{section.label}</li>
          {section.items.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className={`admin-nav-subitem ${item.href === active?.href ? 'active' : ''}`}
                aria-current={item.href === active?.href ? 'page' : undefined}
                onClick={onNavigate}
              >
                <span>{item.label}</span>
                {item.badge && <NavBadge count={badges[item.badge] ?? 0} label={BADGE_LABELS[item.badge]} />}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function Sidebar({ active, badges, collapsed, mobileOpen, onToggle, onNavigate }: {
  active: AdminNavItem | undefined;
  badges: AdminNavCounts;
  collapsed: boolean;
  mobileOpen: boolean;
  onToggle: () => void;
  onNavigate: () => void;
}) {
  const role = useStaffRole();

  return (
    <aside className={`admin-sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
      <Link href="/admin" className="admin-sidebar-logo" onClick={onNavigate} aria-label="Tendencia Shop, ir al inicio">
        <span className="admin-sidebar-logo-mark" aria-hidden="true">T</span>
        <span className="admin-nav-label">Tendencia Shop</span>
      </Link>

      <nav className="admin-nav" aria-label="Administración">
        <ul className="admin-nav-list">
          {getNavSections(role).map((section) => (
            <NavSection key={section.label} section={section} active={active} badges={badges} collapsed={collapsed} onNavigate={onNavigate} />
          ))}
        </ul>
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
  const active = findActiveNavItem(pathname, useSearchParams().get('status'));
  const activeSection = getNavSections(role).find((section) => section.items.some((item) => item.href === active?.href));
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
        <Sidebar active={active} badges={badges} collapsed={collapsed} mobileOpen={mobileOpen} onToggle={toggle} onNavigate={() => setMobileOpen(false)} />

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
            <span className="admin-topbar-section">
              {activeSection && activeSection.label !== active?.label && <>{activeSection.label} <span aria-hidden="true">/</span> </>}
              <strong>{active?.label ?? 'Administración'}</strong>
            </span>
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
