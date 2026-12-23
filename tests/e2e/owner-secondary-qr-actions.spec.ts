import fs from 'node:fs';
import { expect, test } from '@playwright/test';

const css = fs.readFileSync('src/index.css', 'utf8').replace('@import "tailwindcss";', '') +
  fs.readFileSync('src/premium-ui.css', 'utf8');
const marked = 'pp-btn alt zv-qr-secondary';
const fixture = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<style>${css}</style><main class="zoovio-main zoovio-workspace-main"><div class="zp-dashboard">
<section class="zds-today-list"><div class="bar"><h3>Tu día</h3><button class="${marked}">Ver calendario</button></div></section>
<section class="card zds-health-card"><div class="bar"><h3>Ficha sanitaria</h3>
  <button class="${marked}">Ver expediente completo <svg width="15" height="15"></svg></button>
</div></section>
<section class="card" aria-labelledby="zpPriorityFeedTitle"><div class="bar">
  <h3 id="zpPriorityFeedTitle">Alertas y seguimiento</h3><button class="${marked}">Ver todos los avisos</button>
</div></section>

<section class="card" aria-labelledby="zpQuickLinksTitle">
  <div class="bar"><h3 id="zpQuickLinksTitle">Accesos rápidos</h3>
    <button class="${marked}" aria-expanded="false">Personalizar accesos rápidos</button>
  </div>
  <div class="zp-quick-hub"><button class="zp-quick-tile">Expediente e historial</button></div>
</section>
<button class="${marked}">Gestionar perfiles</button><button class="${marked}">Ir a privacidad</button>
<button class="${marked}">Documentos</button><button class="${marked}">Seguros</button>
<button class="${marked}">Seleccionar</button><button class="${marked}">Consultar clínica</button>
<button class="pp-btn alt">Eliminar</button>
<button class="${marked}" disabled>Ver documento</button><button class="${marked}">Volver al inicio</button>
<button class="pp-btn alt">Cancelar</button><button class="pp-btn">Guardar</button>
<button class="pp-btn quick-access-emergency-btn">QR de emergencia</button></div></main>`;

for (const theme of ['light', 'dark']) {
  test(`opted-in navigation shares QR finish and hover in ${theme} mode`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setContent(fixture.replace('<!doctype html>', `<!doctype html><html class="${theme}">`) + '</html>');
    const style = await page.getByRole('button', { name: 'QR de emergencia' }).evaluate(el => {
      const css = getComputedStyle(el);
      return [css.backgroundImage, css.color, css.borderTopColor];
    });
    expect(style[0]).toContain('linear-gradient');
    for (const name of ['Ver calendario', 'Ver expediente completo', 'Ver todos los avisos', 'Gestionar perfiles', 'Ir a privacidad', 'Volver al inicio', 'Personalizar accesos rápidos', 'Documentos', 'Seguros', 'Seleccionar', 'Consultar clínica']) {
      const button = page.getByRole('button', { name });
      await expect(button).toHaveCSS('background-image', style[0]);
      await expect(button).toHaveCSS('color', style[1]);
      await expect(button).toHaveCSS('border-top-color', style[2]);
      await expect(button).toHaveCSS('border-top-width', '1px');
      await expect(button).toHaveCSS('border-top-style', 'solid');
      await button.hover();
      await expect(button).toHaveCSS('translate', '0px -2px');
      await page.mouse.move(0, 0);
    }
    await expect(page.getByRole('button', { name: 'Expediente e historial' })).toHaveCSS('border-top-color', style[2]);
    const customize = page.getByRole('button', { name: 'Personalizar accesos rápidos' });
    await customize.evaluate(button => button.setAttribute('aria-expanded', 'true'));
    await expect(customize).not.toHaveCSS('background-image', style[0]);
    await expect(customize).toHaveCSS('color', style[1]);
    for (const name of ['Guardar', 'Cancelar', 'Eliminar']) {
      await expect(page.getByRole('button', { name })).not.toHaveCSS('background-image', style[0]);
    }
    const disabled = page.getByRole('button', { name: 'Ver documento' });
    await disabled.hover();
    await expect(disabled).toHaveCSS('translate', 'none');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByRole('button', { name: 'Ver calendario' }).hover();
    await expect(page.getByRole('button', { name: 'Ver calendario' })).toHaveCSS('translate', 'none');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Ver calendario' })).toBeFocused();
  });
}
test('320px touch keeps card actions within the viewport', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 760 } });
  try {
    const page = await context.newPage();
    await page.setContent(fixture);
    const button = page.getByRole('button', { name: 'Ver expediente completo' });
    await button.tap();
    await expect(button).toHaveCSS('translate', 'none');
    const fits = await page.locator('.zv-qr-secondary').evaluateAll(els => els.every(el => {
      const bounds = el.getBoundingClientRect();
      return el.scrollWidth <= el.clientWidth && bounds.left >= 0 && bounds.right <= window.innerWidth;
    }));
    expect(fits).toBe(true);
  } finally {
    await context.close();
  }
});
