import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cookies-accepted', 'true'));
});

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test.describe(`Movimiento: ${reducedMotion}`, () => {
    test('el carrito se cierra con Escape, sale de la página y devuelve el foco', async ({ page }) => {
      await page.emulateMedia({ reducedMotion });
      await page.goto('/');
      const opener = page.locator('.header-cart');
      const cart = page.getByRole('dialog', { name: 'Carrito de compras' });
      await expect(async () => {
        await opener.click({ timeout: 1000 });
        await expect(cart).toBeVisible({ timeout: 1000 });
      }).toPass();
      await expect(page.getByRole('button', { name: 'Cerrar el carrito' })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(cart).toHaveCount(0);
      await expect(opener).toBeFocused();
    });

    test('ninguna tarjeta queda a medio aparecer dentro de la pantalla', async ({ page }) => {
      await page.emulateMedia({ reducedMotion });
      await page.goto('/productos');
      const cards = page.locator('.product-card');
      await expect(cards.first()).toBeVisible();
      for (const card of await cards.all()) {
        await card.scrollIntoViewIfNeeded();
        await expect.poll(() => card.evaluate((element) => Number(getComputedStyle(element).opacity))).toBe(1);
      }
    });
  });
}

for (const [name, width, height] of [['celular', 360, 740], ['tablet', 820, 1180], ['escritorio', 1440, 900]] as const) {
  test(`la tienda entra a lo ancho en ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const path of ['/', '/productos', '/contacto', '/ingresar']) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
    }
  });
}
