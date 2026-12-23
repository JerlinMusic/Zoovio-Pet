import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:3293';
const auth = '127.0.0.1:9099', firestore = '127.0.0.1:8080', storage = '127.0.0.1:9199';
process.env.FIREBASE_AUTH_EMULATOR_HOST = auth;
process.env.FIRESTORE_EMULATOR_HOST = firestore;
process.env.FIREBASE_STORAGE_EMULATOR_HOST = storage;

export default defineConfig({
  testDir: './tests/private-documents-emulator',
  workers: 1,
  timeout: 100000,
  expect: { timeout: 18000 },
  use: {
    baseURL, browserName: 'chromium', viewport: { width: 390, height: 844 },
    serviceWorkers: 'block', trace: 'retain-on-failure',
    launchOptions: process.env.ZOOVIO_TEST_CHROMIUM ? { executablePath: process.env.ZOOVIO_TEST_CHROMIUM, args: ['--no-sandbox'] } : undefined,
  },
  webServer: {
    command: 'npm run dev',
    url: baseURL + '/api/health',
    reuseExistingServer: false,
    env: {
      NODE_ENV: 'development', PORT: '3293', APP_URL: baseURL,
      FIREBASE_PROJECT_ID: 'demo-zoovio-mobile',
      FIREBASE_STORAGE_BUCKET: 'demo-zoovio-mobile.appspot.com',
      FIREBASE_AUTH_EMULATOR_HOST: auth, FIRESTORE_EMULATOR_HOST: firestore,
      FIREBASE_STORAGE_EMULATOR_HOST: storage, VITE_ZOOVIO_EMULATORS:'1',
    },
  },
});
