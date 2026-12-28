import { CONFIG_SECTIONS } from '@/app/admin/configuracion/sections';

export type AdminNavBadge = 'toPack' | 'messages';

export type AdminNavItem = {
  label: string;
  href: string;
  icon: string;
  /** Pending work shown next to the item. */
  badge?: AdminNavBadge;
  /** Other words people use to look for this section. */
  keywords?: string;
};

// Only finished sections belong here: every entry must lead to a working page.
export const ADMIN_NAV_GROUPS: { title?: string; items: AdminNavItem[] }[] = [
  {
    items: [
      { label: 'Inicio', href: '/admin/dashboard', icon: 'home', keywords: 'resumen panel métricas' },
      { label: 'Notificaciones', href: '/admin/notificaciones', icon: 'bell', keywords: 'avisos alertas pendientes' },
    ],
  },
  {
    title: 'Vender',
    items: [
      { label: 'Ventas', href: '/admin/ventas', icon: 'bag', badge: 'toPack', keywords: 'pedidos órdenes' },
      { label: 'Clientes', href: '/admin/clientes', icon: 'users', keywords: 'compradores' },
      { label: 'Mensajes', href: '/admin/clientes/mensajes', icon: 'mail', badge: 'messages', keywords: 'contacto consultas' },
      { label: 'Descuentos', href: '/admin/descuentos', icon: 'percent', keywords: 'cupones promociones códigos' },
    ],
  },
  {
    title: 'Catálogo',
    items: [
      { label: 'Productos', href: '/admin/productos', icon: 'box', keywords: 'artículos precios' },
      { label: 'Inventario', href: '/admin/inventario', icon: 'layers', keywords: 'stock existencias' },
      { label: 'Categorías', href: '/admin/categorias', icon: 'folder', keywords: 'secciones' },
      { label: 'Variaciones', href: '/admin/variaciones', icon: 'swatch', keywords: 'variantes talles colores' },
    ],
  },
  {
    title: 'Tienda',
    items: [
      { label: 'Medios de envío', href: '/admin/envios', icon: 'truck', keywords: 'correo código postal costos' },
      { label: 'Suscriptores', href: '/admin/suscripciones', icon: 'send', keywords: 'newsletter suscripciones' },
      { label: 'Comunicaciones', href: '/admin/comunicaciones', icon: 'message', keywords: 'whatsapp eventos' },
      { label: 'Configuración', href: '/admin/configuracion', icon: 'settings', keywords: 'ajustes opciones' },
    ],
  },
];

export const ADMIN_NAV_ITEMS: AdminNavItem[] = ADMIN_NAV_GROUPS.flatMap((group) => group.items);

export function findActiveNavItem(pathname: string): AdminNavItem | undefined {
  return ADMIN_NAV_ITEMS
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function searchNavigation(query: string): { label: string; href: string }[] {
  const term = normalize(query.trim());
  if (!term) return [];
  const sections = [
    ...ADMIN_NAV_ITEMS.map((item) => ({ label: item.label, href: item.href, text: `${item.label} ${item.keywords ?? ''}` })),
    ...CONFIG_SECTIONS.filter((section) => !section.external)
      .map((section) => ({ label: section.label, href: section.href, text: `${section.label} ${section.description}` })),
  ];
  return sections.filter((section) => normalize(section.text).includes(term)).map(({ label, href }) => ({ label, href }));
}
