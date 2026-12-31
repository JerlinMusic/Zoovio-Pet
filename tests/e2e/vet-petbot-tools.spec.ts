import { expect, test } from '@playwright/test';

test('PetBot clínico filtra solo pacientes autorizados y abre la acción del paciente seleccionado', async ({ page }) => {
  await page.goto('/tests/fixtures/vet-petbot-tools.html');
  const tools = page.locator('.petbot-vet-tools');
  await expect(tools).toBeVisible();

  const search = tools.getByRole('searchbox', { name: 'Buscar pacientes autorizados' });
  const luna = tools.getByRole('button', { name: /Luna Demo/ });
  const milo = tools.getByRole('button', { name: /Milo Demo/ });

  // Search is accent-insensitive and filters the authorized patient list.
  await search.fill('lúna');
  await expect(luna).toBeVisible();
  await expect(milo).toHaveCount(0);
  await search.clear();

  // A patient without an active EMR grant is never exposed in the list.
  await expect(tools.getByRole('button', { name: /Nina No autorizada/ })).toHaveCount(0);
  await search.fill('nina');
  await expect(tools.getByText('No encontramos pacientes autorizados con esa búsqueda.')).toBeVisible();
  await search.clear();

  await luna.click();
  await milo.click();
  await expect(tools.getByText('2 de 4 pacientes seleccionados')).toBeVisible();
  await expect(tools.getByRole('heading', { name: /Luna Demo/ })).toBeVisible();
  await expect(tools.getByRole('heading', { name: /Milo Demo/ })).toBeVisible();

  const miloCard = tools.locator('article').filter({ has: tools.getByRole('heading', { name: /Milo Demo/ }) });
  await miloCard.getByRole('button', { name: 'Cargar informe' }).click();
  await expect(page.locator('[aria-label="Destino local"]')).toHaveText('laboratorio:demo_pet_milo');

  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
});
