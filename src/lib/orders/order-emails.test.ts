import { describe, expect, it } from 'vitest';
import { buildCustomerEmail, buildMerchantEmail, getCustomerEmailEvent, isDeliverable, type OrderEmailData } from './order-emails';

const order: OrderEmailData = {
  id: 42, orderNumber: 'TS-42', total: 150050, discount: 10000, shippingCost: 20000, shippingName: 'Correo', paymentMethod: 'mercadopago',
  customerName: 'Ana', customerLastName: 'Pérez', customerEmail: 'ana@mail.com', customerPhone: '3815551234', shippingAddress: 'Mitre 500', postalCode: '4000', deadline: null,
  items: [{ name: 'Termo <b>', variant: 'Rojo', quantity: 2, unitPrice: 70025 }],
};
const store = { storeName: 'Mi Tienda', storeEmail: 'ventas@tienda.com', siteUrl: 'https://tienda.test' };

describe('getCustomerEmailEvent', () => {
  it('tells the customer about payment, shipping and cancellation', () => {
    expect(getCustomerEmailEvent('pending', 'confirmed')).toBe('paid');
    expect(getCustomerEmailEvent('pending', 'packed')).toBe('paid');
    expect(getCustomerEmailEvent('packed', 'shipped')).toBe('shipped');
    expect(getCustomerEmailEvent('pending', 'shipped')).toBe('shipped');
    expect(getCustomerEmailEvent('pending', 'cancelled')).toBe('cancelled');
    expect(getCustomerEmailEvent('confirmed', 'cancelled')).toBe('cancelled');
  });

  it('stays silent on internal steps and when the merchant goes back to fix a mistake', () => {
    for (const [from, to] of [['confirmed', 'packed'], ['shipped', 'delivered'], ['delivered', 'shipped'], ['packed', 'confirmed'], ['cancelled', 'confirmed'], ['confirmed', 'confirmed']]) {
      expect(getCustomerEmailEvent(from, to)).toBeNull();
    }
  });
});

describe('buildCustomerEmail', () => {
  it('summarizes the purchase and links to the order', () => {
    const { subject, text, html, replyTo, to } = buildCustomerEmail('paid', order, store);
    expect(subject).toBe('Recibimos el pago de tu pedido TS-42');
    expect(to).toBe('ana@mail.com');
    expect(replyTo).toBe('ventas@tienda.com');
    for (const part of ['Hola Ana:', '2 × Termo <b> (Rojo): $1.400,50', 'Descuento: −$100', 'Envío (Correo): $200', 'Total: $1.500,50', 'https://tienda.test/mis-pedidos/42']) {
      expect(text).toContain(part);
    }
    expect(html).toContain('Termo &lt;b&gt;');
    expect(html).not.toContain('Termo <b>');
  });

  it('tells a transfer buyer where the details are and until when, without copying the account', () => {
    const { subject, text } = buildCustomerEmail('received', { ...order, paymentMethod: 'transferencia', deadline: new Date('2027-01-10T15:00:00Z') }, store);
    expect(subject).toBe('Recibimos tu pedido TS-42');
    expect(text).toContain('10/01/2027, 12:00');
    expect(text).toContain('Ver los datos para transferir');
  });

  it('explains each cancellation', () => {
    expect(buildCustomerEmail('expired', order, store).text).toContain('no recibimos el pago a tiempo');
    expect(buildCustomerEmail('cancelled', order, store).text).toContain('Si ya lo habías pagado');
  });

  it('does not offer to reply when the store has no email', () => {
    const email = buildCustomerEmail('shipped', order, { ...store, storeEmail: '' });
    expect(email.replyTo).toBeUndefined();
    expect(email.text).not.toContain('respondé');
  });

  it('never repeats a name that could carry a link', () => {
    for (const customerName of ['Ganaste entrá a premio.com', 'http://x', 'a'.repeat(60), '', null]) {
      expect(buildCustomerEmail('paid', { ...order, customerName }, store).text).toMatch(/^Hola:/);
    }
  });
});

describe('buildMerchantEmail', () => {
  it('says what to do and opens the order in the admin', () => {
    const paid = buildMerchantEmail('paid', order, store)!;
    expect(paid.to).toBe('ventas@tienda.com');
    expect(paid.subject).toBe('Venta nueva: pedido TS-42 por $1.500,50');
    expect(paid.text).toContain('https://tienda.test/admin/ventas/42');
    expect(buildMerchantEmail('received', { ...order, paymentMethod: 'transferencia' }, store)!.text).toContain('Cuando recibas la transferencia');
    expect(buildMerchantEmail('paid', order, { ...store, storeEmail: '' })).toBeNull();
  });
});

describe('isDeliverable', () => {
  it('skips missing addresses and the test buyers of Mercado Pago', () => {
    expect(isDeliverable('ana@mail.com')).toBe(true);
    for (const value of [null, '', 'ana', 'prueba@testuser.com', 'PRUEBA@TESTUSER.COM']) expect(isDeliverable(value)).toBe(false);
  });
});

describe('delivery details', () => {
  it('reach the merchant, but not the typed email, which may belong to somebody else', () => {
    const { text } = buildMerchantEmail('paid', order, store)!;
    expect(text).toContain('Cliente: Ana Pérez · 3815551234 · ana@mail.com');
    expect(text).toContain('Entrega: Mitre 500 · CP 4000');
    expect(buildCustomerEmail('paid', order, store).text).not.toMatch(/Mitre|3815551234/);
    expect(buildMerchantEmail('paid', { ...order, shippingAddress: null, postalCode: null }, store)!.text).not.toContain('Entrega:');
  });
});
