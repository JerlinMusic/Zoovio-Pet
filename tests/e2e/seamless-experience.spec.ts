import { test, expect } from '@playwright/test';

test('Search keyboard journey retains controls, restores focus and preserves page position', async ({ page }) => {
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  const trigger = page.locator('#headerContextualSearchBtn');
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Buscar en Zoovio PET' });
  const input = dialog.getByRole('textbox', { name: 'Buscar en Zoovio PET' });
  const results = dialog.locator('.zds-search-result');
  await expect(input).toBeFocused();
  await expect(results.first()).toBeVisible();
  const offset = await page.evaluate(() => scrollY);
  await input.press('ArrowDown');
  await expect(results.first()).toBeFocused();
  await page.keyboard.press('End');
  await expect(results.last()).toBeFocused();
  await expect(input).toBeVisible();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowUp');
  await expect(input).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expect(await page.evaluate(() => scrollY)).toBe(offset);
});

test('Notifications use the accessible focus trap and restore workspace scroll lock', async ({ page }) => {
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  const trigger = page.locator('#openPushAlertsBtn');
  const original = await page.evaluate(() => document.body.style.overflow);
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Centro de notificaciones' });
  const close = dialog.getByRole('button', { name: 'Cerrar panel de notificaciones' });
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect.poll(() => dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expect(await page.evaluate(() => document.body.style.overflow)).toBe(original);
});
