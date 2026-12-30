import { expect, test } from '@playwright/test';

test('el checkout abre sin el carrito encima y marca el paso Datos', async ({ page }) => {
  // Como lo guardaba la versión anterior: con el carrito lateral abierto.
  await page.addInitScript(() => {
    localStorage.setItem('cookies-accepted', 'true');
    localStorage.setItem('tiendanube-cart', JSON.stringify({
      state: { items: [{ id: 999999, slug: 'prueba', name: 'Producto de prueba', price: 100000, quantity: 1, imageUrl: null }], isOpen: true },
      version: 0,
    }));
  });
  await page.goto('/checkout');

  await expect(page.getByRole('heading', { name: 'Datos de contacto' })).toBeVisible();
  await expect(page.locator('.ch-step[aria-current="step"]')).toHaveText(/Datos/);
  await expect(page.getByText(/iniciar compra/i)).toHaveCount(0);
  await page.getByLabel('Teléfono').click();
});
