import { expect, test, type Locator, type Page } from '@playwright/test';
import { jsPDF } from 'jspdf';

type Shift = { value: number; hadRecentInput: boolean };
type LayoutObserver = { supported: boolean; values: Shift[]; observer?: PerformanceObserver };
type MotionWindow = Window & { zoovioMotionSample?: LayoutObserver; zoovioMotionActionAt?: number };

const pdf = new jsPDF();
pdf.text('Vista previa de prueba sin datos reales', 12, 22);
const samplePdf = { name: 'motion-sample.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdf.output('arraybuffer')) };

const slowMobile = process.env.ZOOVIO_MOTION_SLOW_MOBILE === '1';
const useSlowMobile = (project: string) => slowMobile && project.includes('mobile') && project.includes('chromium');
test.beforeEach(async ({ page, baseURL, context }, info) => {
  if (useSlowMobile(info.project.name)) {
    test.setTimeout(75_000);
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false, latency: 150, downloadThroughput: 1_600_000 / 8,
      uploadThroughput: 750_000 / 8, connectionType: 'cellular4g',
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL!).origin
    ? route.continue() : route.abort());
});

async function sample(page: Page, action: string, trigger: Locator, ready: () => Promise<void>) {
  await trigger.evaluate(el => {
    const scope = window as MotionWindow;
    scope.zoovioMotionSample?.observer?.disconnect();
    scope.zoovioMotionActionAt = undefined;
    const supported = typeof PerformanceObserver !== 'undefined' &&
      PerformanceObserver.supportedEntryTypes.includes('layout-shift');
    const s: LayoutObserver = { supported, values: [] };
    if (supported) {
      s.observer = new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          const shift = entry as PerformanceEntry & Shift;
          if (shift.startTime >= (scope.zoovioMotionActionAt ?? Infinity))
            s.values.push({ value: shift.value, hadRecentInput: shift.hadRecentInput });
        }
      });
      s.observer.observe({ type: 'layout-shift' });
    }
    scope.zoovioMotionSample = s;
    el.addEventListener('click', () => { scope.zoovioMotionActionAt = performance.now(); },
      { capture: true, once: true });
  });
  await trigger.click();
  await ready();
  const readyMs = await page.evaluate(() => new Promise<number>(resolve => requestAnimationFrame(() =>
    requestAnimationFrame(() => resolve(Math.round(performance.now() - ((window as MotionWindow).zoovioMotionActionAt ?? NaN)))))));
  expect(Number.isFinite(readyMs)).toBe(true);
  // Fixed observation window; not a readiness budget, excludes unrelated pre-action shifts.
  await page.waitForTimeout(550);
  const shifts = await page.evaluate(() => {
    const s = (window as MotionWindow).zoovioMotionSample!;
    s.observer?.disconnect();
    return {
      layoutShiftSupported: s.supported,
      shiftAll: s.supported ? Number(s.values.reduce((sum, x) => sum + x.value, 0).toFixed(4)) : null,
      shiftWithoutRecentInput: s.supported
        ? Number(s.values.filter(x => !x.hadRecentInput).reduce((sum, x) => sum + x.value, 0).toFixed(4)) : null,
    };
  });
  const metric = { action, readyMs, ...shifts, project: test.info().project.name, viewport: page.viewportSize(), slowMobile: useSlowMobile(test.info().project.name) };
  console.log('ZOOVIO_MOTION_JOURNEY ' + JSON.stringify(metric));
  await test.info().attach('motion-' + action, { body: JSON.stringify(metric), contentType: 'application/json' });
}

async function assertNoOverflow(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
    .toBeLessThanOrEqual(1);
}

async function openOwner(page: Page) {
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  await expect(page.getByRole('heading', { name: 'Luna Demo', level: 1 })).toBeVisible();
}

test('motion journey: owner calendar, period navigation and resize', async ({ page }) => {
  await openOwner(page);
  const calendar = page.locator('#zpCalendarTitle');
  await sample(page, 'calendar-open', page.getByRole('region', { name: 'Tu día con tu mascota' })
    .getByRole('button', { name: 'Ver calendario' }), () => expect(calendar).toBeVisible());
  const month = page.getByRole('button', { name: 'Mes', exact: true });
  await sample(page, 'calendar-month', month, () => expect(page.locator('.zds-calendar-grid')).toHaveClass(/is-month/));
  const next = page.getByRole('button', { name: 'Periodo siguiente' });
  await next.focus();
  await page.keyboard.press('Enter');
  await expect(next).toBeFocused();
  await page.setViewportSize({ width: 360, height: 760 });
  await assertNoOverflow(page);
  await expect(calendar).toBeVisible();
});

test('motion journey: owner chat, resize, keyboard escape and focus', async ({ page }) => {
  await openOwner(page);
  const launcher = page.getByRole('button', { name: /^Abrir chat directo con veterinaria/ });
  const dialog = page.getByRole('dialog', { name: 'Chat con veterinaria' });
  await sample(page, 'chat-open', launcher, () => expect(dialog).toBeVisible());
  const title = dialog.getByRole('heading', { name: 'Chat con veterinaria', exact: true });
  await expect(title).toBeFocused();
  await page.setViewportSize({ width: 360, height: 760 });
  await assertNoOverflow(page);
  await expect(dialog).toBeVisible();
  await expect.poll(async () => { const b = await dialog.boundingBox(); return b ? b.x + b.width : Number.POSITIVE_INFINITY; }).toBeLessThanOrEqual(361);
  await expect(title).toBeFocused();
  await expect(page.getByRole('dialog', { name: 'Navegación modular de Zoovio Pet' })).toHaveCount(0);
  await expect(page.locator('#toggleModuleDrawerBtn')).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(launcher).toBeFocused();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await launcher.press('Enter');
  await expect(dialog).toBeVisible();

  await dialog.getByRole('complementary', { name: 'Conversaciones' })
    .getByRole('button', { name: /Alba Demo/ }).click();
  const input = dialog.getByRole('textbox', { name: 'Escribir mensaje directo' });
  const draft = 'Borrador de prueba al cambiar la ventana';
  await input.fill(draft);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(input).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(input).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(launcher).toBeFocused();
  await launcher.press('Enter');
  await expect(title).toBeFocused();
  await expect(input).toHaveValue(draft);
  await expect.poll(() => dialog.evaluate(el => el.getAnimations({ subtree: false })
    .filter(a => a.playState === 'running' && Number(a.effect?.getTiming().duration) > 30).length)).toBe(0);
});

test('motion journey: private PDF paints and returns focus on escape', async ({ page }) => {
  await openOwner(page);
  const drawer = page.locator('#zoovioModuleDrawer');
  const drawerButton = page.locator('#toggleModuleDrawerBtn');
  const ensureDrawer = async () => {
    if ((page.viewportSize()?.width ?? 0) < 1100 && await drawerButton.getAttribute('aria-expanded') !== 'true')
      await drawerButton.click();
  };
  await ensureDrawer();
  await drawer.getByRole('button', { name: 'Zoovio Pet', exact: true }).click();
  await ensureDrawer();
  const group = drawer.getByRole('button', { name: 'Documentación', exact: true });
  if (await group.getAttribute('aria-expanded') !== 'true') await group.click();
  await drawer.getByRole('button', { name: /Bóveda.*seguros|Documentos.*privacidad/i }).click();
  const vault = page.locator('.zws-vault-upload');
  await vault.locator('summary').first().click();
  await vault.locator('input[type=file]').setInputFiles(samplePdf);
  const trigger = vault.getByRole('button', { name: 'Ver documento: motion-sample.pdf' });
  const dialog = page.getByRole('dialog', { name: samplePdf.name });
  await sample(page, 'pdf-first-page', trigger, () => expect(dialog.locator('canvas:visible')).toBeVisible());
  await page.setViewportSize({ width: 360, height: 760 });
  await assertNoOverflow(page);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});
