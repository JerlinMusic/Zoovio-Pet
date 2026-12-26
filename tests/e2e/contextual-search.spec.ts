import { expect, test } from '@playwright/test';

test('the tutor can find and open the catalog and other sections using everyday terms', async ({ page }) => {
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  const open = () => page.locator('#headerContextualSearchBtn').click();
  const searchTrigger = page.locator('#headerContextualSearchBtn');
  await expect(searchTrigger).toBeVisible();
  await expect(searchTrigger).not.toContainText('Buscar');
  await expect(searchTrigger.locator('svg')).toHaveCount(1);
  const alertsTrigger = page.locator('#openPushAlertsBtn');
  if (await alertsTrigger.count()) {
    await expect(alertsTrigger).not.toContainText('Alertas');
    await expect(alertsTrigger.locator('svg')).toHaveCount(1);
    const badge = alertsTrigger.locator('.header-alerts-badge');
    if (await badge.count()) await expect(badge).toHaveText(/^\\d+$/);
  }
  const dialog = page.getByRole('dialog', { name: 'Buscar en Zoovio PET' });
  const input = dialog.getByRole('textbox');
  await open();
  for (const term of ['Catálogo', 'catalogo', 'servicio', '¿Dónde está el catálogo?', 'catalgo']) {
    await input.fill(term);
    await expect(dialog.locator('.zds-search-result').first()).toContainText('Catálogo de servicios');
  }
  await dialog.getByRole('button', { name: /Catálogo de servicios/ }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('#serviceCatalogTitle')).toBeFocused();
  await open();
  await input.fill('croquetas');
  await expect(dialog.getByRole('button', { name: /Alimentación y dieta/ })).toBeVisible();
  await input.fill('odontograma');
  await expect(dialog.getByText('No encontramos coincidencias.')).toBeVisible();
});

test('the clinic catalog opens the clinic view, with clinical aliases and no tutor links', async ({ page }) => {
  await page.goto('/');
  await page.locator('#launchVetDemoBtn').click();
  const open = () => page.locator('#headerContextualSearchBtn').click();
  const dialog = page.getByRole('dialog', { name: 'Buscar en Zoovio PET' });
  const input = dialog.getByRole('textbox');
  await open();
  await input.fill('catalogo');
  await expect(dialog.locator('.zds-search-result').first()).toContainText('Catálogo de servicios veterinarios');
  await dialog.getByRole('button', { name: /Catálogo de servicios veterinarios/ }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('#zvCatalogTitle')).toBeFocused();
  await open();
  await input.fill('rayos x');
  await expect(dialog.getByRole('button', { name: /Imagenología diagnóstica/ })).toBeVisible();
  await input.fill('mascota perdida');
  await expect(dialog.getByText('No encontramos coincidencias.')).toBeVisible();
});
