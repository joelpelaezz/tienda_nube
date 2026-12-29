import { ORDER_STATUSES, type OrderStatus } from './orders/status';

/** What each part of the admin asks for. Pages, server actions, API routes and the menu all use these names. */
export const PERMISSIONS = [
  'reports',        // income and best sellers on the home page
  'catalog',        // products, categories and variations
  'catalog.delete', // deleting them for good
  'stock',          // inventory
  'orders.view',
  'orders.ship',    // moving a paid order from packed to delivered
  'orders.manage',  // every status, including approving a payment or cancelling, and payment issues
  'customers',      // customers and their messages
  'marketing',      // coupons, subscribers and communications
  'settings',       // store settings, payment and shipping methods
  'team',           // accounts and roles
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const STAFF_ROLES = ['admin', 'moderator', 'seller', 'warehouse'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
export type Role = StaffRole | 'customer';

export const ROLES: Record<StaffRole, { label: string; description: string; permissions: readonly Permission[] }> = {
  admin: {
    label: 'Administrador',
    description: 'Todo: ingresos, configuración, medios de pago y usuarios.',
    permissions: PERMISSIONS,
  },
  moderator: {
    label: 'Moderador',
    description: 'Carga y edita productos, fotos, precios, categorías y stock. No puede eliminarlos ni ver ventas o clientes.',
    permissions: ['catalog', 'stock'],
  },
  seller: {
    label: 'Vendedor',
    description: 'Gestiona pedidos, confirma pagos y atiende clientes y mensajes. No cambia productos ni precios.',
    permissions: ['orders.view', 'orders.manage', 'customers'],
  },
  warehouse: {
    label: 'Depósito',
    description: 'Ve los pedidos, los marca como empaquetados o enviados y ajusta el stock. No confirma pagos ni cancela.',
    permissions: ['orders.view', 'orders.ship', 'stock'],
  },
};

export const isStaffRole = (role: unknown): role is StaffRole => (STAFF_ROLES as readonly unknown[]).includes(role);

/** C4-TRACE: a missing or unknown role has no access. */
export const normalizeRole = (role: unknown): Role => (isStaffRole(role) ? role : 'customer');

export const can = (role: Role, permission: Permission): boolean => isStaffRole(role) && ROLES[role].permissions.includes(permission);

/** Statuses the role may choose for an order, the current one included. Empty when it cannot change it. */
export function getOrderStatusOptions(role: Role, current: string): OrderStatus[] {
  if (can(role, 'orders.manage')) return ORDER_STATUSES.filter((status) => status !== 'pending' || current === 'pending');
  // C4-TRACE: leaving "pending" sells the stock and counts as income, so it needs who can confirm a payment.
  const paid: OrderStatus[] = ['confirmed', 'packed', 'shipped', 'delivered'];
  return can(role, 'orders.ship') && (paid as string[]).includes(current) ? paid : [];
}
