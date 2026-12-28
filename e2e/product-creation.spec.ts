import { test, expect, Page } from '@playwright/test';

const ADMIN_EMAIL = 'admin@tienda.com';
const ADMIN_PASSWORD = 'admin123';

async function loginAsAdmin(page: Page) {
  // Check if already logged in by visiting admin
  await page.goto('/admin/productos');
  if (!page.url().includes('/ingresar')) {
    // Already logged in, proceed
    return;
  }

  // Retry up to 2 times if login fails due to session issues
  for (let attempt = 1; attempt <= 2; attempt++) {
    await page.goto('/ingresar');

    await page.getByLabel('Email').fill(ADMIN_EMAIL);
    await page.getByLabel('Contraseña').fill(ADMIN_PASSWORD);

    await page.getByRole('button', { name: /iniciar sesión/i }).click();

    try {
      await page.waitForURL((url) => !url.pathname.includes('/ingresar'), { timeout: 15000 });
      return; // Login succeeded
    } catch {
      // Check if we have an error message
      if (page.url().includes('/ingresar')) {
        const errorEl = page.locator('.auth-error');
        if (await errorEl.isVisible().catch(() => false)) {
          const msg = await errorEl.textContent().catch(() => 'unknown');
          throw new Error('Login failed: ' + msg);
        }
      }
      // Retry if this was attempt 1
      if (attempt < 2) {
        await page.waitForTimeout(1000);
        continue;
      }
      throw new Error('Login failed after 2 attempts, still on: ' + page.url());
    }
  }
}

test.describe('Admin: Crear producto', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto('/admin/productos/new');
    await expect(page.getByRole('heading', { name: 'Nuevo producto' })).toBeVisible({ timeout: 15000 });
    // Dismiss cookie bar if present
    const cookieBtn = page.locator('.cookie-bar-btn');
    if (await cookieBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
      await cookieBtn.click();
    }
  });

  test('crear producto completo con categoría y variantes, y agregar un talle sin perder los datos', async ({ page }) => {
    const uniqueName = `Remera Capibara ${Date.now()}`;
    await page.getByLabel('Nombre', { exact: true }).fill(uniqueName);
    await page.getByLabel('Descripción', { exact: true }).fill('Remera de algodón con estampa de capibara');
    await page.getByLabel('Precio', { exact: true }).fill('5990');
    await page.getByRole('checkbox', { name: 'Remeras', exact: true }).check();

    await page.getByText('Agregar desde una dirección web').click();
    await page.getByLabel('Dirección de la foto').fill(
      'https://dcdn-us.mitiendanube.com/stores/005/154/974/products/1000130760-6470519c0c2385666f17408796629820-100-0.webp'
    );
    await page.getByRole('button', { name: 'Agregar', exact: true }).first().click();
    await expect(page.getByText('Principal', { exact: true }).first()).toBeVisible();

    await page.getByRole('button', { name: '+ Talle', exact: true }).click();
    await page.getByRole('checkbox', { name: 'S', exact: true }).check();
    await page.getByRole('checkbox', { name: 'M', exact: true }).check();
    await expect(page.getByLabel('Precio de S', { exact: true })).toHaveValue('5990');
    await page.getByLabel('Stock de S', { exact: true }).fill('10');
    await page.getByLabel('Stock de M', { exact: true }).fill('15');
    await page.getByRole('button', { name: 'Crear producto' }).first().click();

    await expect(page).toHaveURL(/\/admin\/productos\/\d+/, { timeout: 15000 });
    await expect(page.locator('h1')).toContainText(uniqueName, { timeout: 10000 });
    await expect(page.getByText('Producto creado.')).toBeVisible();

    // Adding a size must keep the stock of the existing ones.
    await page.getByRole('checkbox', { name: 'L', exact: true }).check();
    await page.getByRole('button', { name: 'Guardar', exact: true }).first().click();
    await expect(page.getByText('Cambios guardados.')).toBeVisible({ timeout: 15000 });
    await page.reload();
    const rows = page.locator('.pf-variants tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.filter({ hasText: /^S/ }).getByRole('link')).toHaveText('10');
    await expect(rows.filter({ hasText: /^M/ }).getByRole('link')).toHaveText('15');
  });

  test('crear producto mínimo y renombrarlo sin cambiar su dirección', async ({ page }) => {
    const uniqueName = `Llavero Único ${Date.now()}`;
    await page.getByLabel('Nombre', { exact: true }).fill(uniqueName);
    await page.getByLabel('Precio', { exact: true }).fill('3500');
    await page.getByRole('button', { name: 'Crear producto' }).last().click();
    await expect(page.locator('h1')).toContainText(uniqueName, { timeout: 15000 });

    const storeLink = page.getByRole('link', { name: 'Ver en tienda' });
    const address = await storeLink.getAttribute('href');
    expect(address).toMatch(/^\/productos\/llavero-unico-\d+$/);
    await page.getByLabel('Nombre', { exact: true }).fill(`${uniqueName} nuevo`);
    await page.getByRole('button', { name: 'Guardar', exact: true }).first().click();
    await expect(page.getByText('Cambios guardados.')).toBeVisible({ timeout: 15000 });
    await expect(storeLink).toHaveAttribute('href', address!);
  });

  test('las fotos se achican antes de subirlas y se pueden reintentar', async ({ page }) => {
    // The upload is mocked: tests must not write to the shared image storage.
    let attempts = 0;
    let uploadedBytes = 0;
    await page.route('**/api/upload', async (route) => {
      attempts++;
      uploadedBytes = route.request().postDataBuffer()?.length ?? 0;
      if (attempts === 1) return route.fulfill({ status: 500, json: { error: 'Falló la subida' } });
      return route.fulfill({ json: { url: '/images/foto-de-prueba.webp', key: 'x' } });
    });
    const png = await page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 3000;
      canvas.height = 1500;
      const context = canvas.getContext('2d')!;
      for (let x = 0; x < 3000; x += 10) { context.fillStyle = `hsl(${x % 360} 80% 50%)`; context.fillRect(x, 0, 10, 1500); }
      return canvas.toDataURL('image/png').split(',')[1];
    });
    await page.getByTestId('product-photos').setInputFiles({ name: 'grande.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByRole('button', { name: 'Editar foto 1' })).toBeVisible();
    expect(attempts).toBe(2);
    expect(uploadedBytes).toBeLessThan(4 * 1024 * 1024);
  });

  test('avisa qué falta y no pierde los cambios al salir', async ({ page }) => {
    await page.getByLabel('Precio', { exact: true }).fill('1000');
    await page.getByRole('button', { name: 'Crear producto' }).first().click();
    await expect(page.getByText('Poné un nombre para el producto.')).toBeVisible();
    await expect(page.getByLabel('Nombre', { exact: true })).toBeFocused();
    await expect(page).toHaveURL('/admin/productos/new');

    await page.getByRole('link', { name: '← Productos' }).click();
    await page.getByRole('button', { name: 'Seguir editando' }).click();
    await expect(page.getByLabel('Precio', { exact: true })).toHaveValue('1000');
  });
});
