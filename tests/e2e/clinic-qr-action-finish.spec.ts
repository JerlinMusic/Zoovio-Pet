import fs from 'node:fs';
import { expect, test } from '@playwright/test';

const css = fs.readFileSync('src/index.css', 'utf8').replace('@import "tailwindcss";', '') +
  fs.readFileSync('src/premium-ui.css', 'utf8');
const fixture = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<style>${css}</style><main class="zoovio-main zoovio-workspace-main">
<section class="card zaw-clinic-identity">
  <nav class="zv-vet-group-tabs">
    <button class="zv-vet-group-tab is-active" aria-current="true">General</button>
    <button class="zv-vet-group-tab">Atención clínica</button>
  </nav>
  <nav class="zv-vet-subtabs"><button class="zv-vet-subtab">Pacientes e ID</button></nav>
</section>
<div class="zaw-patient-context"><nav class="controls zws-patient-tools">
  <button class="pp-btn alt">Historia</button><button class="pp-btn alt" disabled>Exámenes</button>
</nav></div>
<div class="zws-clinic-dashboard">
  <section class="card"><button class="pp-btn alt">Abrir agenda</button>
    <div class="zaw-queue-filters">
      <button class="pp-btn alt" aria-pressed="true">Hoy <span>0</span></button>
      <button class="pp-btn alt">Pendientes <span>120</span></button>
      <button class="pp-btn alt">Todas <span>120</span></button>
    </div>
    <button class="pp-btn alt">Registrar ingreso a triaje</button>
  </section>
  <section class="card"><button class="pp-btn alt">Toda la clínica · 0</button></section>
  <details open class="card"><summary>Indicadores de gestión clínica</summary>
    <button class="pp-btn alt">Ver fórmulas KPI</button>
    <article class="zv-vet-kpi-card">Cola activa de triaje</article>
  </details>
</div>
<button class="pp-btn quick-access-emergency-btn">QR de emergencia</button>
<button class="pp-btn alt">Fuera del portal clínico</button>
</main>`;

for (const theme of ['light', 'dark']) {
  test(`secondary clinic actions share the QR finish in ${theme} mode`, async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 850 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setContent(fixture);
    await page.locator('html').evaluate((html, value) => html.setAttribute('data-theme', value), theme);
    const qr = page.getByRole('button', { name: 'QR de emergencia' });
    const finish = await qr.evaluate(el => getComputedStyle(el).backgroundImage);
    expect(finish).toContain('linear-gradient');
    for (const name of ['Atención clínica', 'Pacientes e ID', 'Historia', 'Abrir agenda', 'Pendientes', 'Registrar ingreso a triaje', 'Toda la clínica · 0', 'Ver fórmulas KPI']) {
      const button = page.getByRole('button', { name });
      await expect(button).toHaveCSS('background-image', finish);
      await button.hover();
      await expect(button).toHaveCSS('translate', '0px -2px');
      await page.mouse.move(0, 0);
    }
    for (const name of ['General', 'Hoy', 'Fuera del portal clínico']) {
      await expect(page.getByRole('button', { name })).not.toHaveCSS('background-image', finish);
    }
    const kpi = page.getByText('Cola activa de triaje');
    await kpi.hover();
    await expect(kpi).toHaveCSS('translate', 'none');
    await page.getByRole('button', { name: 'Exámenes' }).hover();
    await expect(page.getByRole('button', { name: 'Exámenes' })).toHaveCSS('translate', 'none');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const tab = page.getByRole('button', { name: 'Atención clínica' });
    await tab.hover();
    await expect(tab).toHaveCSS('translate', 'none');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'General' })).toBeFocused();
  });
}

test('appointments filters keep the label whole at 320px and do not hover on touch', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 800 } });
  try {
    const page = await context.newPage();
    await page.setContent(fixture);
    const pending = page.getByRole('button', { name: 'Pendientes' });
    await pending.tap();
    await expect(pending).toHaveCSS('translate', 'none');
    const fits = await pending.evaluate(el => {
      const label = document.createRange();
      label.selectNodeContents(el.firstChild!);
      return label.getClientRects().length === 1 && el.scrollWidth <= el.clientWidth;
    });
    expect(fits).toBe(true);
  } finally {
    await context.close();
  }
});
