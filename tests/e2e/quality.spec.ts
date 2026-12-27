import { expect, test, type Page } from '@playwright/test';

async function measureAction(page: Page, action: () => Promise<void>, verify: () => Promise<void>) {
  const start = await page.evaluate(() => performance.now());
  await action();
  await verify();
  return page.evaluate(async start => {
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    return Math.round(performance.now() - start);
  }, start);
}

test('Quality: owner calendar in one action, lab timing evidence', async ({ page }, info) => {
  await page.addInitScript(() => {
    const metrics = { lcpMs: null as number | null };
    Object.assign(window, { zoovioLabMetrics: metrics });
    if (PerformanceObserver.supportedEntryTypes.includes('largest-contentful-paint')) {
      new PerformanceObserver(list => {
        const last = list.getEntries().at(-1);
        if (last) metrics.lcpMs = Math.round(last.startTime);
      }).observe({ type: 'largest-contentful-paint', buffered: true });
    }
  });
  await page.goto('/');
  await expect(page.locator('#authGateWelcomeTitle')).toBeVisible();
  await page.locator('#launchOwnerDemoBtn').click();
  const today = page.getByRole('region', { name: 'Tu día con tu mascota' });
  await expect(today).toBeVisible();
  const actionMs = await measureAction(page, () => today.getByRole('button', { name: 'Ver calendario' }).click(),
    () => expect(page.locator('#zpCalendarTitle')).toBeVisible());
  const metrics = await page.evaluate(() => {
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
    const lab = (window as Window & { zoovioLabMetrics?: { lcpMs: number | null } }).zoovioLabMetrics;
    return { lcpMs: lab?.lcpMs ?? null, domContentLoadedMs: Math.round(navigation.domContentLoadedEventEnd),
      scrollWidth: document.documentElement.scrollWidth, viewport: innerWidth };
  });
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.viewport + 1);
  const evidence = JSON.stringify({ ...metrics, actionMs, actions: 1, project: info.project.name });
  console.log('ZOOVIO_OWNER_LAB ' + evidence);
  await info.attach('owner-lab-metrics', { body: evidence, contentType: 'application/json' });
});

test('Quality: clinical consultation remains reachable without extra navigation', async ({ page }, info) => {
  await page.goto('/');
  await page.locator('#launchVetDemoBtn').click();
  await page.getByLabel('Cambiar paciente').selectOption('demo_pet_luna');
  const actionMs = await measureAction(page, () => page.getByRole('button', { name: 'Modo consulta', exact: true }).click(),
    () => expect(page.getByLabel(/Título clínico de la consulta/)).toBeVisible());
  const evidence = JSON.stringify({ actionMs, actionsAfterPatientSelection: 1, project: info.project.name });
  console.log('ZOOVIO_VET_LAB ' + evidence);
  await info.attach('vet-lab-metrics', { body: evidence, contentType: 'application/json' });
});

test('Quality: help dialog traps keyboard focus and returns to trigger', async ({ page }) => {
  await page.goto('/');
  const trigger = page.locator('#openHelpFromLandingBtn');
  await trigger.focus();
  await page.keyboard.press('Enter');
  const modal = page.locator('#pilotHelpCenterModal');
  await expect(modal).toBeVisible();
  await expect.poll(() => modal.evaluate(el => el.contains(document.activeElement))).toBe(true);
  for (const key of ['Shift+Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab']) {
    await page.keyboard.press(key);
    await expect.poll(() => modal.evaluate(el => el.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(modal).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('Quality: reduced motion does not block owner or clinic navigation', async ({page}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  await page.getByRole('region',{name:'Tu día con tu mascota'}).getByRole('button',{name:'Ver calendario'}).click();
  await expect(page.locator('#zpCalendarTitle')).toBeVisible();
  await expect.poll(() => page.locator('#main-content').evaluate(el => el.getAnimations().length)).toBe(0);
  await page.locator('#demoSwitchVetBtn').click();
  await page.getByLabel('Cambiar paciente').selectOption('demo_pet_luna');
  await page.getByRole('button',{name:'Modo consulta',exact:true}).click();
  await expect(page.getByLabel(/Título clínico de la consulta/)).toBeVisible();
  await expect.poll(() => page.locator('#main-content').evaluate(el => el.getAnimations().length)).toBe(0);
});
