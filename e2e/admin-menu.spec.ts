import { expect, test } from '@playwright/test';

test('el menú del admin abre la sección en uso y despliega las demás sin salir de la página', async ({ page }) => {
  await page.goto('/ingresar?callbackUrl=/admin/ventas?status=por-enviar');
  await page.getByLabel('Email').fill(process.env.E2E_ADMIN_EMAIL ?? 'admin@tienda.com');
  await page.getByLabel('Contraseña').fill(process.env.E2E_ADMIN_PASSWORD ?? 'admin123');
  await page.getByRole('button', { name: /iniciar sesión/i }).click();
  await page.waitForURL(/\/admin\/ventas/);

  const menu = page.getByRole('navigation', { name: 'Administración' });
  await expect(menu.locator('[aria-current="page"]')).toHaveText(/Por enviar/);

  await expect(menu.getByRole('link', { name: 'Medios de pago' })).toBeHidden();
  await menu.getByRole('button', { name: 'Opciones de Configuración' }).click();
  await expect(page).toHaveURL(/\/admin\/ventas/);
  await menu.getByRole('link', { name: 'Medios de pago' }).click();
  await page.waitForURL(/medios-pago/);
  await expect(menu.locator('[aria-current="page"]')).toHaveText('Medios de pago');
});
