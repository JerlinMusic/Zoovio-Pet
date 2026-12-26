import { expect, test, type Locator } from '@playwright/test';

async function motif(target: Locator) {
  return target.evaluate(el => {
    const background = getComputedStyle(el).backgroundImage;
    const data = background.match(/url\("data:image\/svg\+xml,([^"]+)"\)/)?.[1];
    if (!data) return null;
    const svg = new DOMParser().parseFromString(decodeURIComponent(data), 'image/svg+xml');
    return {
      tile: svg.documentElement.getAttribute('viewBox'),
      dogs: svg.querySelectorAll('g:has(ellipse)').length,
      cats: svg.querySelectorAll('g:has(circle)').length,
      bones: Array.from(svg.querySelectorAll('path[data-motif="bone"]'),
        item => [item.getAttribute('fill'), Number(item.getAttribute('opacity'))]),
    };
  });
}

test('login, owner and clinic share the paw-and-bone motif in both themes', async ({ page }) => {
  await page.goto('/');
  const background = page.locator('.auth-gate-shell');
  const theme = page.locator('html');
  await expect(background).toBeVisible();

  const light = await motif(background);
  expect(light).toEqual({ tile: '0 0 420 340', dogs: 2, cats: 1, bones: [['#008b82', .087], ['#73429b', .079]] });

  await page.locator('#authThemeToggle').click();
  await expect(theme).toHaveClass(/\bdark\b/);
  const dark = await motif(background);
  expect(dark).toEqual({ tile: '0 0 420 340', dogs: 2, cats: 1, bones: [['#80dfd0', .125], ['#c4a6ed', .105]] });

  await page.locator('#launchOwnerDemoBtn').click();
  await expect(page.getByRole('heading',{ name: 'Hola, aquí está tu resumen', exact: true })).toBeVisible();
  expect(await motif(page.locator('body'))).toEqual(dark);
  await page.locator('#themeToggleBtn').click();
  await expect(theme).not.toHaveClass(/\bdark\b/);
  expect(await motif(page.locator('body'))).toEqual(light);

  await page.locator('#demoSwitchVetBtn').click();
  await expect(page.locator('#pilotDemoBanner')).toContainText('Veterinaria Independiente Demo');
  expect(await motif(page.locator('body'))).toEqual(light);
  await page.locator('#themeToggleBtn').click();
  expect(await motif(page.locator('body'))).toEqual(dark);

  await page.emulateMedia({ forcedColors: 'active' });
  await expect(page.locator('body')).toHaveCSS('background-image', 'none');
});
