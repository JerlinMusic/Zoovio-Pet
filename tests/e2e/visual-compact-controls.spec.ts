import fs from 'node:fs';
import { expect, test } from '@playwright/test';

const css = fs.readFileSync('src/index.css', 'utf8').replace('@import "tailwindcss";', '') +
  fs.readFileSync('src/premium-ui.css', 'utf8');
const longName = 'MaximilianoDelBosqueConUnNombreExtraordinariamenteLargo';
const fixture = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<style>${css}</style>
<main class="zoovio-main">
  <section class="card active-pet-profile-card" id="activePetProfileSection">
    <div class="bar">
      <div class="active-pet-hero-identity">
        <div class="active-pet-avatar-col"><div class="pet-overview-avatar-fallback">M</div></div>
        <div class="active-pet-title-col">
          <div class="zv-pet-name-with-badge">
            <h2>${longName}</h2><span class="zv-pet-profile-badge-wrap">
              <button class="zv-pet-profile-badge-control" aria-label="Información del perfil">✓</button>
              <span class="zv-pet-profile-badge-description">Perfil registrado en Zoovio Pet</span>
            </span>
          </div>
        </div>
      </div>
      <div class="controls">
        <button class="pp-btn quick-access-emergency-btn">QR de emergencia</button>
        <button class="pp-btn alt" id="addPet">Nueva mascota</button>
        <button class="pp-btn alt zv-qr-secondary">Ver expediente completo</button>
      </div>
    </div>
    <div class="active-pet-profile-grid active-pet-profile-grid--single">
      <div class="pet-overview-grid"><div class="pet-overview-card active">
        <div class="pet-overview-head"><div class="pet-overview-avatar-fallback">M</div>
          <div class="pet-overview-copy"><strong>${longName}</strong></div>
        </div>
        <div class="controls"><button class="pp-btn">Activa</button><button class="pp-btn alt">Completar</button></div>
      </div></div>
    </div>
  </section>
  <div class="zv-owner-current-pet">
    <span class="zv-owner-current-pet-identity"><strong>${longName}</strong></span>
    <button class="pp-btn alt zv-qr-secondary">Volver al inicio</button>
  </div>
  <section class="zws-clinic-dashboard">
    <div class="zaw-clinic-identity">
      <button class="zv-vet-group-tab is-active" aria-selected="true">Consultas</button>
      <button class="zv-vet-group-tab">Seguimiento</button>
    </div>
    <button class="pp-btn alt" data-variant="danger">Eliminar registro</button>
  </section>
</main>`;

for (const dark of [false, true]) {
  test(`jerarquía y foco se distinguen en modo ${dark ? 'oscuro' : 'claro'}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setContent(fixture);
    if (dark) await page.locator('html').evaluate(el => {
      el.classList.add('dark');
      el.setAttribute('data-theme', 'dark');
    });
    const qr = page.getByRole('button', { name: 'QR de emergencia' });
    const secondary = page.getByRole('button', { name: 'Ver expediente completo' });
    const gradient = await qr.evaluate(el => getComputedStyle(el).backgroundImage);
    expect(gradient).toContain('linear-gradient');
    await expect(secondary).toHaveCSS('background-image', gradient);
    for (const name of ['Nueva mascota', 'Activa', 'Consultas', 'Eliminar registro']) {
      await expect(page.getByRole('button', { name, exact: true })).not.toHaveCSS('background-image', gradient);
    }
    await secondary.hover();
    await expect(secondary).toHaveCSS('translate', '0px -2px');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(secondary).toHaveCSS('translate', 'none');
    await page.keyboard.press('Tab');
    const badge = page.getByRole('button', { name: 'Información del perfil' });
    await expect(badge).toBeFocused();
    await expect(badge).toHaveCSS('outline-style', 'solid');
    await expect(badge).toHaveCSS('outline-width', '2px');
  });
}

test('nombres, explicación del sello y acciones caben a 320px', async ({ browser }) => {
  const context = await browser.newContext({ isMobile: true, hasTouch: true, viewport: { width: 320, height: 760 } });
  try {
    const page = await context.newPage();
    await page.setContent(fixture);
    const overlaps = await page.locator(
      '.active-pet-profile-card, .zv-pet-name-with-badge, .zv-pet-profile-badge-description, .zv-owner-current-pet, .zv-owner-current-pet-identity, button',
    ).evaluateAll(elements => elements.some(el => {
      const box = el.getBoundingClientRect();
      return box.left < 0 || box.right > window.innerWidth + 1 || el.scrollWidth > el.clientWidth + 1;
    }));
    expect(overlaps).toBe(false);
    const secondary = page.getByRole('button', { name: 'Volver al inicio' });
    await secondary.tap();
    await expect(secondary).toHaveCSS('translate', 'none');
  } finally {
    await context.close();
  }
});
