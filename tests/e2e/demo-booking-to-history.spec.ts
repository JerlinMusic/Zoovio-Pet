import { expect, test } from '@playwright/test';

test('Demo: tutor solicita, clínica confirma y el tutor ve el registro de la consulta', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-07T12:00:00Z'));
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  const nav = page.getByRole('region', { name: 'Accesos rápidos', exact: true });
  await nav.getByRole('button', { name: /^Citas y chat con la clínica/ }).click();
  const catalog = page.locator('[aria-labelledby="serviceCatalogTitle"]');
  const reason = 'Motivo sintético del recorrido completo';
  const record = 'Consulta clínica sintética del recorrido completo';
  const generalConsult = catalog.locator('button.care-service-item').filter({ hasText: 'Consulta médica general' });
  if (await generalConsult.getAttribute('aria-pressed') !== 'true') await generalConsult.click();
  await catalog.getByLabel('Motivo / detalle de la reserva').fill(reason);
  await catalog.getByRole('radiogroup', { name: 'Horarios disponibles' }).getByRole('button', { name: /\bLibre\b/ }).first().click();
  await catalog.getByRole('button', { name: 'Solicitar cita', exact: true }).click();
  const ownerRequest = page.getByRole('article').filter({ hasText: reason });
  await expect(ownerRequest).toContainText('Pendiente por confirmar');
  await expect(ownerRequest.getByRole('button', { name: 'Confirmar cita', exact: true })).toHaveCount(0);

  await page.locator('#demoSwitchVetBtn').click();
  const queue = page.getByRole('region', { name: 'Agenda de atención' });
  const request = queue.getByRole('article').filter({ hasText: reason });
  await expect(request).toContainText('Luna Demo');
  await request.getByRole('button', { name: 'Confirmar', exact: true }).click();
  await expect(request).toContainText(/Confirmada/i);
  await request.getByRole('button', { name: 'Abrir consulta', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Información de la cita de origen' })).toContainText(reason);
  const form = page.locator('.zws-consult-form');
  await form.getByLabel(/Título clínico de la consulta/).fill(record);
  await form.getByLabel('Estado de la consulta').selectOption('finalizado');
  for (let step = 0; step < 3; step++) await form.getByRole('button', { name: 'Continuar', exact: true }).click();
  await form.getByLabel('Confirmo que revisé la información del paciente.').check();
  await form.getByRole('button', { name: 'Finalizar y publicar en Zoovio Health', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Continuidad de la atención' })).toContainText(record);

  await page.locator('#demoSwitchOwnerBtn').click();
  const home = page.getByRole('button', { name: 'Volver al inicio', exact: true });
  if (await home.isVisible()) await home.click();
  await nav.getByRole('button', { name: /^Citas y chat con la clínica/ }).click();
  await expect(ownerRequest).toContainText(/Confirmada/i);
  await home.click();
  await nav.getByRole('button', { name: /^Expediente e historial/ }).click();
  const health = page.locator('#expedienteSection');
  await health.getByRole('button', { name: 'Historial de salud', exact: true }).click();
  await expect(health.getByText(record, { exact: true }).first()).toBeVisible();
});
