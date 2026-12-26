import { expect, test } from '@playwright/test';

test('mobile search opens centered and remains centered when the keyboard reduces the visible viewport', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) > 600, 'Mobile search layout');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  await page.locator('#headerContextualSearchBtn').click();

  const dialog = page.getByRole('dialog', { name: 'Buscar en Zoovio PET' });
  const input = dialog.getByRole('textbox');
  await expect(input).toBeFocused();

  const expectCentered = async () => {
    const bounds = await dialog.boundingBox();
    const viewport = await page.evaluate(() => ({
      width: window.innerWidth,
      height: window.visualViewport?.height ?? window.innerHeight,
      top: window.visualViewport?.offsetTop ?? 0,
    }));
    expect(bounds).not.toBeNull();
    expect(Math.abs(bounds!.x + bounds!.width / 2 - viewport.width / 2)).toBeLessThan(3);
    expect(Math.abs(bounds!.y + bounds!.height / 2 - (viewport.top + viewport.height / 2))).toBeLessThan(8);
    expect(bounds!.y).toBeGreaterThanOrEqual(viewport.top);
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(viewport.top + viewport.height + 1);
  };

  await expectCentered();
  await input.fill('Resumen');
  await expect(dialog.getByRole('status')).toContainText('1 resultado');
  await expect(dialog.getByRole('button', { name: /Resumen integral/ })).toBeVisible();
  await expectCentered();

  await input.fill('sin-coincidencias-987654');
  await expect(dialog.getByText('No encontramos coincidencias.')).toBeVisible();
  await expectCentered();

  // Simulate the iOS/Chrome visual viewport after the virtual keyboard opens.
  await page.evaluate(() => {
    const viewport = window.visualViewport!;
    Object.defineProperties(viewport, {
      height: { configurable: true, value: 330 },
      offsetTop: { configurable: true, value: 20 },
    });
    viewport.dispatchEvent(new Event('resize'));
    viewport.dispatchEvent(new Event('scroll'));
  });
  await expect.poll(async () => {
    const box = await dialog.boundingBox();
    return box ? Math.round(box.y + box.height / 2) : -1;
  }).toBe(185);
  await expectCentered();

  await dialog.getByRole('button', { name: 'Limpiar búsqueda' }).click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('');
  const results = dialog.locator('.zds-search-results');
  await expect.poll(() => results.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
  const resultsBox = (await results.boundingBox())!;
  expect(resultsBox.y + resultsBox.height).toBeLessThanOrEqual(350);

  await input.fill('Resumen');
  await dialog.getByRole('button', { name: /Resumen integral/ }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Salud de un vistazo' })).toBeVisible();
});
