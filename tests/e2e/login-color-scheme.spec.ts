import { expect, test } from '@playwright/test';

test('Zoovio controls the login palette independently of the device scheme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  const root = page.locator('html');
  const meta = page.locator('meta[name="color-scheme"]');
  const form = page.locator('.auth-gate-card');
  await expect(form).toBeVisible();
  await expect(root).not.toHaveClass(/\bdark\b/);
  await expect(root).toHaveCSS('color-scheme', 'light only');
  await expect(meta).toHaveAttribute('content', 'only light');
  const light = await form.evaluate(el => getComputedStyle(el).backgroundColor);

  await page.locator('#loginRoleVet').click();
  await expect(page.locator('#loginRoleVet')).toHaveAttribute('aria-checked', 'true');
  await expect(form).toHaveCSS('background-color', light);

  await page.locator('#authThemeToggle').click();
  await expect(root).toHaveClass(/\bdark\b/);
  await expect(meta).toHaveAttribute('content', 'dark');
  await expect(form).not.toHaveCSS('background-color', light);
  await page.reload();
  await expect(root).toHaveClass(/\bdark\b/);
  await expect(meta).toHaveAttribute('content', 'dark');

  await page.locator('#authThemeToggle').click();
  await expect(root).not.toHaveClass(/\bdark\b/);
  await expect(meta).toHaveAttribute('content', 'only light');
  await expect(form).toHaveCSS('background-color', light);
});

test('the dark startup screen has contrast before React and styles finish loading', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('petpass-theme', 'dark'));
  let release!: () => void;
  const startup = new Promise<void>(resolve => { release = resolve; });
  await page.route(/\/(?:src\/main\.tsx|assets\/index-[^/]+\.js)(?:\?|$)/, async (route) => {
    await startup;
    await route.continue();
  });
  try {
    await page.goto('/', { waitUntil: 'commit' });
    const html = page.locator('html');
    await expect(html).toHaveClass(/dark/);
    await expect(html).toHaveCSS('background-color', 'rgb(13, 23, 19)');
    await expect(html).toHaveCSS('color', 'rgb(232, 241, 236)');
    await expect(page.getByRole('heading', { name: 'Cargando Zoovio Pet…' })).toBeVisible();
  } finally {
    release();
  }
});
