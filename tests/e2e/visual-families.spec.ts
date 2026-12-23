import fs from 'node:fs';
import { expect, test } from '@playwright/test';

const css = fs.readFileSync('src/index.css', 'utf8').replace('@import "tailwindcss";', '') +
  fs.readFileSync('src/premium-ui.css', 'utf8');

function fixture(theme: 'light' | 'dark') {
  return `<!doctype html><html class="${theme}"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>${css}</style><main class="zoovio-main zoovio-workspace-main">
<div class="zp-dashboard">
  <section class="card" aria-labelledby="zpQuickLinksTitle">
    <h2 id="zpQuickLinksTitle">Accesos rápidos</h2>
    <button class="pp-btn quick-access-emergency-btn">QR de emergencia</button>
    <button class="pp-btn alt zv-qr-secondary">Personalizar accesos rápidos</button>
    <div class="zp-quick-hub"><button class="zp-quick-tile" aria-label="Expediente"><div class="zp-quick-tile-copy"><strong>Expediente</strong><span>Historial y documentos</span></div></button></div>
    <button class="pp-btn">Nueva mascota</button>
    <button class="pp-btn alt danger">Eliminar</button>
  </section>
  <section class="card"><h2>Tarjetas por función</h2>
    <button class="zp-kpi-card zp-kpi-interactive">Citas de hoy</button>
    <button class="zds-health-fact">Vacunación</button>
    <button class="zaw-task-row">Ver próxima cita</button>
    <button class="care-service-item">Consulta</button>
    <button class="care-nearby-service-item">Servicio cerca</button>
    <button class="care-service-item active" aria-pressed="true">Servicio seleccionado</button>
    <button class="zaw-task-row is-priority">Alerta prioritaria</button>
    <button class="zds-health-fact" disabled>No disponible</button>
    <article class="zp-kpi-card" id="owner-info">Peso registrado</article>
    <article class="zv-vet-kpi-card" id="clinic-info">Cola activa</article>
    <article class="zh-summary-card" id="health-info">Estado general</article>
    <div class="zds-health-card"><div class="zds-health-fact zds-health-fact--static" id="static-info">Alergias y antecedentes</div></div>
    <article class="care-clinic-card" id="connect-info">Clínica de ejemplo</article>
  </section>
</div></main></html>`;
}

for (const theme of ['light', 'dark'] as const) {
  test(`visual finish follows the role rather than location or size (${theme})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 840 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setContent(fixture(theme));
    const qr = page.getByRole('button', { name: 'QR de emergencia' });
    const customize = page.getByRole('button', { name: 'Personalizar accesos rápidos' });
    const shortcut = page.getByRole('button', { name: 'Expediente', exact: true });
    const expected = await qr.evaluate(el => {
      const s = getComputedStyle(el);
      return { fill: s.backgroundImage, edge: s.borderTopColor, ink: s.color };
    });
    for (const control of [customize, shortcut]) {
      await expect(control).toHaveCSS('background-image', expected.fill);
      await expect(control).toHaveCSS('border-top-color', expected.edge);
      await expect(control).toHaveCSS('color', expected.ink);
    }
    expect((await shortcut.boundingBox())!.height).toBeGreaterThan((await customize.boundingBox())!.height);
    for (const control of [customize, shortcut]) {
      await control.hover();
      await expect(control).not.toHaveCSS('background-image', expected.fill);
      await page.mouse.move(0, 0);
    }

    const sample = page.getByRole('button', { name: 'Citas de hoy' });
    const fill = await sample.evaluate(el => getComputedStyle(el).backgroundImage);
    const edge = await sample.evaluate(el => getComputedStyle(el).borderTopColor);
    expect(fill).toContain('linear-gradient');
    expect(fill).not.toBe(expected.fill);
    for (const name of ['Vacunación', 'Ver próxima cita', 'Consulta', 'Servicio cerca']) {
      const card = page.getByRole('button', { name, exact: true });
      await expect(card).toHaveCSS('background-image', fill);
      await expect(card).toHaveCSS('border-top-color', edge);
      await card.hover();
      await expect(card).not.toHaveCSS('background-image', fill);
      await expect(card).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, -1)');
      await page.mouse.move(0, 0);
    }

    const neutral = await page.locator('#owner-info').evaluate(el => getComputedStyle(el).backgroundColor);
    const allergies = page.locator('#static-info');
    await expect(allergies).toHaveCSS('background-image', fill);
    await expect(allergies).toHaveCSS('border-top-color', edge);
    await expect(allergies).toHaveCSS('cursor', 'default');
    await allergies.hover();
    await expect(allergies).toHaveCSS('background-image', fill);
    await expect(allergies).toHaveCSS('transform', 'none');
    await expect(page.getByRole('button', { name: /Alergias y antecedentes/ })).toHaveCount(0);
    for (const id of ['owner-info', 'clinic-info', 'health-info', 'connect-info']) {
      const tile = page.locator('#' + id);
      await expect(tile).toHaveCSS('background-color', neutral);
      await expect(tile).toHaveCSS('background-image', 'none');
      await tile.hover();
      await expect(tile).toHaveCSS('transform', 'none');
    }

    for (const name of ['Nueva mascota', 'Eliminar', 'Servicio seleccionado', 'Alerta prioritaria', 'No disponible']) {
      const control = page.getByRole('button', { name, exact: true });
      await expect(control).not.toHaveCSS('background-image', expected.fill);
      await expect(control).not.toHaveCSS('background-image', fill);
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await sample.hover();
    await expect(sample).toHaveCSS('transform', 'none');
    await sample.focus();
    await expect(sample).toBeFocused();
  });
}
