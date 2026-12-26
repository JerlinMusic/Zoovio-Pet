import { expect, test } from '@playwright/test';

test('owner applies shortcut selections and editable card order only on confirmation', async ({ page }) => {
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  const customize = page.getByRole('button', { name: 'Personalizar accesos rápidos' });
  const editor = page.getByRole('region', { name: 'Organiza tu espacio' });
  const apply = editor.getByRole('button', { name: 'Aplicar', exact: true });
  const quick = page.getByRole('region', { name: 'Accesos rápidos', exact: true });
  const tiles = quick.locator('.zp-quick-tile');
  const layout = page.locator('.zds-dashboard-layout');
  const pets = editor.getByRole('checkbox', { name: 'Mis mascotas', exact: true });
  const settings = 'zds.dashboard.v1.demo';

  await expect(customize).toHaveCSS('background-image', /linear-gradient/);
  const closedFinish = await customize.evaluate(el => getComputedStyle(el).backgroundImage);
  await customize.click();
  await page.mouse.move(0, 0);
  await expect(customize).toHaveAttribute('aria-expanded', 'true');
  await expect(customize).not.toHaveCSS('background-image', closedFinish);
  await expect(editor.getByText('Seis al empezar', { exact: false })).toBeVisible();
  for (const name of ['Restablecer diseño', 'Cancelar']) {
    await expect(editor.getByRole('button', { name, exact: true })).toHaveCSS('background-image', closedFinish);
  }
  await expect(editor.getByRole('checkbox', { name: 'Accesos rápidos', exact: true })).toHaveCount(0);
  await expect(editor.getByRole('button', { name: 'Bajar Accesos rápidos' })).toHaveCount(0);
  await expect(editor.getByRole('button', { name: 'Subir Alertas y seguimiento' })).toBeDisabled();
  await expect(apply).toHaveCount(0);
  await pets.uncheck();
  await expect(apply).toBeVisible();
  await expect(apply).not.toHaveCSS('background-image', closedFinish);
  await pets.check();
  await expect(apply).toHaveCount(0);
  const expediente = editor.getByRole('checkbox', { name: 'Expediente e historial', exact: true });
  const tile = quick.getByRole('button', { name: /^Expediente e historial/ });
  await expediente.uncheck();
  await expect(tile).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key), settings)).toBeNull();
  await editor.getByRole('button', { name: 'Cancelar' }).click();
  await expect(editor).toHaveCount(0);
  await expect(customize).toBeFocused();
  await expect(tile).toBeVisible();

  await customize.click();
  for (const name of ['Alimentación y dieta', 'Calendario unificado', 'Extraviada y emergencias']) {
    await editor.getByRole('checkbox', { name, exact: true }).check();
  }
  const passport = editor.getByRole('checkbox', { name: 'Identificación QR', exact: true });
  await expect(editor.getByText('9 de 9 seleccionados')).toBeVisible();
  await expect(passport).toBeDisabled();
  await expect(tiles).toHaveCount(6);
  await expediente.uncheck();
  await passport.check();
  await editor.getByRole('button', { name: 'Subir Mis mascotas' }).click();
  await apply.click();
  await expect(tiles).toHaveCount(9);
  await expect(tile).toHaveCount(0);
  await expect(quick.getByRole('button', { name: /^Identificación QR/ })).toBeVisible();
  await expect(layout.locator(':scope > section').first()).toHaveAccessibleName(/Mis mascotas/);
  await expect(page.locator('.zp-dashboard-overview + section')).toHaveAccessibleName('Accesos rápidos');
  await expect(page.getByText('Cambios guardados en este dispositivo.')).toBeVisible();
  await expect(customize).toBeFocused();

  await page.reload();
  await page.locator('#launchOwnerDemoBtn').click();
  await expect(tiles).toHaveCount(9);
  await expect(tile).toHaveCount(0);
});

test('legacy settings cannot hide quick links after reload', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('zds.dashboard.v1.demo', JSON.stringify({
      order: ['pets', 'quick', 'alerts'], hidden: ['quick'], favorites: ['nutricion'],
    }));
  });
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  const quick = page.getByRole('region', { name: 'Accesos rápidos', exact: true });
  await expect(quick).toBeVisible();
  await expect(quick.locator('.zp-quick-tile')).toHaveCount(7);
  await expect(quick.getByRole('button', { name: /^Alimentación y dieta/ })).toBeVisible();
});

test('owner shortcuts sit directly below the health summary without crowding its header', async ({page}) => {
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  const summary = page.locator('.zp-dashboard-overview');
  const actions = page.getByRole('group', { name: 'Acciones de salud' });
  const prepare = actions.getByRole('button', { name: 'Preparar consulta', exact: true });
  const quick = page.getByRole('region', { name: 'Accesos rápidos', exact: true });
  const customize = quick.getByRole('button', { name: 'Personalizar accesos rápidos', exact: true });
  await expect(page.getByRole('heading', { name: 'Hola, aquí está tu resumen', exact: true })).toBeVisible();
  await expect(actions.getByRole('button')).toHaveCount(1);
  await expect(summary.getByRole('button', { name: 'Personalizar accesos rápidos' })).toHaveCount(0);
  await expect(page.locator('.zp-dashboard-overview + section')).toHaveAccessibleName('Accesos rápidos');
  for (const width of [320,390,700,1280]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(prepare).toBeVisible();
    await expect(customize).toBeVisible();
    const a = (await summary.boundingBox())!;
    const b = (await quick.boundingBox())!;
    expect(b.y).toBeGreaterThanOrEqual(a.y + a.height);
    expect((await customize.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }
  await customize.click();
  await expect(quick.getByRole('region', { name: 'Organiza tu espacio' })).toBeVisible();
});

test('one shortcut grid keeps six defaults and saves an intentionally empty selection', async ({ page }) => {
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  const quick = page.getByRole('region', { name: 'Accesos rápidos', exact: true });
  const tiles = quick.locator('.zp-quick-tile');
  await expect(quick).toHaveCount(1);
  await expect(tiles).toHaveCount(6);
  await expect(tiles.locator('strong')).toHaveText([
    'Expediente e historial', 'Vacunas y desparasitación', 'Mascotas, ID y cuidadores',
    'Tratamientos y dosis', 'Peso y bienestar', 'Citas y chat con la clínica',
  ]);
  await expect(page.getByRole('navigation', {name: 'Navegación rápida de la demo'})).toHaveCount(0);
  const customize = page.getByRole('button', { name: 'Personalizar accesos rápidos', exact: true });
  const editor = page.getByRole('region', { name: 'Organiza tu espacio' });
  await customize.click();
  for (const label of await tiles.locator('strong').allTextContents()) {
    await editor.getByRole('checkbox', { name: label, exact: true }).uncheck();
  }
  await expect(tiles).toHaveCount(6);
  await editor.getByRole('button', { name: 'Aplicar', exact: true }).click();
  await expect(tiles).toHaveCount(0);
  await expect(quick).toContainText('Todas las secciones siguen en el menú.');
  await page.reload();
  await page.locator('#launchOwnerDemoBtn').click();
  await expect(tiles).toHaveCount(0);
  await page.getByRole('button', { name: 'Buscar en Zoovio PET', exact: true }).click();
  const search = page.getByRole('dialog', { name: 'Buscar en Zoovio PET' });
  await search.getByRole('textbox').fill('Vacunas y desparasitación');
  await search.getByRole('button', { name: /^Vacunas y desparasitación/ }).click();
  await expect(page.getByRole('heading', { name: 'Vacunación clínica de Luna Demo' })).toBeVisible();
  await page.getByRole('button', { name: 'Volver al inicio', exact: true }).click();
  await expect(tiles).toHaveCount(0);
  await customize.click();
  await editor.getByRole('button', { name: 'Restablecer diseño', exact: true }).click();
  await editor.getByRole('button', { name: 'Aplicar', exact: true }).click();
  await expect(tiles).toHaveCount(6);
});
