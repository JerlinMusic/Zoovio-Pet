import { expect, test } from '@playwright/test';

test('owner sees the Bogotá deadline and cannot confirm online cancellation after it passes', async ({ page }) => {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.clock.setFixedTime(new Date('2026-12-07T12:00:00Z'));
  await page.goto('/');
  await page.getByRole('button', { name: 'Demo Propietario', exact: true }).click();
  await page.getByRole('button', { name: /Ver cita de hoy/ }).first().click();
  const appointment = page.locator('article[id^="booking-appointment-"]').filter({ hasText: 'Luna Demo' }).first();
  const status = appointment.locator('.zt-status-badge');
  await expect(status).toHaveText('Confirmada');
  await expect(status.locator('svg')).toHaveCount(1);
  const deadline = appointment.locator('time[datetime="2026-12-07T11:30:00-05:00"]');
  await expect(deadline).toContainText('11:30');
  await expect(appointment).toContainText('(hora de Bogotá)');
  const cancel = appointment.getByRole('button', { name: 'Cancelar', exact: true });
  const reschedule = appointment.getByRole('button', { name: 'Reprogramar', exact: true });
  await expect(reschedule).toBeVisible();
  await cancel.click();
  const confirm = appointment.getByRole('button', { name: 'Sí, cancelar', exact: true });
  await expect(confirm).toBeVisible();
  await page.clock.setFixedTime(new Date('2026-12-07T16:30:00.001Z'));
  await confirm.click();
  await expect(page.getByText('Ya terminó el plazo para cancelar en línea. Contacta a la clínica.', { exact: true })).toBeVisible();
  await expect(status).toHaveText('Confirmada');
  await expect(appointment).toContainText('El plazo para cancelar en línea terminó el');
  await expect(cancel).toHaveCount(0);
  await expect(reschedule).toHaveCount(0);
});

test('a pending request is distinguishable and can be cancelled within the shown deadline', async ({ page }) => {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.clock.setFixedTime(new Date('2026-12-07T12:00:00Z'));
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  await page.getByRole('region', { name: 'Accesos rápidos', exact: true })
    .getByRole('button', { name: /^Citas y chat con la clínica/ }).click();
  const catalog = page.locator('[aria-labelledby="serviceCatalogTitle"]');
  const generalConsult = catalog.locator('button.care-service-item').filter({ hasText: 'Consulta médica general' });
  if (await generalConsult.getAttribute('aria-pressed') !== 'true') await generalConsult.click();
  await catalog.getByLabel('Fecha deseada').fill('2026-12-08');
  const reason = 'Solicitud sintética del plazo de cancelación';
  await catalog.getByLabel('Motivo / detalle de la reserva').fill(reason);
  await catalog.getByRole('radiogroup', { name: 'Horarios disponibles' })
    .getByRole('button', { name: /\bLibre\b/ }).first().click();
  await catalog.getByRole('button', { name: 'Solicitar cita', exact: true }).click();

  const row = page.getByRole('article').filter({ hasText: reason });
  const status = row.locator('.zt-status-badge');
  await expect(status).toHaveText('Pendiente por confirmar');
  await expect(status.locator('svg')).toHaveCount(1);
  await expect(row).toContainText('La clínica aún no confirma esta solicitud.');
  await expect(row).toContainText('Puedes cancelar en línea hasta el');
  await row.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await row.getByRole('button', { name: 'Sí, cancelar', exact: true }).click();
  await expect(status).toHaveText('Cancelada');
  await expect(row.getByRole('button', { name: 'Cancelar', exact: true })).toHaveCount(0);
});
