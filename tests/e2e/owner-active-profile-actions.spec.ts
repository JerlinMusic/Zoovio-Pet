import fs from 'node:fs';
import { expect, test } from '@playwright/test';

const css = fs.readFileSync('src/index.css', 'utf8').replace('@import "tailwindcss";', '') +
  fs.readFileSync('src/premium-ui.css', 'utf8');
const fixture = `<style>${css}</style><main class="zoovio-main">
  <section id="activePetProfileSection" class="card active-pet-profile-card">
    <div class="bar">
      <div class="active-pet-hero-identity"><div class="active-pet-avatar-col">
        <button class="pp-btn alt active-pet-photo-btn">Subir foto</button>
      </div></div>
      <div class="controls">
        <button class="pp-btn alt">Ficha sanitaria</button>
        <button class="pp-btn quick-access-emergency-btn">QR de emergencia</button>
        <button class="pp-btn alt" aria-current="page">Identificación QR</button>
        <button class="pp-btn alt">Resumen rápido</button>
        <button class="pp-btn alt" id="addPet">Nueva mascota</button>
      </div>
    </div>
    <label>Cambiar mascota activa <select class="pp-select"><option>Luna</option></select></label>
    <div class="pet-overview-grid"><div class="pet-overview-card">
      <strong>Luna</strong><div class="controls"><button class="pp-btn alt">Completar</button></div>
    </div></div>
  </section>
  <button class="pp-btn alt">Fuera del perfil</button>
</main>`;

const lifted = 'matrix(1, 0, 0, 1, 0, -2)';
const delta = { x: 10, y: 8 };

for (const theme of ['light', 'dark']) {
  test(`profile actions match the emergency QR in ${theme} theme and lift without stacking`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setContent(`<!doctype html><html class="${theme}">${fixture}</html>`);
    const qr = page.getByRole('button', { name: 'QR de emergencia' });
    const summary = page.getByRole('button', { name: 'Resumen rápido' });
    const finish = await summary.evaluate(button => {
      const style = getComputedStyle(button);
      return [style.backgroundImage, style.color, style.fontWeight, style.borderTopColor];
    });
    const actions = page.locator('#activePetProfileSection .pp-btn:not(#addPet)');
    await expect(qr).toHaveCSS('border-top-style', 'solid');
    await expect(qr).toHaveCSS('border-top-width', '1px');
    await expect(page.getByRole('button', { name: 'Nueva mascota' })).not.toHaveCSS('background-image', finish[0]);
    for (const action of await actions.all()) {
      expect(await action.evaluate(button => {
        const style = getComputedStyle(button);
        return [style.backgroundImage, style.color, style.fontWeight, style.borderTopColor];
      })).toEqual(finish);
      await action.hover();
      await expect(action).toHaveCSS('transform', lifted);
      await page.mouse.move(0, 0);
    }
    const card = page.locator('.pet-overview-card');
    await card.hover({ position: delta });
    await expect(card).toHaveCSS('transform', lifted);
    await page.getByRole('button', { name: 'Completar' }).hover();
    await expect(card).toHaveCSS('transform', 'none');
    await expect(page.getByRole('button', { name: 'Fuera del perfil' })).not.toHaveCSS('background-image', finish[0]);
    await qr.evaluate((button: HTMLButtonElement) => { button.disabled = true; });
    await qr.hover();
    await expect(qr).toHaveCSS('transform', 'none');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByRole('button', { name: 'Subir foto' }).hover();
    await expect(page.getByRole('button', { name: 'Subir foto' })).toHaveCSS('transform', 'none');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Subir foto' })).toBeFocused();
  });
}

test('touch profile remains within a 320px viewport and does not keep a hover lift', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 800 } });
  try {
    const page = await context.newPage();
    await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1">' + fixture);
    const qr = page.getByRole('button', { name: 'QR de emergencia' });
    await qr.tap();
    await expect(qr).toHaveCSS('transform', 'none');
    const overflow = await page.locator('#activePetProfileSection').evaluate(el => el.scrollWidth > el.clientWidth);
    expect(overflow).toBe(false);
  } finally {
    await context.close();
  }
});
