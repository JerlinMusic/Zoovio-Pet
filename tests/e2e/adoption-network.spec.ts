import { expect, test } from '@playwright/test';

test('Zoovio Adopta opens from the owner navigation and exposes the voluntary contact form', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('zoovio.navigation.compact', 'false'));
  await page.goto('/?demo=owner');

  if ((page.viewportSize()?.width ?? 0) < 1100) {
    await page.locator('#toggleModuleDrawerBtn').click();
  }
  const drawer = page.getByRole('navigation', { name: 'Navegación modular de Zoovio Pet' }).or(
    page.getByRole('dialog', { name: 'Navegación modular de Zoovio Pet' })
  );
  await drawer.getByRole('searchbox', { name: 'Filtrar secciones en el menú lateral' }).fill('Adopta');
  await drawer.getByRole('button', { name: 'Adopta', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Zoovio Adopta' })).toBeVisible();

  await page.getByRole('button', { name: 'Publicar mascota' }).click();
  await expect(page.getByRole('heading', { name: 'Publicar mascota en adopción' })).toBeVisible();

  // An incomplete draft must be rejected before any Firestore write.
  await page.getByRole('button', { name: 'Publicar en Zoovio Adopta', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Escribe un nombre válido para la mascota');

  const consent = page.getByRole('checkbox', { name: /Autorizo publicar mi teléfono/ });
  await consent.check();
  await expect(page.getByLabel('Teléfono / WhatsApp')).toBeVisible();

  await consent.uncheck();
  await expect(page.getByText('Tu teléfono no se mostrará.')).toBeVisible();
  await expect(page.getByLabel('Teléfono / WhatsApp')).toHaveCount(0);
});
