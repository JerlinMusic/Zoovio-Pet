import fs from 'node:fs';
import { defineConfig } from '@playwright/test';

const PREINSTALLED_HEADLESS_SHELL =
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';

const launchOptions = fs.existsSync(PREINSTALLED_HEADLESS_SHELL)
  ? { executablePath: PREINSTALLED_HEADLESS_SHELL }
  : undefined;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  // CI: 404 casos (202 x escritorio/móvil) en serie superaban el timeout de 35m del job;
  // paralelizar por archivo sin reducir alcance ni aserciones. Con 4 workers hubo
  // contención y timeouts en cadena; 3 workers + 1 reintento equilibra tiempo y estabilidad.
  workers: process.env.CI ? 3 : 1,
  retries: process.env.CI ? 1 : 0,
  timeout: process.env.CI ? 120_000 : 45_000,
  expect: {
    timeout: process.env.CI ? 25_000 : 10_000,
  },
  globalSetup: './tests/global-warmup.ts',
  reporter: [['list']],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:3000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions,
  },
  projects: [
    {
      name: 'desktop-chromium',
      use: {
        browserName: 'chromium',
        viewport: { width: 1280, height: 800 },
      },
    },
    {
      name: 'mobile-chromium',
      use: {
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
      },
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:3000/api/health',
    reuseExistingServer: !process.env.CI,
    timeout: process.env.CI ? 180_000 : 60_000,
    env: { VITE_ZOOVIO_EMULATORS: '1', DISABLE_HMR: 'true' },
  },
});

