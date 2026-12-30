import { describe, expect, it } from 'vitest';
import { getAddressError, getOrderContact, splitName, validateContact } from './checkout-contact';

const input = { firstName: ' Ana ', lastName: ' Pérez ', email: ' Ana@Mail.com ', phone: ' 381 555 1234 ', address: ' Mitre 500,  San Miguel ' };

describe('validateContact', () => {
  it('cleans what the buyer typed', () => {
    expect(validateContact(input, { requirePhone: true })).toEqual({
      ok: true,
      values: { firstName: 'Ana', lastName: 'Pérez', email: 'ana@mail.com', phone: '381 555 1234', address: 'Mitre 500, San Miguel' },
    });
  });

  it('saves empty optional fields as null', () => {
    expect(validateContact({ ...input, phone: ' ', address: undefined }, { requirePhone: false })).toMatchObject({ ok: true, values: { phone: null, address: null } });
  });

  it.each([
    [{ firstName: ' ' }, /nombre/], [{ lastName: '' }, /apellido/], [{ email: 'ana' }, /email/], [{ email: undefined }, /email/],
    [{ phone: '' }, /teléfono/], [{ firstName: 'a'.repeat(121) }, /nombre/], [{ address: 'a'.repeat(301) }, /dirección/], [{ firstName: 5 }, /nombre/],
  ])('refuses %o', (change, error) => {
    const result = validateContact({ ...input, ...change }, { requirePhone: true });
    expect(result.ok ? '' : result.error).toMatch(error);
  });
});

describe('getAddressError', () => {
  it('asks for the address only when the order is delivered', () => {
    expect(getAddressError(null, 'Envío estándar')).toMatch(/dirección/);
    expect(getAddressError('Mitre', 'Envío estándar')).toMatch(/número/);
    expect(getAddressError('Mitre 500', 'Envío estándar')).toBeNull();
    expect(getAddressError('Barrio Norte, manzana B casa s/n', 'Envío estándar')).toBeNull();
    expect(getAddressError(null, null)).toBeNull();
    expect(getAddressError(null, 'Retiro en el local')).toBeNull();
    expect(getAddressError(null, 'Retirás por el showroom')).toBeNull();
  });
});

describe('splitName', () => {
  it.each([
    ['Ana Pérez', 'Ana', 'Pérez'], [' Ana  María Pérez ', 'Ana María', 'Pérez'], ['Ana', 'Ana', ''], ['', '', ''], [null, '', ''],
  ])('splits %o', (name, firstName, lastName) => {
    expect(splitName(name)).toEqual({ firstName, lastName });
  });
});

describe('getOrderContact', () => {
  const customer = { firstName: 'Vieja', lastName: 'Ficha', email: 'ana@mail.com', phone: '111' };
  const empty = { contactFirstName: null, contactLastName: null, contactEmail: null, contactPhone: null };

  it('prefers what was typed in the order, without mixing it with the customer record', () => {
    const order = { contactFirstName: 'Ana', contactLastName: 'Pérez', contactEmail: 'ana@mail.com', contactPhone: null };
    expect(getOrderContact(order, customer)).toEqual({ firstName: 'Ana', lastName: 'Pérez', email: 'ana@mail.com', phone: null });
  });

  it('uses the customer record in older orders', () => {
    expect(getOrderContact(empty, customer)).toEqual(customer);
    expect(getOrderContact(empty, undefined)).toBeNull();
  });
});
