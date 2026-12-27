import { test, expect } from '@playwright/test';

test('La raíz muestra directamente la única ventana de iniciar sesión, sin landing ni demostración', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#authGateWelcomeTitle')).toHaveText('Bienvenido a Zoovio Pet');
  await expect(page.locator('#gateEmailInput')).toBeVisible();
  await expect(page.locator('#backToLandingBtn')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'La salud de tu mascota, organizada y segura' })).toHaveCount(0);
  await expect(page.getByText('Demostración', { exact: true })).toHaveCount(0);
  await expect(page.locator('#launchOwnerDemoBtn')).toHaveCount(0);
  await expect(page.locator('#launchVetDemoBtn')).toHaveCount(0);
  await expect(page.locator('#launchStoreDemoBtn')).toHaveCount(0);
  await expect(page.locator('#openHelpFromLandingBtn')).toBeVisible();
  await expect(page.locator('#gatePhoneSignInBtn')).toContainText('Continuar con número de celular');
  await page.locator('#gatePhoneSignInBtn').click();
  await expect(page.locator('#gateSmsPhoneInput')).toBeVisible();
  await expect(page.locator('#gateSendSmsCodeBtn')).toBeVisible();
});

test('Acceso directo en /acceso y Market público sin sesión en /market', async ({ page }) => {
  await page.goto('/acceso');
  await expect(page.locator('#gateEmailInput')).toBeVisible();
  await page.goto('/market');
  await expect(page.locator('#gateEmailInput')).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('#gateEmailInput')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2)).toBe(true);
});
