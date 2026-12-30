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

test('con variantes, el botón de la tarjeta abre la compra rápida para elegir', async ({ page }) => {
  await page.goto('/productos');
  const card = page.locator('.product-card', { has: page.locator('.product-card-swatch') }).first();
  await card.scrollIntoViewIfNeeded();
  await expect(async () => {
    await card.getByRole('button', { name: 'AGREGAR AL CARRITO' }).click({ timeout: 1000 });
    await expect(page.locator('.quickshop-modal')).toBeVisible({ timeout: 1000 });
  }).toPass();
});

test('las tarjetas no se pisan ni se salen de la pantalla', async ({ page }) => {
  for (const width of [360, 820, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/productos');
    for (const card of await page.locator('.product-card').all()) await card.scrollIntoViewIfNeeded();
    await expect.poll(() => page.locator('.product-card').evaluateAll((cards) => {
      const boxes = cards.map((card) => ({ x: (card as HTMLElement).offsetLeft, y: (card as HTMLElement).offsetTop, w: (card as HTMLElement).offsetWidth, h: (card as HTMLElement).offsetHeight }));
      return boxes.filter((a, i) => a.x + a.w > window.innerWidth
        || boxes.some((b, j) => i !== j && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)).length;
    }), { message: `${width} px` }).toBe(0);
  }
});

test('el banner ocupa todo el ancho, también en pantallas grandes', async ({ page }) => {
  for (const width of [390, 1366, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const slide = page.locator('.home-carousel-slide-active');
    await expect(slide.locator('img')).toHaveCount(1);
    const box = await slide.boundingBox();
    expect(box?.width, `${width} px`).toBeGreaterThan(width - 20);
    expect((box?.width ?? 0) / (box?.height ?? 1)).toBeCloseTo(32 / 15, 1);
  }
});
