import { expect, test } from '@playwright/test';

test('PetBot del tutor conserva el borrador con 503 y permite ir a citas sin reenviarlo', async ({ page }) => {
  let requests = 0;
  await page.route('**/api/petbot/chat', route => {
    requests++;
    return route.fulfill({ status: 503, json: { code: 'PETBOT_PROVIDER_UNAVAILABLE' } });
  });
  await page.goto('/tests/fixtures/petbot-provider-availability.html');
  await page.getByRole('button', { name: 'Abrir PetBot', exact: true }).click();
  const widget = page.getByRole('dialog', { name: 'PetBot IA', exact: true });
  const box = widget.getByRole('textbox', { name: 'Escribe tu mensaje para PetBot' });
  const input = '  Borrador de navegación, datos ficticios.  ';
  await box.fill(input);
  await box.press('Enter');
  await expect(widget.getByRole('alert')).toContainText('Tu pregunta sigue en el editor');
  await expect(box).toHaveValue(input);
  await expect(widget.locator('.petbot-msg-user')).toHaveCount(0);
  await widget.getByRole('button', { name: 'Ver citas', exact: true }).click();
  await expect(page.locator('[aria-label="Destino local"]')).toHaveText('reservas');
  expect(requests).toBe(1);
});

test('PetBot de clínica permite alternar a preguntas generales y volver a Trabajo clínico', async ({ page }) => {
  let requests = 0;
  await page.route('**/api/petbot/chat', route => {
    requests++;
    return route.fulfill({ status: 200, json: { reply: 'Respuesta general de prueba.' } });
  });
  await page.goto('/tests/fixtures/petbot-provider-availability.html?role=vet');
  await page.getByRole('button', { name: 'Abrir PetBot', exact: true }).click();
  const widget = page.getByRole('dialog', { name: 'PetBot IA', exact: true });
  const tools = widget.getByRole('region', { name: 'Herramientas locales de prueba' });
  await expect(tools).toBeVisible();

  await widget.getByRole('button', { name: 'Preguntas generales', exact: true }).click();
  const box = widget.getByRole('textbox', { name: 'Escribe tu mensaje para PetBot' });
  await expect(box).toBeVisible();
  await box.fill('¿Qué cuidados generales necesita un perro adulto?');
  await box.press('Enter');
  await expect(widget.getByText('Respuesta general de prueba.')).toBeVisible();
  expect(requests).toBe(1);

  await widget.getByRole('button', { name: 'Trabajo clínico', exact: true }).click();
  await expect(tools).toBeVisible();
});
