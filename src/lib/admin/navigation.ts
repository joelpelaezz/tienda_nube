import { CONFIG_SECTIONS } from '@/app/admin/configuracion/sections';
import { can, type Permission, type StaffRole } from '@/lib/permissions';

export type AdminNavBadge = 'toPack' | 'messages';

export type AdminNavItem = {
  label: string;
  href: string;
  icon: string;
  /** Without it, the whole team sees the section. */
  permission?: Permission;
  /** Pending work shown next to the item. */
  badge?: AdminNavBadge;
  /** Other words people use to look for this section. */
  keywords?: string;
};

// Only finished sections belong here: every entry must lead to a working page.
export const ADMIN_NAV_GROUPS: { title?: string; items: AdminNavItem[] }[] = [
  {
    items: [
      { label: 'Inicio', href: '/admin/dashboard', permission: 'reports', icon: 'home', keywords: 'resumen panel métricas' },
      { label: 'Notificaciones', href: '/admin/notificaciones', icon: 'bell', keywords: 'avisos alertas pendientes' },
    ],
  },
  {
    title: 'Vender',
    items: [
      { label: 'Ventas', href: '/admin/ventas', permission: 'orders.view', icon: 'bag', badge: 'toPack', keywords: 'pedidos órdenes' },
      { label: 'Clientes', href: '/admin/clientes', permission: 'customers', icon: 'users', keywords: 'compradores' },
      { label: 'Mensajes', href: '/admin/clientes/mensajes', permission: 'customers', icon: 'mail', badge: 'messages', keywords: 'contacto consultas' },
      { label: 'Descuentos', href: '/admin/descuentos', permission: 'marketing', icon: 'percent', keywords: 'cupones promociones códigos' },
    ],
  },
  {
    title: 'Catálogo',
    items: [
      { label: 'Productos', href: '/admin/productos', permission: 'catalog', icon: 'box', keywords: 'artículos precios' },
      { label: 'Inventario', href: '/admin/inventario', permission: 'stock', icon: 'layers', keywords: 'stock existencias' },
      { label: 'Categorías', href: '/admin/categorias', permission: 'catalog', icon: 'folder', keywords: 'secciones' },
      { label: 'Variaciones', href: '/admin/variaciones', permission: 'catalog', icon: 'swatch', keywords: 'variantes talles colores' },
    ],
  },
  {
    title: 'Tienda',
    items: [
      { label: 'Medios de envío', href: '/admin/envios', permission: 'settings', icon: 'truck', keywords: 'correo código postal costos' },
      { label: 'Suscriptores', href: '/admin/suscripciones', permission: 'marketing', icon: 'send', keywords: 'newsletter suscripciones' },
      { label: 'Comunicaciones', href: '/admin/comunicaciones', permission: 'marketing', icon: 'message', keywords: 'whatsapp eventos' },
      { label: 'Usuarios', href: '/admin/usuarios', permission: 'team', icon: 'shield', keywords: 'equipo roles permisos cuentas administradores moderadores' },
      { label: 'Configuración', href: '/admin/configuracion', permission: 'settings', icon: 'settings', keywords: 'ajustes opciones' },
    ],
  },
];

export const ADMIN_NAV_ITEMS: AdminNavItem[] = ADMIN_NAV_GROUPS.flatMap((group) => group.items);

const isVisible = (item: AdminNavItem, role: StaffRole) => !item.permission || can(role, item.permission);

/** Menu of a role, without empty groups. */
export const getNavGroups = (role: StaffRole) => ADMIN_NAV_GROUPS
  .map((group) => ({ ...group, items: group.items.filter((item) => isVisible(item, role)) }))
  .filter((group) => group.items.length > 0);

/** First section of the role's own work. */
export const getAdminHome = (role: StaffRole): string =>
  ADMIN_NAV_ITEMS.find((item) => item.permission && can(role, item.permission))?.href ?? '/admin/notificaciones';

export function findActiveNavItem(pathname: string): AdminNavItem | undefined {
  return ADMIN_NAV_ITEMS
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function searchNavigation(query: string, role: StaffRole): { label: string; href: string }[] {
  const term = normalize(query.trim());
  if (!term) return [];
  const sections = [
    ...ADMIN_NAV_ITEMS.filter((item) => isVisible(item, role)).map((item) => ({ label: item.label, href: item.href, text: `${item.label} ${item.keywords ?? ''}` })),
    ...CONFIG_SECTIONS.filter((section) => !section.external && can(role, 'settings'))
      .map((section) => ({ label: section.label, href: section.href, text: `${section.label} ${section.description}` })),
  ];
  return sections.filter((section) => normalize(section.text).includes(term)).map(({ label, href }) => ({ label, href }));
}
