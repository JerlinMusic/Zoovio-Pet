import { expect, test } from '@playwright/test';

test('mobile search stays anchored as results change and the keyboard reduces the visible viewport', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) > 600, 'Mobile search layout');
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  await page.locator('#headerContextualSearchBtn').click();
  const dialog = page.getByRole('dialog', { name: 'Buscar en Zoovio PET' });
  const input = dialog.getByRole('textbox');
  await expect(input).toBeFocused();
  const top = (await input.boundingBox())!.y;
  await input.fill('Resumen');
  await expect(dialog.getByRole('status')).toContainText('1 resultado');
  await expect(dialog.getByRole('button', { name: /^Resumen integral/ })).toBeVisible();
  expect(Math.abs((await input.boundingBox())!.y - top)).toBeLessThan(3);
  await input.fill('sin-coincidencias-987654');
  await expect(dialog.getByText('No encontramos coincidencias.')).toBeVisible();
  expect(Math.abs((await input.boundingBox())!.y - top)).toBeLessThan(3);

  // Model a keyboard that shrinks/pans the visual viewport but not the layout viewport.
  await page.evaluate(() => {
    const viewport = window.visualViewport!;
    Object.defineProperties(viewport, {
      height: { configurable: true, value: 330 },
      offsetTop: { configurable: true, value: 20 },
    });
    viewport.dispatchEvent(new Event('resize'));
    viewport.dispatchEvent(new Event('scroll'));
  });
  await expect.poll(async () => (await input.boundingBox())!.y).toBeGreaterThanOrEqual(20);
  expect((await input.boundingBox())!.y).toBeLessThan(70);
  await dialog.getByRole('button', { name: 'Limpiar búsqueda' }).click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('');
  const results = dialog.locator('.zds-search-results');
  await expect.poll(() => results.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
  const resultsBox = (await results.boundingBox())!;
  expect(resultsBox.y + resultsBox.height).toBeLessThanOrEqual(350);
  await input.fill('Resumen');
  await dialog.getByRole('button', { name: /^Resumen integral/ }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Salud de un vistazo' })).toBeVisible();
});
