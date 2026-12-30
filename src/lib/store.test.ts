import { beforeEach, describe, expect, it, vi } from 'vitest';

const item = { id: 7, slug: 'termo', name: 'Termo', price: 1000, imageUrl: null };
let saved: Record<string, string>;

async function openStore() {
  vi.resetModules();
  return (await import('./store')).useCartStore;
}

beforeEach(() => {
  saved = {};
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => saved[key] ?? null,
    setItem: (key: string, value: string) => { saved[key] = value; },
    removeItem: (key: string) => { delete saved[key]; },
  });
  vi.stubGlobal('window', { localStorage });
});

describe('saved cart', () => {
  it('keeps the products but not the open drawer', async () => {
    const store = await openStore();
    store.getState().addItem(item);
    expect(store.getState().isOpen).toBe(true);

    const reloaded = (await openStore()).getState();
    expect(reloaded.items).toEqual([{ ...item, quantity: 1 }]);
    expect(reloaded.isOpen).toBe(false);
  });

  it('starts closed with a cart saved by an earlier version', async () => {
    saved['tiendanube-cart'] = JSON.stringify({ state: { items: [{ ...item, quantity: 2 }], isOpen: true }, version: 0 });
    const store = (await openStore()).getState();
    expect(store.items).toHaveLength(1);
    expect(store.isOpen).toBe(false);
  });
});
