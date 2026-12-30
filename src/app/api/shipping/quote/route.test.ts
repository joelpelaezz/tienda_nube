import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const { getDelivery, getProductsToDeliver } = vi.hoisted(() => ({ getDelivery: vi.fn(), getProductsToDeliver: vi.fn() }));
vi.mock('@/lib/shipping', async () => ({ ...await import('@/lib/shipping-rules'), getDelivery, getProductsToDeliver }));

import { POST } from './route';

const post = (body: unknown) => POST(new NextRequest('http://localhost/api/shipping/quote', {
  method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' },
}));

describe('POST /api/shipping/quote', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getDelivery.mockResolvedValue({ required: true, quotes: [{ methodCode: 'standard', cost: 1200 }] });
    getProductsToDeliver.mockResolvedValue([{ productType: 'physical', hasFreeShipping: true }]);
  });

  it('normalizes the postal code and returns quotes', async () => {
    const response = await post({ postalCode: ' a-4000 ', subtotal: 5000, productIds: [7, 7, 'x', -1] });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ postalCode: 'A4000', required: true, quotes: [{ methodCode: 'standard', cost: 1200 }] });
    expect(getProductsToDeliver).toHaveBeenCalledWith([7]);
    expect(getDelivery).toHaveBeenCalledWith({ products: [{ productType: 'physical', hasFreeShipping: true }], postalCode: 'A4000', subtotal: 5000 });
  });

  it('accepts no postal code, to know how the store delivers', async () => {
    expect((await post({ subtotal: 5000, productIds: [7] })).status).toBe(200);
  });

  it.each([
    [{ postalCode: '12', subtotal: 5000 }, 'Ingresá un código postal válido.'],
    [{ postalCode: '4000', subtotal: -1 }, 'El subtotal no es válido.'],
  ])('refuses %o', async (body, error) => {
    const response = await post(body);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error });
    expect(getDelivery).not.toHaveBeenCalled();
  });
});
