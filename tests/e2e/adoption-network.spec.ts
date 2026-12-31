import { expect, test } from '@playwright/test';

test('Zoovio Adopta opens from grouped owner navigation and exposes the voluntary contact form', async ({ page }) => {
  await page.goto('/?demo=owner');

  // Owner navigation progressively discloses sections under their parent group.
  await page.getByRole('button', { name: 'Citas y ayuda', exact: true }).click();
  await page.getByRole('button', { name: 'Adopta', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Zoovio Adopta' })).toBeVisible();

  await page.getByRole('button', { name: 'Publicar mascota', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Publicar mascota en adopción' })).toBeVisible();

  // Submission with an incomplete draft must fail validation before any Firestore write.
  await page.getByRole('button', { name: 'Publicar en Zoovio Adopta', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Escribe un nombre válido para la mascota');

  const consent = page.getByRole('checkbox', { name: /Autorizo publicar mi teléfono/ });
  await expect(consent).not.toBeChecked();
  await expect(page.getByText(/Tu teléfono no se mostrará/)).toBeVisible();
  await consent.check();
  await expect(page.getByLabel(/Teléfono \/ WhatsApp/)).toBeVisible();

  await consent.uncheck();
  await expect(page.getByText(/Tu teléfono no se mostrará/)).toBeVisible();
  await expect(page.getByLabel(/Teléfono \/ WhatsApp/)).toHaveCount(0);
});
