import { expect, test, type Page } from '@playwright/test';

async function search(page: Page, query: string, result: RegExp) {
  await page.locator('#headerContextualSearchBtn').click();
  const dialog = page.getByRole('dialog', { name: 'Buscar en Zoovio PET' });
  await dialog.getByRole('textbox').fill(query);
  await dialog.getByRole('button', { name: result }).click();
  await expect(dialog).toHaveCount(0);
}

test('demo owner sections no longer return to the overview and lost reports stay private', async ({ page }) => {
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  await search(page, 'Mascotas, ID y cuidadores', /^Mascotas, ID y cuidadores/);
  await expect(page.locator('.zp-pets-grid')).toBeVisible();
  await search(page, 'Alimentación y dieta', /^Alimentación y dieta/);
  await expect(page.locator('#zpNutritionTitle')).toBeVisible();
  await search(page, 'Peso y diario', /^Peso y diario/);
  await expect(page.locator('#zpWellnessDiaryTitle')).toBeVisible();
  await search(page, 'Extraviada y emergencias', /^Extraviada y emergencias/);
  await page.getByLabel(/Barrio o zona aproximada/).fill('Parque ficticio');
  await page.getByRole('button', { name: 'Simular alerta de extravío' }).click();
  await expect(page.getByText(/Alerta simulada en esta sesión/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Copiar enlace|Ver ficha pública/ })).toHaveCount(0);
  await page.locator('#demoResetBtn').click();
  await search(page, 'Extraviada y emergencias', /^Extraviada y emergencias/);
  await expect(page.getByRole('button', { name: 'Simular alerta de extravío' })).toBeVisible();
});

test('demo notification settings and preparation stay in memory without calling real delivery', async ({ page }) => {
  const outgoing: string[] = [];
  await page.context().route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1') {
      if (/^\/api\//.test(url.pathname) && route.request().method() !== 'GET') outgoing.push(url.pathname);
      return route.continue();
    }
    if (/firestore\.googleapis|fcmregistration|google\.identity/.test(url.hostname) &&
        /Commit|Write|fcmregistration|signUp/.test(url.href)) outgoing.push(url.hostname);
    return route.abort();
  });
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  await page.locator('#openPushAlertsBtn').click();
  const alerts = page.getByRole('dialog', { name: 'Centro de notificaciones' });
  await alerts.getByText('Preferencias de recordatorios (demo)', { exact: true }).click();
  await expect(alerts.getByText(/No solicitan permisos/)).toBeVisible();
  await alerts.getByLabel('Antelación de vacunas').selectOption('14');
  await alerts.getByLabel('Recordatorios de vacunas', { exact: true }).uncheck();
  await expect(alerts.getByLabel('Antelación de vacunas')).toBeDisabled();
  await alerts.getByLabel('Antelación de citas').selectOption('60');
  await expect(alerts.getByText(/Ejemplo de aviso de cita:/)).toBeVisible();
  await alerts.getByRole('button', { name: 'Cerrar panel de notificaciones' }).click();

  await page.locator('.zp-dashboard').getByRole('button', { name: 'Preparar consulta', exact: true }).click();
  const prep = page.getByRole('dialog', { name: /Preparar consulta/ });
  await prep.locator('#prepTargetClinicSelect').selectOption('demo_clinic_alba');
  await prep.locator('#prepReasonInput').fill('Ensayo ficticio de preparación');
  await prep.getByRole('button', { name: /Simular envío a Clínica/ }).click();
  await expect(prep.getByText(/guardados solo en ambos perfiles de esta demo/)).toBeVisible();
  await expect(prep.locator('#sendConsultPrepToClinicBtn')).toBeDisabled();
  await prep.getByRole('button', { name: 'Cerrar ventana de preparación de consulta' }).click();

  await page.locator('#demoSwitchVetBtn').click();
  await page.locator('#openPushAlertsBtn').click();
  await expect(alerts.getByText('Preferencias de recordatorios (demo)', { exact: true })).toHaveCount(0);
  await expect(alerts.getByText(/mensaje\(s\) sin leer/).first()).toBeVisible();
  await alerts.getByRole('button', { name: 'Abrir Luna Demo', exact: true }).click();
  await expect(page.locator('.chat-msg').getByText('Preparación de consulta (demo): Ensayo ficticio de preparación', { exact: true })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Grabar nota de voz' })).toHaveCount(0);
  await page.getByRole('button', { name: /Marcar como leído/ }).click();
  await expect(page.getByRole('button', { name: /Marcar como leído/ })).toHaveCount(0);
  await search(page, 'Agenda profesional', /^Agenda profesional/);
  await expect(page.getByRole('heading', { name: 'Agenda profesional', exact: true }).first()).toBeVisible();
  expect(outgoing).toEqual([]);
});
