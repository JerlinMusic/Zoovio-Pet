import { expect, test } from '@playwright/test';

test('Zero Friction: reuse appointment motivation without overwriting the owner draft', async ({page}) => {
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  await page.locator('.zp-dashboard').getByRole('button',{name:'Preparar consulta',exact:true}).click();
  const modal = page.getByRole('dialog',{name:/Preparar consulta/});
  const reason = modal.locator('#prepReasonInput');
  const suggestion = modal.getByRole('button',{name:/Usar motivo de la cita:/});
  await expect(suggestion).toBeVisible();
  const suggestedText = (await suggestion.innerText()).replace(/^Usar motivo de la cita:\s*/,'').trim();
  await suggestion.click();
  await expect(reason).toHaveValue(suggestedText);
  await expect(suggestion).toHaveCount(0);
  await reason.fill('Motivo personalizado de prueba');
  await expect(reason).toHaveValue('Motivo personalizado de prueba');
  await expect(suggestion).toHaveCount(0);
  const clinic = modal.locator('#prepTargetClinicSelect');
  await expect(clinic).toBeVisible();
  await clinic.selectOption('');
  await expect(modal.locator('#sendConsultPrepToClinicBtn')).toBeDisabled();
  await modal.locator('#prepSymptomsInput').fill('Observación sintética');
  await expect(clinic).toHaveValue('');
  await expect(modal.locator('#sendConsultPrepToClinicBtn')).toBeDisabled();
  await modal.getByRole('button',{name:'Cerrar ventana de preparación de consulta'}).click();
  await page.locator('.zp-dashboard').getByRole('button',{name:'Preparar consulta',exact:true}).click();
  await expect(reason).toHaveValue('Motivo personalizado de prueba');
});
