import { expect, test } from '@playwright/test';

test('Zoovio Adopta opens from the owner navigation and exposes the voluntary contact form', async ({ page }) => {
  await page.goto('/');
  await page.goto('/?demo=owner');

  await page.getByRole('button', { name: 'Adopta', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Encuentra un nuevo hogar' })).toBeVisible();

  await page.getByRole('button', { name: 'Publicar mascota' }).click();
  await expect(page.getByRole('heading', { name: 'Datos de la mascota' })).toBeVisible();

  const consent = page.getByRole('checkbox', { name: /Autorizo publicar mi teléfono/ });
  await consent.check();
  await expect(page.getByLabel('Teléfono')).toBeVisible();
  await expect(page.getByLabel('Medio de contacto')).toHaveValue('whatsapp');

  await consent.uncheck();
  await expect(page.getByText('Tu teléfono no se mostrará.')).toBeVisible();
  await expect(page.getByLabel('Teléfono')).toHaveCount(0);
});
