import { expect, test, type Page } from '@playwright/test';

const SETTINGS = { paymentWhatsappEnabled: true, whatsappFloatingEnabled: true, whatsappNumber: '5493815550000', whatsappMessageTemplate: 'Hola' };

// The cookie notice asks for the settings too, and a test may end before the answer.
test.afterEach(({ page }) => page.unrouteAll({ behavior: 'ignoreErrors' }));

async function openPage(page: Page, path: string, cookiesAccepted: boolean) {
  await page.route('**/api/store-settings', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...await response.json(), ...SETTINGS } });
  });
  if (cookiesAccepted) await page.addInitScript(() => localStorage.setItem('cookies-accepted', 'true'));
  await page.goto(path);
  const button = page.getByRole('link', { name: 'Contactar por WhatsApp' });
  await expect(button).toBeVisible();
  if (!cookiesAccepted) await expect(page.locator('.cookie-bar')).toBeVisible();
  return button;
}

/** Parts of the button, corners included, that another element covers. */
const getCoveredPoints = (page: Page) => page.locator('.whatsapp-floating-button').evaluate((button) => {
  const { left, top, right, bottom } = button.getBoundingClientRect();
  const x = (left + right) / 2;
  const y = (top + bottom) / 2;
  return [[x, y], [x, top + 2], [x, bottom - 2], [left + 2, y], [right - 2, y]]
    .filter(([px, py]) => !button.contains(document.elementFromPoint(px, py))).length;
});

test.describe('Botón flotante de WhatsApp', () => {
  for (const [name, width, height] of [['celular', 390, 844], ['celular chico', 320, 568], ['límite del menú', 767, 900], ['escritorio', 1280, 800]] as const) {
    for (const cookiesAccepted of [true, false]) {
      test(`nada lo tapa en ${name}${cookiesAccepted ? '' : ' con el aviso de cookies'}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        const button = await openPage(page, '/', cookiesAccepted);
        expect(await getCoveredPoints(page)).toBe(0);
        const box = (await button.boundingBox())!;
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      });
    }
  }

  for (const width of [320, 390, 767, 1280]) {
    test(`al final de la página deja libres los enlaces del pie (${width} px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      const button = await openPage(page, '/', true);
      await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
      const box = (await button.boundingBox())!;
      const covered = await page.locator('footer a, .footer-legal a, .footer-legal p, .footer-legal span').evaluateAll((links, area) => links.filter((link) => Array.from(link.getClientRects()).some((rect) =>
        rect.left < area.x + area.width && rect.right > area.x && rect.top < area.y + area.height && rect.bottom > area.y)).map((link) => link.textContent), box);
      expect(covered).toEqual([]);
    });
  }

  test('queda debajo del carrito abierto', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openPage(page, '/', true);
    await page.locator('.header-mobile-bottom button').click();
    await expect.poll(() => getCoveredPoints(page)).toBe(5);
  });
});
