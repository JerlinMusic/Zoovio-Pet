import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/mobile-emulator',
  testMatch: ['**/owner-auth.spec.ts', '**/owner-shell-role-isolation.spec.ts', '**/owner-booking-chat.spec.ts'],
  workers: 1,
  globalSetup: './tests/global-warmup.ts',
  retries: 0,
  timeout: 60_000,
  globalTimeout: process.env.CI ? 15 * 60_000 : 0,
  reporter: process.env.CI ? 'line' : 'list',
  expect: { timeout: process.env.CI ? 20_000 : 15_000 },
  use: {
    baseURL: 'http://127.0.0.1:4174',
    browserName: 'chromium',
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm exec -- vite --host 127.0.0.1 --port 4174 --strictPort',
    env: { VITE_ZOOVIO_EMULATORS: '1', DISABLE_HMR: 'true' },
    url: 'http://127.0.0.1:4174',
    reuseExistingServer: false,
  },
});
