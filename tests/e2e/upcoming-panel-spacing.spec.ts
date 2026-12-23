import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const styles = ['src/index.css', 'src/premium-ui.css'].map(path => readFileSync(path, 'utf8')).join('\n').replace(/^\s*@import[^;]*;/gm, '');

test('Próximamente mantiene una separación en prevención, historial y expediente', async ({ page }) => {
  await page.setContent(`<style>${styles}</style><main class="zoovio-main">
    <div class="workspace-tab-panel" data-stack="prevencion"><div class="zp-stack"><section class="card">Desparasitaciones registradas</section></div><section class="card upcoming-section-card">Próximamente</section></div>
    <div class="workspace-tab-panel" data-stack="historial"><section class="zh-section-shell"><article class="card">Registro inicial</article></section><section class="card upcoming-section-card">Próximamente</section></div>
    <div class="workspace-tab-panel" data-stack="expediente"><section class="card expediente-unified-card">Cirugías y procedimientos</section><section class="card upcoming-section-card">Próximamente</section></div>
  </main>`);
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 840 });
    const measures = await page.locator('.workspace-tab-panel[data-stack]').evaluateAll(stacks => stacks.map(stack => {
      const previous = stack.firstElementChild!.getBoundingClientRect();
      const upcoming = stack.lastElementChild!.getBoundingClientRect();
      return { name: stack.getAttribute('data-stack'), gap: upcoming.top - previous.bottom, fits: upcoming.right <= document.documentElement.clientWidth + 1 };
    }));
    for (const measure of measures) {
      expect(measure.gap, `${measure.name} (${width}px)`).toBeGreaterThanOrEqual(11.5);
      expect(measure.fits, `${measure.name} (${width}px)`).toBe(true);
    }
  }
});
