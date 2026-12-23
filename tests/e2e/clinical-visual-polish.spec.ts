import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Demo Veterinaria', exact: true }).click();
});

test('clinic shows an unambiguous active patient and shared appointment status', async ({ page }) => {
  const patient = page.getByRole('group', { name: 'Paciente activo', exact: true });
  await expect(patient).toBeVisible();
  await expect(patient.getByText('Paciente activo', { exact: true })).toBeVisible();
  const clinicalHome = page.getByRole('region', { name: /Tu jornada clínica/ });
  await expect(clinicalHome.getByRole('button', { name: 'Nueva consulta' })).toBeVisible();
  const summary = page.getByRole('region', { name: 'Agenda de atención' });
  await expect(summary.getByText('Confirmada', { exact: true })).toBeVisible();
  await summary.getByRole('button', { name: 'Abrir agenda', exact: true }).click();
  await expect(page.getByText('Confirmada', { exact: true }).first()).toBeVisible();
});

test('agenda empty state can clear filters without changing the reference date or week', async ({ page }) => {
  await page.getByRole('button', { name: 'Abrir agenda', exact: true }).click();
  const reference = page.getByLabel('Fecha referencia');
  const originalDate = await reference.inputValue();
  await page.getByText('Filtros de agenda', { exact: true }).click();
  const branch = page.getByRole('combobox', { name: 'Sede', exact: true });
  await branch.selectOption('demo_branch_norte');
  await expect(page.getByText('No hay citas para esta sede en esta semana.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Quitar filtros', exact: true }).click();
  await expect(branch).toHaveValue('');
  await expect(page.locator('summary').filter({ hasText: 'Filtros de agenda' })).toBeFocused();
  await expect(reference).toHaveValue(originalDate);
  await expect(page.getByRole('button', { name: 'Semana', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Control dermatológico preventivo (Demo)', { exact: true })).toBeVisible();
});

test('the block list displays the same Spanish labels as the editor', async ({ page }) => {
  await page.getByRole('button', { name: 'Abrir agenda', exact: true }).click();
  await page.getByRole('button', { name: 'Bloquear horario', exact: true }).click();
  const type = page.getByRole('combobox', { name: 'Tipo de bloqueo', exact: true });
  await type.selectOption('urgencias');
  await expect(type.locator('option:checked')).toHaveText('Franja reservada para urgencias');
  await page.getByRole('button', { name: 'Guardar bloqueo', exact: true }).click();
  await expect(page.getByText('Bloqueada · Franja reservada para urgencias', { exact: true })).toBeVisible();
});
