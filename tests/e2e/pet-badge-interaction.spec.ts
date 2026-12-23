import { expect, test } from '@playwright/test';
import { build } from 'esbuild';
import fs from 'node:fs';

test.use({ hasTouch: true });

let badgeBundle = '';
const meaning = 'Perfil registrado en Zoovio Pet';
test.beforeAll(async () => {
  const result = await build({
    stdin: {
      resolveDir: process.cwd(),
      loader: 'tsx',
      contents: `import React from 'react';
        import { createRoot } from 'react-dom/client';
        import { PetProfileBadge } from './src/components/PetProfileBadge.tsx';
        createRoot(document.getElementById('root')!).render(<>
          <div className="zv-pet-name-with-badge"><strong>Luna</strong><PetProfileBadge /></div>
          <div className="zv-pet-name-with-badge"><strong>Nube</strong><PetProfileBadge /></div>
        </>);`,
    },
    bundle: true,
    write: false,
    minify: true,
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  badgeBundle = result.outputFiles[0].text;
});

test.beforeEach(async ({ page }) => {
  const css = fs.readFileSync('src/index.css', 'utf8').replace('@import "tailwindcss";', '') +
    fs.readFileSync('src/premium-ui.css', 'utf8');
  await page.setContent('<main id="activePetProfileSection"><div id="root"></div></main>');
  await page.addStyleTag({ content: css });
  await page.addScriptTag({ content: badgeBundle });
});

test('explains the badge on keyboard focus and dismisses with Escape', async ({ page }) => {
  const badges = page.getByRole('button', { name: meaning });
  await expect(badges).toHaveCount(2);
  await page.keyboard.press('Tab');
  const first = badges.first();
  await expect(first).toBeFocused();
  await expect(first).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText(meaning, { exact: true }).filter({ visible: true })).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(first).toHaveAttribute('aria-expanded', 'false');
  await expect(first).toBeFocused();
});

test('reveals only the touched badge and keeps it inside a narrow row', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  const badges = page.getByRole('button', { name: meaning });
  await expect(badges).toHaveCount(2);
  await badges.nth(1).tap();
  await expect(badges.first()).toHaveAttribute('aria-expanded', 'false');
  await expect(badges.nth(1)).toHaveAttribute('aria-expanded', 'true');
  const description = page.getByText(meaning, { exact: true }).filter({ visible: true });
  await expect(description).toHaveCount(1);
  const box = await description.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(320);
});