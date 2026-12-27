import { expect, test } from '@playwright/test';

test('demo clinic has one dashboard shortcut to the professional agenda on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Demo Veterinaria', exact: true }).click();

  const shortcuts = page.getByRole('group', { name: 'Acciones clínicas frecuentes', exact: true });
  await expect(shortcuts).toBeVisible();
  await expect(shortcuts.getByRole('button', { name: 'Agenda', exact: true })).toHaveCount(0);

  const summary = page.getByRole('region', { name: 'Agenda de atención', exact: true });
  await expect(summary.getByRole('group', { name: 'Filtrar agenda de atención' })).toBeVisible();
  const open = summary.getByRole('button', { name: 'Abrir agenda', exact: true });
  await expect(open).toHaveCount(1);
  await open.click();
  await expect(page.getByRole('heading', { name: 'Agenda profesional', exact: true })).toBeVisible();
  await expect.poll(() => page.locator('html').evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
});

test('clinic demo requires a new slot before saving a reschedule', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Demo Veterinaria', exact: true }).click();
  await page.getByRole('button', { name: 'Abrir agenda', exact: true }).click();
  const open = page.getByRole('button', { name: 'Reprogramar', exact: true });
  await open.click();
  const form = page.getByRole('group', { name: 'Reprogramar cita', exact: true });
  const save = form.getByRole('button', { name: 'Guardar reprogramación', exact: true });
  const time = form.getByLabel('Nueva hora');
  const originalTime = await time.inputValue();
  const changedTime = originalTime === '16:00' ? '16:15' : '16:00';
  await expect(save).toBeDisabled();
  await time.fill(changedTime);
  await expect(save).toBeEnabled();
  await time.fill(originalTime);
  await expect(save).toBeDisabled();
  await time.fill(changedTime);
  await expect.poll(() => page.locator('html').evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  await form.getByRole('button', { name: 'Cerrar sin guardar', exact: true }).click();
  await expect(form).toHaveCount(0);
  await open.click();
  await expect(time).toHaveValue(originalTime);
});

test('agenda lists registered sites and only the treating staff assigned to the selected site', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Demo Veterinaria', exact: true }).click();
  await page.getByRole('button', { name: 'Abrir agenda', exact: true }).click();
  await page.getByText('Filtros de agenda', { exact: true }).click();
  const site = page.getByRole('combobox', { name: 'Sede', exact: true });
  const professional = page.getByRole('combobox', { name: 'Profesional', exact: true });
  await expect(site.locator('option')).toHaveText(['Todas las sedes', 'Sede Principal Demo (Ciudad de ejemplo)', 'Sede Norte Demo (Ciudad de ejemplo)']);
  await expect(professional.locator('option')).toHaveText([
    'Todos los profesionales', 'Dr. Mateo Demo (Consulta general)', 'Dra. Sofía Demo (Dermatología)',
  ]);
  await site.selectOption('demo_branch_main');
  await professional.selectOption('demo_agenda_mateo');
  await expect(page.getByText('Control dermatológico preventivo (Demo)', { exact: true })).toBeVisible();
  await site.selectOption('demo_branch_norte');
  await expect(professional).toHaveValue('');
  await expect(professional.locator('option')).toHaveText(['Todos los profesionales', 'Dra. Sofía Demo (Dermatología)']);
  await expect(page.getByText('Control dermatológico preventivo (Demo)', { exact: true })).toHaveCount(0);
});
