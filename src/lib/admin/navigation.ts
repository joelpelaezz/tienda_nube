import { getConfigSection } from '@/app/admin/configuracion/sections';
import { can, type Permission, type StaffRole } from '@/lib/permissions';

export type AdminNavBadge = 'toCollect' | 'toPack' | 'toShip' | 'messages';
export type AdminNavCounts = Partial<Record<AdminNavBadge, number>>;

export type AdminNavItem = {
  label: string;
  href: string;
  /** Without it, the whole team sees the option. */
  permission?: Permission;
  /** Pending work shown next to the option. */
  badge?: AdminNavBadge;
  /** Other words people use to look for it. */
  keywords?: string;
};

export type AdminNavSection = { label: string; icon: string; items: AdminNavItem[] };

/** Name and address come from the settings registry, so both menus agree. */
function setting(slug: string): AdminNavItem {
  const { label, href, description } = getConfigSection(slug)!;
  return { label, href, permission: 'settings', keywords: `${description} configuración` };
}

// Only finished pages belong here: every option must lead to a working page.
// The first option of a section is the one that opens when the section is clicked.
export const ADMIN_NAV_SECTIONS: AdminNavSection[] = [
  { label: 'Inicio', icon: 'home', items: [{ label: 'Inicio', href: '/admin/dashboard', permission: 'reports', keywords: 'resumen panel métricas' }] },
  { label: 'Notificaciones', icon: 'bell', items: [{ label: 'Notificaciones', href: '/admin/notificaciones', keywords: 'avisos alertas pendientes' }] },
  {
    label: 'Ventas',
    icon: 'bag',
    items: [
      { label: 'Todas las ventas', href: '/admin/ventas', permission: 'orders.view', keywords: 'pedidos órdenes' },
      { label: 'Por cobrar', href: '/admin/ventas?status=por-cobrar', permission: 'orders.manage', badge: 'toCollect', keywords: 'ventas pedidos pendientes de pago' },
      { label: 'Por empaquetar', href: '/admin/ventas?status=por-empaquetar', permission: 'orders.view', badge: 'toPack', keywords: 'ventas pedidos pagados preparar' },
      { label: 'Por enviar', href: '/admin/ventas?status=por-enviar', permission: 'orders.view', badge: 'toShip', keywords: 'ventas pedidos despachar' },
    ],
  },
  {
    label: 'Productos',
    icon: 'box',
    items: [
      { label: 'Todos los productos', href: '/admin/productos', permission: 'catalog', keywords: 'artículos precios catálogo' },
      { label: 'Agregar producto', href: '/admin/productos/new', permission: 'catalog', keywords: 'nuevo cargar crear artículo' },
      { label: 'Inventario', href: '/admin/inventario', permission: 'stock', keywords: 'stock existencias' },
      { label: 'Categorías', href: '/admin/categorias', permission: 'catalog', keywords: 'secciones' },
      { label: 'Variaciones', href: '/admin/variaciones', permission: 'catalog', keywords: 'variantes talles colores' },
    ],
  },
  {
    label: 'Clientes',
    icon: 'users',
    items: [
      { label: 'Todos los clientes', href: '/admin/clientes', permission: 'customers', keywords: 'compradores' },
      { label: 'Mensajes', href: '/admin/clientes/mensajes', permission: 'customers', badge: 'messages', keywords: 'contacto consultas' },
    ],
  },
  {
    label: 'Marketing',
    icon: 'percent',
    items: [
      { label: 'Descuentos', href: '/admin/descuentos', permission: 'marketing', keywords: 'cupones promociones códigos' },
      { label: 'Suscriptores', href: '/admin/suscripciones', permission: 'marketing', keywords: 'newsletter suscripciones' },
      { label: 'Comunicaciones', href: '/admin/comunicaciones', permission: 'marketing', keywords: 'whatsapp eventos' },
    ],
  },
  {
    label: 'Tienda online',
    icon: 'store',
    items: ['banner-carrusel', 'franja-promocional', 'redes-compartir', 'google', 'whatsapp', 'footer', 'paginas-legales'].map(setting),
  },
  {
    label: 'Configuración',
    icon: 'settings',
    items: [
      { label: 'Todas las opciones', href: '/admin/configuracion', permission: 'settings', keywords: 'ajustes configuración' },
      ...['datos-tienda', 'medios-pago', 'medios-envio', 'opciones-checkout'].map(setting),
      { label: 'Usuarios', href: '/admin/usuarios', permission: 'team', keywords: 'equipo roles permisos cuentas administradores moderadores' },
      setting('optimizacion-imagenes'),
    ],
  },
];

export const ADMIN_NAV_ITEMS: AdminNavItem[] = ADMIN_NAV_SECTIONS.flatMap((section) => section.items);

/** Menu of a role, without empty sections. A section with a single option takes its name. */
export const getNavSections = (role: StaffRole): AdminNavSection[] => ADMIN_NAV_SECTIONS
  .map((section) => ({ ...section, items: section.items.filter((item) => !item.permission || can(role, item.permission)) }))
  .filter((section) => section.items.length > 0)
  .map((section) => (section.items.length === 1 ? { ...section, label: section.items[0].label } : section));

/** First option of the role's own work. */
export const getAdminHome = (role: StaffRole): string =>
  ADMIN_NAV_ITEMS.find((item) => item.permission && can(role, item.permission))?.href ?? '/admin/notificaciones';

export function findActiveNavItem(pathname: string, status?: string | null): AdminNavItem | undefined {
  return ADMIN_NAV_ITEMS.find((item) => status && item.href === `${pathname}?status=${status}`)
    ?? ADMIN_NAV_ITEMS
      .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
      .sort((a, b) => b.href.length - a.href.length)[0];
}

/** Unpaid orders wait for the buyer, so they do not count. */
export const countPendingWork = (section: AdminNavSection, counts: AdminNavCounts): number =>
  section.items.reduce((sum, { badge }) => sum + (badge && badge !== 'toCollect' ? counts[badge] ?? 0 : 0), 0);

const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function searchNavigation(query: string, role: StaffRole): { label: string; href: string; section: string }[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return getNavSections(role).flatMap((section) => section.items
    .filter((item) => {
      const text = normalize(`${item.label} ${item.keywords ?? ''}`);
      return words.every((word) => text.includes(word));
    })
    .map(({ label, href }) => ({ label, href, section: section.label })));
}
