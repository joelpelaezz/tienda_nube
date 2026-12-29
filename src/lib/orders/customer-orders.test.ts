import { describe, expect, it } from 'vitest';
import { getCustomerStatusText, getPaymentAction, getProgress } from './customer-orders';

const now = new Date('2026-12-29T12:00:00Z');
const options = { deadline: new Date('2026-12-30T12:00:00Z'), now, canTransfer: true, canPayOnline: true };

describe('getPaymentAction', () => {
  it('offers the method the order was priced for', () => {
    expect(getPaymentAction({ status: 'pending', paymentMethod: 'transferencia' }, options)).toBe('transfer');
    expect(getPaymentAction({ status: 'pending', paymentMethod: 'mercadopago' }, options)).toBe('mercadopago');
    expect(getPaymentAction({ status: 'pending', paymentMethod: null }, options)).toBe('mercadopago');
    expect(getPaymentAction({ status: 'pending', paymentMethod: 'whatsapp' }, options)).toBeNull();
  });

  it('offers nothing when the store cannot take the payment or the order is not pending', () => {
    expect(getPaymentAction({ status: 'pending', paymentMethod: 'transferencia' }, { ...options, canTransfer: false })).toBeNull();
    expect(getPaymentAction({ status: 'pending', paymentMethod: 'mercadopago' }, { ...options, canPayOnline: false })).toBeNull();
    expect(getPaymentAction({ status: 'confirmed', paymentMethod: 'mercadopago' }, options)).toBeNull();
  });

  it('never asks for the payment of an overdue order', () => {
    expect(getPaymentAction({ status: 'pending', paymentMethod: 'transferencia' }, { ...options, deadline: now })).toBe('overdue');
    expect(getPaymentAction({ status: 'pending', paymentMethod: 'transferencia' }, { ...options, deadline: null })).toBe('transfer');
  });
});

describe('getProgress', () => {
  it('marks the steps already done', () => {
    expect(getProgress('packed')?.map((step) => step.done)).toEqual([true, true, false, false]);
    expect(getProgress('pending')?.some((step) => step.done)).toBe(false);
    expect(getProgress('cancelled')).toBeNull();
    expect(getProgress('otro')).toBeNull();
  });
});

describe('getCustomerStatusText', () => {
  it('explains why the order was cancelled', () => {
    expect(getCustomerStatusText({ status: 'cancelled', expired: true })).toContain('no recibimos el pago');
    expect(getCustomerStatusText({ status: 'cancelled', expired: false })).not.toContain('pago');
  });
});
