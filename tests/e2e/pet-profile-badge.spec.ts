import fs from 'node:fs';
import { expect, test } from '@playwright/test';

const css = fs.readFileSync('src/index.css', 'utf8').replace('@import "tailwindcss";', '') +
  fs.readFileSync('src/premium-ui.css', 'utf8');
const source = fs.readFileSync('src/components/PetProfileBadge.tsx', 'utf8');
const badge = source.slice(source.indexOf('<svg'), source.indexOf('</svg>') + 6)
  .replaceAll('className=', 'class=')
  .replaceAll('strokeWidth=', 'stroke-width=')
  .replaceAll('strokeLinecap=', 'stroke-linecap=')
  .replaceAll('strokeLinejoin=', 'stroke-linejoin=');
const longName = 'NombreDeMascotaExtremadamenteLargoQueDebeAjustarseSinOcultarElIcono';
const fixture = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<style>${css}</style><main class="zoovio-main"><section class="card" id="activePetProfileSection" aria-labelledby="activePetProfileTitle">
<div class="active-pet-title-col"><div class="zv-pet-name-with-badge"><h2 id="activePetProfileTitle">Luna</h2>${badge}</div></div>
<div class="pet-overview-grid">${['Luna', 'Koko', 'Luna', longName].map(name => `<div class="pet-overview-card">
<div class="pet-overview-head"><div class="pet-overview-avatar-fallback"></div><div class="pet-overview-copy">
<div class="zv-pet-name-with-badge"><strong>${name}</strong>${badge}</div>
</div></div><button type="button" class="pp-btn">Seleccionar</button></div>`).join('')}</div>
</section></main>`;

for (const theme of ['light', 'dark']) {
  test(`one accessible registered-profile badge per name in ${theme}`, async ({ page }) => {
    await page.setContent(fixture);
    await page.locator('html').evaluate((root, value) => {
      root.classList.toggle('dark', value === 'dark');
      root.setAttribute('data-theme', value);
    }, theme);
    await expect(page.getByRole('heading', { name: 'Luna', exact: true })).toBeVisible();
    const badges = page.getByRole('img', { name: 'Perfil registrado en Zoovio Pet' });
    await expect(badges).toHaveCount(5);
    const cards = page.locator('.pet-overview-card');
    for (const card of await cards.all()) {
      await expect(card.getByRole('img', { name: 'Perfil registrado en Zoovio Pet' })).toHaveCount(1);
    }
    for (const icon of await badges.all()) {
      await expect(icon).toHaveAttribute('focusable', 'false');
      const contrast = await icon.evaluate(el => {
        const luminance = (color: string) => color.match(/[\d.]+/g)!.slice(0, 3)
          .map(n => Number(n) / 255).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)
          .reduce((sum, n, i) => sum + n * [.2126, .7152, .0722][i], 0);
        const a = luminance(getComputedStyle(el.querySelector('path')!).fill);
        const b = luminance(getComputedStyle(el.querySelector('.zv-pet-profile-badge-tick')!).stroke);
        return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
      });
      expect(contrast).toBeGreaterThanOrEqual(4.5);
    }
  });
}

test('long and duplicate pet names keep visible badges at 320px', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 760 } });
  try {
    const page = await context.newPage();
    await page.setContent(fixture);
    const layout = await page.locator('.zv-pet-name-with-badge').evaluateAll(rows => rows.every(row => {
      const badge = row.querySelector('svg')!.getBoundingClientRect();
      const bounds = row.getBoundingClientRect();
      return row.scrollWidth <= row.clientWidth && badge.width >= 16 && badge.right <= bounds.right + 1 && bounds.right <= innerWidth;
    }));
    expect(layout).toBe(true);
  } finally {
    await context.close();
  }
});
