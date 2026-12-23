import { expect, test } from '@playwright/test';

test('a lazy clinic section reserves its content area while the navigation stays put', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route(/\/VetScheduleSection(?:-[^/]+\.js|\.tsx)(?:\?|$)/, async route => {
    await held;
    await route.continue();
  });
  try {
    await page.goto('/');
    await page.getByRole('button', { name: 'Demo Veterinaria', exact: true }).click();
    await page.getByRole('button', { name: 'Abrir agenda', exact: true }).click();
    const loading = page.getByRole('status').filter({ hasText: 'Cargando agenda clínica…' });
    await expect(loading).toBeVisible();
    await expect(loading).toHaveAttribute('data-layout', 'agenda');
    await expect(loading.locator('.zv-workspace-placeholder-filters i')).toHaveCount(3);
    const shell = loading.locator('..');
    const during = await shell.evaluate(el => ({ height: el.clientHeight, offset: el.getBoundingClientRect().top + window.scrollY }));
    expect(during.height).toBeGreaterThanOrEqual(280);
    release();
    const loaded = page.getByRole('heading', { name: 'Agenda profesional', exact: true });
    await expect(loaded).toBeVisible();
    await expect(loading).toHaveCount(0);
    const after = await loaded.evaluate(el => {
      const shell = el.closest('[data-workspace-content]')!;
      return { height: shell.clientHeight, offset: shell.getBoundingClientRect().top + window.scrollY };
    });
    expect(after.offset).toBeCloseTo(during.offset, 0);
    expect(after.height).toBeGreaterThanOrEqual(280);
  } finally {
    release();
  }
});

for (const section of [
  { button: 'Historia', layout: 'history', module: 'VetConsultationsTriageHistorySection', label: 'Cargando historial del paciente…' },
  { button: 'Exámenes', layout: 'documents', module: 'VetDiagnosticsLabImagingSection', label: 'Cargando documentos clínicos…' },
] as const) {
  test(`loading ${section.layout} reserves a section-specific outline`, async ({ page }) => {
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    await page.route(new RegExp(`/${section.module}(?:-[^/]+\\.js|\\.tsx)(?:\\?|$)`), async route => {
      await held;
      await route.continue();
    });
    try {
      await page.goto('/');
      await page.getByRole('button', { name: 'Demo Veterinaria', exact: true }).click();
      const context = page.getByRole('region', { name: 'Contexto del paciente' });
      await context.getByLabel('Cambiar paciente').selectOption('demo_pet_luna');
      await context.getByRole('navigation', { name: 'Herramientas del paciente' })
        .getByRole('button', { name: section.button, exact: true }).click();
      const loading = page.getByRole('status').filter({ hasText: section.label });
      await expect(loading).toBeVisible();
      await expect(loading).toHaveAttribute('data-layout', section.layout);
      await expect(loading.locator('.zv-workspace-placeholder-row')).toHaveCount(3);
      await expect(loading.locator('.zv-workspace-placeholder-dot')).toHaveCount(section.layout === 'history' ? 3 : 0);
      expect(await loading.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(235);
      release();
      await expect(loading).toHaveCount(0);
    } finally {
      release();
    }
  });
}