import { expect, test } from '@playwright/test';

test('Assurance: a blocked entry script leaves a visible recovery path', async ({page}) => {
  await page.route('**/src/main.tsx*', route => route.abort('failed'));
  await page.goto('/');
  await expect(page.getByRole('heading', {name:'Cargando Zoovio Pet…'})).toBeVisible();
  await expect(page.getByRole('link', {name:'Volver a cargar'})).toBeVisible();
});

test('Assurance: a failed App module can be retried without a blank page', async ({page}) => {
  let requests = 0;
  await page.route('**/src/App.tsx*', route => { requests++; return route.abort('failed'); });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('Zoovio Pet no pudo iniciar');
  await expect(page.getByRole('button',{name:'Volver a cargar'})).toBeVisible();
  expect(requests).toBe(2);
  await page.waitForTimeout(1800);
  expect(requests).toBe(2);
  await page.unroute('**/src/App.tsx*');
  await page.getByRole('button',{name:'Volver a cargar'}).click();
  await expect(page.locator('#authGateWelcomeTitle')).toBeVisible();
});

test('Assurance: a fatal render failure shows a recovery screen instead of an empty root', async ({page}) => {
  await page.route('**/src/App.tsx*', route => route.fulfill({
    contentType:'application/javascript',
    body:'export default function App(){throw new Error("Synthetic render failure");}',
  }));
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('Zoovio Pet no pudo iniciar');
  await page.unroute('**/src/App.tsx*');
  await page.getByRole('button',{name:'Volver a cargar'}).click();
  await expect(page.locator('#authGateWelcomeTitle')).toBeVisible();
});

test('Assurance: slow App module recovers on its own without requiring reload', async ({page}) => {
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/src/App.tsx*', async route => {
    await held;
    await route.continue();
  });
  await page.clock.install();
  try {
    await page.goto('/', {waitUntil:'domcontentloaded'});
    await expect(page.getByRole('heading', {name:'Cargando Zoovio Pet…'})).toBeVisible();
    await expect(page.getByRole('button', {name:'Volver a cargar'})).toHaveCount(0);
    await page.clock.fastForward(5000);
    await expect(page.getByText('La carga está tardando más de lo habitual.')).toBeVisible();
    await page.clock.fastForward(21000);
    await expect(page.getByRole('alert')).toContainText('Zoovio Pet no pudo iniciar');
  } finally {
    release();
  }
  await expect(page.locator('#authGateWelcomeTitle')).toBeVisible();
});

test('Optimization: one transient module fetch failure automatically recovers', async ({page}) => {
  let requests = 0;
  await page.route('**/src/App.tsx*', route => ++requests === 1 ? route.abort('failed') : route.continue());
  await page.goto('/');
  await expect(page.locator('#authGateWelcomeTitle')).toBeVisible();
  expect(requests).toBe(2);
  await expect(page.locator('#zoovio-startup-status')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#authGateWelcomeTitle')).toBeVisible();
  expect(requests).toBe(3);
});

test('Optimization: entry transport failure has a single automatic recovery', async ({page}) => {
  let requests = 0;
  await page.route('**/src/main.tsx*', route => ++requests === 1 ? route.abort('failed') : route.continue());
  await page.goto('/');
  await expect(page.locator('#authGateWelcomeTitle')).toBeVisible();
  expect(requests).toBe(2);
});

test('Optimization: three consecutive warm reloads remain usable', async ({page}) => {
  await page.goto('/');
  for (let i = 0; i < 3; i++) {
    await expect(page.locator('#authGateWelcomeTitle')).toBeVisible();
    await page.reload();
  }
  await expect(page.locator('#launchOwnerDemoBtn')).toBeVisible();
  await page.locator('#launchOwnerDemoBtn').click();
  await expect(page.locator('#zpDashboardTitle')).toBeVisible();
});


test('Performance Assurance: a slow decorative font never blocks access to the workspace', async ({page}) => {
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route('https://fonts.googleapis.com/**', async route => {
    await held;
    await route.abort();
  });
  try {
    await page.goto('/', {waitUntil:'domcontentloaded'});
    await expect(page.locator('#authGateWelcomeTitle')).toBeVisible();
    await page.locator('#launchOwnerDemoBtn').click();
    await expect(page.locator('#zpDashboardTitle')).toBeVisible();
  } finally { release(); }
});
