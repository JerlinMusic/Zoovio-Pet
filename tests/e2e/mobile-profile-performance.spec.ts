import { expect, test } from '@playwright/test';

const measurementsEnabled = process.env.ZOOVIO_MOBILE_PERFORMANCE === '1';
const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

test('mobile profile performance on isolated demo', async ({ browser, baseURL, browserName }, testInfo) => {
  test.skip(!measurementsEnabled || browserName !== 'chromium' || testInfo.project.name !== 'mobile-chromium',
    'Opt-in Chromium mobile benchmark; run against the built app on loopback.');
  if (!baseURL || !['127.0.0.1', 'localhost', '[::1]'].includes(new URL(baseURL).hostname)) {
    throw new Error('Mobile benchmark requires an isolated loopback server.');
  }
  test.setTimeout(120_000);
  const initialMs: number[] = [];
  const demoReadyMs: number[] = [];
  const profileSwitchMs: number[] = [];

  for (let sample = 0; sample < 3; sample++) {
    const context = await browser.newContext({
      baseURL, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
      viewport: { width: 390, height: 844 }, serviceWorkers: 'block', locale: 'es-CO',
    });
    try {
      // Isolate synthetic navigation from live services. The reported timings
      // measure app rendering, not remote Firebase/Auth or production cold starts.
      await context.route('**/*', (route) => new URL(route.request().url()).origin === new URL(baseURL).origin
        ? route.continue() : route.abort());
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send('Network.enable');
      await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false, latency: 150, downloadThroughput: 1_600_000 / 8,
        uploadThroughput: 750_000 / 8, connectionType: 'cellular4g',
      });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

      const started = performance.now();
      await page.goto('/', { waitUntil: 'commit' });
      const ownerDemo = page.locator('#launchOwnerDemoBtn');
      await expect(ownerDemo).toBeVisible({ timeout: 25_000 });
      initialMs.push(Math.round(performance.now() - started));

      const demoStarted = performance.now();
      await ownerDemo.click();
      const profile = page.locator('#activePetProfileSection');
      await expect(profile).toContainText('Luna Demo', { timeout: 15_000 });
      demoReadyMs.push(Math.round(performance.now() - demoStarted));

      const selectPet = page.locator('.zp-dashboard .zp-list-row').filter({ hasText: 'Milo Demo' })
        .getByRole('button', { name: 'Cambiar', exact: true });
      await expect(selectPet).toBeVisible();
      const switchStarted = performance.now();
      await selectPet.click();
      await expect(page.locator('#demoPetProfileTitle')).toHaveText('Milo Demo');
      profileSwitchMs.push(Math.round(performance.now() - switchStarted));
    } finally {
      await context.close();
    }
  }
  const result = {
    scope: 'isolated-demo', runs: 3, viewport: '390x844', cpuSlowdown: 4,
    network: '1.6 Mbps down / 0.75 Mbps up / 150 ms added RTT',
    initialMs, demoReadyMs, profileSwitchMs,
    medianMs: { initial: median(initialMs), demoReady: median(demoReadyMs), profileSwitch: median(profileSwitchMs) },
  };
  console.log('ZOOVIO_MOBILE_PERFORMANCE ' + JSON.stringify(result));
  await testInfo.attach('zoovio-mobile-performance', { body: JSON.stringify(result), contentType: 'application/json' });
});
