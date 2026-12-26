import { expect, test } from '@playwright/test';

test('store demo exposes every management group and selects each workspace tab accessibly', async ({ page }) => {
  await page.goto('/');
  await page.locator('#launchStoreDemoBtn').click();

  await expect(page.locator('.zml-shell')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tu espacio comercial' })).toBeVisible();

  const nav = page.getByRole('navigation', { name: 'Menú de gestión de la tienda' });
  await expect(nav).toBeVisible();

  const groups = [
    { name: 'General', tabs: ['Perfil de la tienda'] },
    { name: 'Gestión comercial', tabs: ['Catálogo de productos', 'Servicios'] },
    { name: 'Operaciones', tabs: ['Pedidos', 'Logística y envíos'] },
    { name: 'Rendimiento', tabs: ['Ventas y métricas'] },
    { name: 'Zoovio Market', tabs: ['Vista pública de la tienda'] },
  ];

  for (const group of groups) {
    const toggle = nav.getByRole('button', { name: group.name, exact: true });
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const panel = nav.getByRole('tablist', { name: group.name });
    await expect(panel).toBeVisible();

    for (const label of group.tabs) {
      const tab = panel.getByRole('tab', { name: label, exact: true });
      await expect(tab).toBeVisible();
      await tab.click();
      await expect(tab).toHaveAttribute('aria-selected', 'true');
    }

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(panel).toBeHidden();
    await toggle.click();
    await expect(panel).toBeVisible();
  }

  await expect(nav.getByRole('tab', { name: 'Vista pública de la tienda' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
});

test('store navigation stays usable without horizontal overflow on a narrow mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto('/');
  await page.locator('#launchStoreDemoBtn').click();

  const nav = page.getByRole('navigation', { name: 'Menú de gestión de la tienda' });
  await expect(nav).toBeVisible();
  const commercial = nav.getByRole('button', { name: 'Gestión comercial', exact: true });
  if (await commercial.getAttribute('aria-expanded') !== 'true') await commercial.click();
  await expect(commercial).toHaveAttribute('aria-expanded', 'true');
  await nav.getByRole('tab', { name: 'Servicios', exact: true }).click();

  await expect.poll(() => page.evaluate(() =>
    document.documentElement.scrollWidth <= window.innerWidth + 1
  )).toBe(true);
  await expect(nav.getByRole('tab', { name: 'Servicios', exact: true })).toHaveAttribute('aria-selected', 'true');
});
