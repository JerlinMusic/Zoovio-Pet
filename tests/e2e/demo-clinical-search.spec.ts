import { expect, test } from '@playwright/test';

test('demo owner search opens the clinical sections for the current pet', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Demo Propietario', exact: true }).click();
  const pet = page.getByRole('heading', { name: 'Luna Demo', exact: true, level: 1 });
  await expect(pet).toBeVisible();

  const searchButton = page.getByRole('button', { name: 'Buscar en Zoovio PET', exact: true });
  const searchDialog = page.getByRole('dialog', { name: 'Buscar en Zoovio PET' });
  const healthNav = page.getByRole('navigation', { name: 'Secciones de Zoovio Health' });

  await searchButton.click();
  await searchDialog.getByRole('textbox').fill('Certificado Vacuna Antirrábica');
  await searchDialog.getByRole('button', { name: /^Certificado Vacuna Antirrábica/ }).click();
  await expect(healthNav.getByRole('button', { name: 'Documentos clínicos' })).toHaveAttribute('aria-current', 'page');
  await expect(pet).toBeVisible();

  await searchButton.click();
  await searchDialog.getByRole('textbox').fill('Control preventivo y refuerzo antirrábico');
  await searchDialog.getByRole('button', { name: /^Control preventivo y refuerzo antirrábico/ }).click();
  await expect(healthNav.getByRole('button', { name: 'Historial de salud' })).toHaveAttribute('aria-current', 'page');
  await expect(pet).toBeVisible();
});

test('the profile shortcut opens the passport of the selected demo pet', async ({ page }) => {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.goto('/');
  await page.getByRole('button', { name: 'Demo Propietario', exact: true }).click();
  const profile = page.locator('#activePetProfileSection');
  const openPassport = profile.locator('.bar > .controls').getByRole('button', { name: 'Identificación QR', exact: true });
  await expect(openPassport).toHaveCount(1);
  await openPassport.click();
  const luna = page.getByRole('heading', { name: 'Pasaporte digital inteligente de Luna Demo' });
  await expect(luna).toBeFocused();
  const inView = async () => luna.evaluate(el => {
    const rect = el.getBoundingClientRect();
    const header = document.querySelector('.institutional-header')?.getBoundingClientRect();
    return rect.top >= Math.max(0, header?.bottom ?? 0) && rect.bottom <= innerHeight;
  });
  await expect.poll(inView).toBe(true);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await openPassport.click();
  await expect(luna).toBeFocused();
  await expect.poll(inView).toBe(true);
  await profile.getByRole('button', { name: 'Milo Demo', exact: true }).click();
  await openPassport.click();
  await expect(page.getByRole('heading', { name: 'Pasaporte digital inteligente de Milo Demo' })).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Pasaporte digital inteligente de Luna Demo' })).toHaveCount(0);
  await expect.poll(() => page.locator('html').evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
});
