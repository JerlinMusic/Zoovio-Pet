import { expect, test } from '@playwright/test';

test('PetBot de clínica: revisa dos pacientes y abre una carga sin llamar a Gemini ni guardar', async ({ page }) => {
  const aiRequests: string[] = [];
  const writes: string[] = [];
  await page.route('**/api/petbot/**', route => {
    aiRequests.push(route.request().url());
    return route.abort();
  });
  await page.route('**/api/files/clinical/**', route => {
    if (route.request().method() !== 'GET') writes.push(route.request().url());
    return route.abort();
  });
  await page.goto('/');
  await page.locator('#launchVetDemoBtn').click();
  await page.getByRole('button', { name: 'Abrir PetBot', exact: true }).click();
  const petBot = page.getByRole('dialog', { name: 'PetBot IA', exact: true });
  const tools = petBot.getByRole('region', { name: 'Herramientas de clínica' });
  if ((page.viewportSize()?.width ?? 0) <= 540) {
    const badge = await petBot.locator('.petbot-role-tag').boundingBox();
    const actions = await petBot.locator('.petbot-header-controls').boundingBox();
    expect(badge).not.toBeNull();
    expect(actions).not.toBeNull();
    expect(badge!.y + badge!.height).toBeLessThanOrEqual(actions!.y);
  }
  const search = tools.getByRole('searchbox', { name: 'Buscar pacientes autorizados' });
  const luna = tools.getByRole('button', { name: /Luna Demo/ });
  const milo = tools.getByRole('button', { name: /Milo Demo/ });
  await search.fill('lúna');
  await expect(luna).toBeVisible();
  await expect(milo).toHaveCount(0);
  await luna.click();
  await search.clear();
  await milo.click();
  await expect(tools.getByText('2 de 4 pacientes seleccionados')).toBeVisible();
  await expect(tools.getByRole('heading', { name: /Luna Demo/ })).toBeVisible();
  await expect(tools.getByRole('heading', { name: /Milo Demo/ })).toBeVisible();
  await expect(tools.getByText('Vacunas:', { exact: true })).toHaveCount(2);
  await expect(petBot.getByRole('button', { name: /análisis OCR/ })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  const miloCard = tools.locator('article').filter({ has: page.getByRole('heading', { name: /Milo Demo/ }) });
  await miloCard.getByRole('button', { name: 'Cargar informe' }).click();
  await expect(petBot).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Laboratorio clínico veterinario' })).toBeVisible();
  await expect(page.getByLabel('Paciente seleccionado')).toHaveValue('demo_pet_milo');
  const file = page.getByLabel(/Adjuntar PDF \/ Imagen/);
  await file.setInputFiles({
    name: 'informe-ficticio.png',
    mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aG2sAAAAASUVORK5CYII=', 'base64'),
  });
  await expect(page.getByText('Adjunto verificado: informe-ficticio', { exact: false })).toBeVisible();
  expect(aiRequests).toEqual([]);
  expect(writes).toEqual([]);
  await page.locator('#demoSwitchOwnerBtn').click();
  await expect(page.getByRole('region', { name: 'Herramientas de clínica' })).toHaveCount(0);
});
