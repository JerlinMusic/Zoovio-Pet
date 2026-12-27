import { test, expect } from '@playwright/test';

test('La raíz vuelve a mostrar directamente la ventana de acceso anterior', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#gateEmailInput')).toBeVisible();
  await expect(page.locator('#backToLandingBtn')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'La salud de tu mascota, organizada y segura' })).toHaveCount(0);
});

test('Landing pública en /conocer, con Market explorable sin sesión', async ({ page }) => {
  await page.goto('/conocer');
  await expect(page.getByRole('heading', { name: 'La salud de tu mascota, organizada y segura' })).toBeVisible();
  await expect(page.locator('#gateEmailInput')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Zoovio Market, abierto para explorar' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Explorar Market sin cuenta/ })).toHaveAttribute('href', '/market');
  await expect(page.locator('#launchOwnerDemoBtn')).toBeVisible();
  await page.locator('#landingAccessBtn').click();
  await expect(page).toHaveURL(/\/acceso$/);
  await expect(page.locator('#gateEmailInput')).toBeVisible();
});

test('Acceso directo en /acceso y landing sin desborde móvil', async ({ page }) => {
  await page.goto('/acceso');
  await expect(page.locator('#gateEmailInput')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/conocer');
  await expect(page.getByRole('heading', { name: 'La salud de tu mascota, organizada y segura' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2)).toBe(true);
});
