import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
});

test('el motivo cambia con el servicio seleccionado y las notas se conservan', async ({ page }) => {
  await page.getByRole('region', { name: 'Accesos rápidos', exact: true }).getByRole('button', { name: /^Citas y chat con la clínica/ }).click();
  const catalog = page.locator('[aria-labelledby="serviceCatalogTitle"]');
  const reason = catalog.getByLabel('Motivo / detalle de la reserva');
  const notes = catalog.getByLabel(/Notas o síntomas previos/);
  const generalConsult = catalog.locator('button.care-service-item').filter({ hasText: 'Consulta médica general' });
  if (await generalConsult.getAttribute('aria-pressed') !== 'true') await generalConsult.click();
  await expect(reason).toHaveValue('Consulta médica general');
  await notes.fill('Nota ficticia que no debe perderse');
  await catalog.locator('button.care-service-item').filter({ hasText: 'Refuerzo de vacunación' }).click();
  await expect(catalog.locator('button.care-service-item').filter({ hasText: 'Refuerzo de vacunación' })).toHaveAttribute('aria-pressed', 'true');
  await expect(notes).toHaveValue('Nota ficticia que no debe perderse');
  await reason.fill('Detalle adicional de prueba');
  await expect(reason).toHaveValue('Detalle adicional de prueba');
});

test('la ficha y el menú del tutor abren Prevención en la demo', async ({ page }) => {
  const vaccination = page.getByRole('heading', { name: 'Vacunación clínica de Luna Demo' });
  const deworming = page.getByRole('heading', { name: 'Control de desparasitación interna y externa' });
  await page.getByRole('region', { name: 'Ficha sanitaria inteligente' })
    .getByRole('button', { name: /^Vacunación/ }).click();
  await expect(vaccination).toBeVisible();
  await expect(deworming).toBeVisible();
  await page.getByRole('button', { name: 'Volver al inicio', exact: true }).click();
  const openMenu = page.getByRole('button', { name: 'Abrir menú de módulos', exact: true });
  if (await openMenu.isVisible()) await openMenu.click();
  const drawer = page.locator('#zoovioModuleDrawer');
  const health = drawer.getByRole('button', { name: 'Salud', exact: true });
  if (await health.getAttribute('aria-expanded') === 'false') await health.click();
  await drawer.getByRole('button', { name: 'Vacunas y desparasitación', exact: true }).click();
  await expect(vaccination).toBeVisible();
  await expect(deworming).toBeVisible();
  await page.getByRole('button', { name: 'Agendar refuerzo' }).click();
  await expect(page.getByRole('heading', { name: /Catálogo y agenda/ })).toBeVisible();
});
