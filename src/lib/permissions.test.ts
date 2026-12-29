import { describe, expect, it } from 'vitest';
import { can, getOrderStatusOptions, isStaffRole, normalizeRole, PERMISSIONS, ROLES, STAFF_ROLES } from './permissions';

describe('roles', () => {
  it('treats anything unknown as a customer without access', () => {
    for (const value of [null, undefined, '', 'Admin', 'root', 'toString', '__proto__', 1]) {
      expect(normalizeRole(value)).toBe('customer');
      expect(isStaffRole(value)).toBe(false);
    }
    for (const permission of PERMISSIONS) expect(can('customer', permission)).toBe(false);
  });

  it('gives the admin everything and keeps the sensitive parts for the admin alone', () => {
    for (const permission of PERMISSIONS) expect(can('admin', permission)).toBe(true);
    for (const role of STAFF_ROLES.filter((role) => role !== 'admin')) {
      for (const permission of ['team', 'settings', 'reports', 'marketing', 'catalog.delete'] as const) expect(can(role, permission), `${role} ${permission}`).toBe(false);
    }
  });

  it('gives each role only its own work', () => {
    const granted = (role: (typeof STAFF_ROLES)[number]) => PERMISSIONS.filter((permission) => can(role, permission)).sort();
    expect(granted('moderator')).toEqual(['catalog', 'stock']);
    expect(granted('seller')).toEqual(['customers', 'orders.manage', 'orders.view']);
    expect(granted('warehouse')).toEqual(['orders.ship', 'orders.view', 'stock']);
  });

  it('explains every role to the person who assigns it', () => {
    for (const role of STAFF_ROLES) expect(ROLES[role].label && ROLES[role].description).toBeTruthy();
  });
});

describe('getOrderStatusOptions', () => {
  it('lets the seller do everything except reopening a paid order', () => {
    expect(getOrderStatusOptions('seller', 'pending')).toEqual(['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled']);
    expect(getOrderStatusOptions('admin', 'confirmed')).toEqual(['confirmed', 'packed', 'shipped', 'delivered', 'cancelled']);
  });

  it('never lets the warehouse approve a payment or cancel', () => {
    expect(getOrderStatusOptions('warehouse', 'pending')).toEqual([]);
    expect(getOrderStatusOptions('warehouse', 'cancelled')).toEqual([]);
    expect(getOrderStatusOptions('warehouse', 'confirmed')).toEqual(['confirmed', 'packed', 'shipped', 'delivered']);
  });

  it('gives nothing to those who do not work with orders', () => {
    expect(getOrderStatusOptions('moderator', 'confirmed')).toEqual([]);
    expect(getOrderStatusOptions('customer', 'pending')).toEqual([]);
  });
});
