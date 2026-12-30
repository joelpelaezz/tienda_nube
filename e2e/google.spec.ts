import { expect, test, type Page } from '@playwright/test';

const ID = 'G-TEST12345';
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'admin@tienda.com';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? 'admin123';

/** Turns the measurement on for this page only, without calling Google. */
async function mockAnalytics(page: Page) {
  const requests: string[] = [];
  await page.route('**/api/store-settings', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...await response.json(), googleAnalyticsId: ID } });
  });
  await page.route(/google-analytics\.com|googletagmanager\.com/, async (route) => {
    requests.push(route.request().url());
    await route.fulfill({ contentType: 'text/javascript', body: '' });
  });
  return requests;
}

test.afterEach(({ page }) => page.unrouteAll({ behavior: 'ignoreErrors' }));

type Sent = { name: string; params: Record<string, unknown> };
const getEvents = (page: Page) => page.evaluate(() => ((window as unknown as { dataLayer?: IArguments[] }).dataLayer ?? [])
  .map((entry) => Array.from(entry)).filter(([type]) => type === 'event').map(([, name, params]) => ({ name, params }))) as Promise<Sent[]>;

async function openSellableProduct(page: Page) {
  await page.goto('/productos');
  const card = page.locator('.product-card', { has: page.getByRole('button', { name: 'AGREGAR AL CARRITO' }) }).first();
  await page.goto((await card.locator('a').first().getAttribute('href'))!);
}

test('no carga nada de Google hasta que el visitante acepta', async ({ page }) => {
  const requests = await mockAnalytics(page);
  await openSellableProduct(page);
  const bar = page.getByRole('region', { name: 'Aviso de cookies' });
  await expect(bar).toBeVisible();
  expect(requests).toEqual([]);
  expect(await page.evaluate(() => 'dataLayer' in window)).toBe(false);

  await bar.getByRole('button', { name: 'Aceptar' }).click();
  await expect(bar).toBeHidden();
  await expect.poll(() => requests.length).toBe(1);
  expect(requests[0]).toContain(ID);
  expect((await getEvents(page)).map(({ name }) => name)).toEqual(['view_item']);

  await page.locator('.add-to-cart-btn').click();
  await expect.poll(async () => (await getEvents(page)).map(({ name }) => name)).toContain('add_to_cart');
  const added = (await getEvents(page)).find(({ name }) => name === 'add_to_cart')!;
  const item = (added.params.items as { price: number; quantity: number }[])[0];
  expect(added.params).toMatchObject({ currency: 'ARS', value: item.price * item.quantity });
  expect(item.price).toBeGreaterThan(0);

  await page.getByRole('link', { name: /iniciar compra|finalizar|checkout/i }).first().click();
  await expect.poll(async () => (await getEvents(page)).map(({ name }) => name)).toContain('begin_checkout');
});

test('con "Solo necesarias" no mide, y se puede cambiar la respuesta', async ({ page }) => {
  const requests = await mockAnalytics(page);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  // Saying yes must not be easier than saying no: both fit on a small phone.
  for (const name of ['Solo necesarias', 'Aceptar']) await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Solo necesarias' }).click();
  await page.goto('/privacidad');
  await expect(page.getByRole('button', { name: 'Cambiar mi respuesta' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Aviso de cookies' })).toBeHidden();
  expect(requests).toEqual([]);
  await page.getByRole('button', { name: 'Cambiar mi respuesta' }).click();
  await expect(page.getByRole('region', { name: 'Aviso de cookies' })).toBeVisible();
});

test('no mide las páginas de contraseña', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cookies-choice', 'all'));
  const requests = await mockAnalytics(page);
  const loaded = page.waitForResponse('**/api/store-settings');
  await page.goto('/recuperar');
  await loaded;
  await page.waitForTimeout(500);
  expect(requests).toEqual([]);
});

test('cada categoría es una página propia para Google', async ({ page }) => {
  await page.goto('/sitemap.xml');
  const slug = (await page.content()).match(/categoria=([\w-]+)/)?.[1];
  test.skip(!slug, 'La base no tiene categorías con productos.');
  await page.goto(`/productos?categoria=${slug}&orden=nombre-az`);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`/productos\\?categoria=${slug}$`));
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page).toHaveTitle(new RegExp(await page.locator('h1').textContent() ?? ''));
  await page.goto('/productos?q=nada-que-exista');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
});

test('el admin guarda los códigos de Google y avisa si están mal', async ({ page }) => {
  await page.goto('/admin/configuracion/google');
  await page.getByLabel('Email').fill(ADMIN_EMAIL);
  await page.getByLabel('Contraseña').fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: /iniciar sesión/i }).click();
  await page.waitForTimeout(1000);
  await page.goto('/admin/configuracion/google');
  const code = page.getByLabel('Código de verificación');
  const original = await code.inputValue();

  await page.getByLabel('ID de medición').fill('UA-1234-1');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('El ID de medición empieza con G-', { exact: false })).toBeVisible();

  await page.getByLabel('ID de medición').fill('');
  await code.fill('<meta name="google-site-verification" content="prueba-de-verificacion-123" />');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('Cambios guardados')).toBeVisible();
  await expect(code).toHaveValue('prueba-de-verificacion-123');
  const html = await (await page.request.get('/')).text();
  expect(html).toContain('<meta name="google-site-verification" content="prueba-de-verificacion-123"');

  await code.fill(original);
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect.poll(async () => (await (await page.request.get('/')).text()).includes('prueba-de-verificacion-123')).toBe(false);
});
