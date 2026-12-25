import { expect, test } from '@playwright/test';

test.use({timezoneId:'America/Bogota'});

test('Experience Consolidation: preparation, follow-up and consultation retain patient boundaries', async ({page})=>{
  // In Bogotá it is still the previous calendar day after midnight UTC.
  await page.clock.setFixedTime(new Date('2026-12-05T02:00:00Z'));
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  const day=page.getByRole('region',{name:'Tu día con tu mascota'});
  await expect(day.getByRole('button',{name:/Ver cita de hoy.*Control dermatológico preventivo/})).toBeVisible();
  await page.locator('.zp-dashboard').getByRole('button',{name:'Preparar consulta',exact:true}).click();
  const modal=page.getByRole('dialog',{name:/Preparar consulta/});
  await modal.getByRole('button',{name:/Usar motivo de la cita:/}).click();
  await modal.locator('#prepReasonInput').fill('Observación del propietario');
  await modal.getByRole('button',{name:'Cerrar ventana de preparación de consulta'}).click();
  await page.locator('#demoSwitchVetBtn').click();
  await expect(page.getByRole('region',{name:'Seguimiento operativo'})).toBeVisible();
  await page.getByRole('region',{name:'Agenda de atención'}).getByRole('button',{name:'Abrir consulta'}).click();
  const source=page.getByRole('region',{name:'Información de la cita de origen'});
  await expect(source).toContainText('Control dermatológico preventivo (Demo)');
  await source.getByRole('button',{name:'Usar motivo registrado'}).click();
  const reason=page.getByPlaceholder('Motivo reportado por el tutor');
  await expect(reason).toHaveValue('Control dermatológico preventivo (Demo)');
  await reason.fill('Motivo clínico revisado');
  await page.locator('.zds-clinical-context').getByLabel('Cambiar paciente').selectOption('demo_pet_milo');
  await expect(source).toHaveCount(0);
  await expect(reason).toHaveValue('');
});
