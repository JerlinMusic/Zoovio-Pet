import { expect, test } from '@playwright/test';

test('Visual Intelligence: contextual menu, multiword search and repeatable catalogue route', async ({page}) => {
  let geocodingRequests = 0;
  await page.route('**/api/maps/geocode-clinics', route => { geocodingRequests++; return route.abort(); });
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  await expect(page.locator('#zpDashboardTitle')).toBeVisible();
  const drawer = page.locator('#zoovioModuleDrawer');
  const openDrawer = async () => {
    if (await page.locator('#toggleModuleDrawerBtn').getAttribute('aria-expanded') === 'false') await page.locator('#toggleModuleDrawerBtn').click();
    await expect(drawer).toBeVisible();
  };
  await openDrawer();
  const search = drawer.getByRole('searchbox',{name:'Filtrar secciones en el menú lateral'});
  await search.fill('servicios catalogo');
  const catalog = drawer.getByRole('button',{name:'Catálogo de servicios',exact:true});
  await expect(catalog).toBeVisible();
  await catalog.click();
  await expect(page.locator('#serviceCatalogTitle')).toBeFocused();
  await openDrawer();
  if (await search.inputValue()) await search.fill('');
  await expect(catalog).toBeVisible();
  await catalog.click();
  await expect(page.locator('#serviceCatalogTitle')).toBeFocused();
  await expect(page.getByRole('group',{name:'Información adicional (opcional)'})).toBeVisible();
  await expect(page.locator('.care-booking-form')).toHaveAttribute('aria-busy','false');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBeTruthy();
  expect(geocodingRequests).toBe(0);
});

test('Visual Intelligence: disclosure controls identify and exclude collapsed tools from keyboard navigation', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  await page.locator('#launchVetDemoBtn').click();
  await expect(page.getByRole('region',{name:'Seguimiento operativo'})).toBeVisible();
  const drawer=page.locator('#zoovioModuleDrawer');
  if (await page.locator('#toggleModuleDrawerBtn').getAttribute('aria-expanded') === 'false') await page.locator('#toggleModuleDrawerBtn').click();
  const toggle=drawer.getByRole('button',{name:'Servicios especializados',exact:true});
  const panel=page.locator('#'+await toggle.getAttribute('aria-controls'));
  await expect(panel).toHaveAttribute('inert','');
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded','true');
  await expect(panel).not.toHaveAttribute('inert','');
  await expect(panel.getByRole('button',{name:'Laboratorio',exact:true})).toBeVisible();
  expect(await panel.evaluate(el => Math.max(...getComputedStyle(el).transitionDuration.split(',').map(parseFloat)))).toBeLessThan(0.001);
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(panel).toHaveAttribute('inert','');
  await expect(panel.getByRole('button',{name:'Laboratorio',exact:true})).toHaveCount(0);
});
