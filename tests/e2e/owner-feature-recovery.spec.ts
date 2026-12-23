import { expect, test } from '@playwright/test';

const fixture = '/tests/fixtures/owner-feature-recovery.html';

test('un chat temporalmente sin cargar conserva las reservas y se recupera por petición del tutor', async ({ page }) => {
  await page.goto(fixture);
  await expect(page.getByRole('alert')).toContainText('El módulo no terminó de cargar');
  await expect(page.getByRole('heading', { name: 'Mis citas y estado de reservas' })).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-chat-attempts', '1');

  const draft = page.getByLabel('Nota de reserva');
  await draft.fill('Nota aún sin guardar');
  const originalUrl = page.url();

  await page.getByRole('button', { name: 'Reintentar apertura' }).click();
  await expect(page.getByRole('heading', { name: 'Conversaciones activas' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(draft).toHaveValue('Nota aún sin guardar');
  await expect(page.locator('body')).toHaveAttribute('data-chat-attempts', '2');
  expect(page.url()).toBe(originalUrl);
});

test('si el módulo sigue sin estar disponible se mantiene la reserva y la recarga es explícita', async ({ page }) => {
  await page.goto(fixture + '?persistent');
  await expect(page.getByRole('alert')).toBeVisible();
  const draft = page.getByLabel('Nota de reserva');
  await draft.fill('Nota aún sin guardar');
  await page.getByRole('button', { name: 'Reintentar apertura' }).click();

  await expect(page.locator('body')).toHaveAttribute('data-chat-attempts', '2');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Recargar aplicación' })).toBeVisible();
  await expect(draft).toHaveValue('Nota aún sin guardar');
});
