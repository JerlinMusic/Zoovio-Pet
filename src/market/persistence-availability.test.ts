import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import http from 'node:http';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getAdminApp, hasFirebaseAdminCredentials } from '../lib/firebaseAdmin.ts';
import { canUseAdminFirestore, createRuntimeMarketStore } from './firestoreStore.ts';
import { createMarketApiRouter } from './router.ts';

const ENV_KEYS = [
  'NODE_ENV',
  'GOOGLE_APPLICATION_CREDENTIALS',
  'FIRESTORE_EMULATOR_HOST',
  'K_SERVICE',
  'GAE_ENV',
  'CLOUD_RUN_JOB',
  'FUNCTION_TARGET',
] as const;

function snapshotEnvironment() {
  const previous = new Map(ENV_KEYS.map((key) => [key, process.env[key]]));
  return () => {
    for (const key of ENV_KEYS) {
      const value = previous.get(key);
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
}

test('production without ADC fails closed before initializing Firebase Admin or using memory', async () => {
  const restore = snapshotEnvironment();
  try {
    for (const key of ENV_KEYS) delete process.env[key];
    process.env.NODE_ENV = 'production';

    assert.equal(hasFirebaseAdminCredentials(), false);
    assert.equal(canUseAdminFirestore(), false);
    assert.throws(() => getAdminApp(), /FIREBASE_ADMIN_CREDENTIALS_UNAVAILABLE/);

    const store = createRuntimeMarketStore(false);
    await assert.rejects(store.listCategories(), /MARKET_PERSISTENCE_UNAVAILABLE/);
  } finally {
    restore();
  }
});

test('Market catalog endpoints return controlled 503 responses when persistence is unavailable', async () => {
  const restore = snapshotEnvironment();
  const app = express();
  process.env.NODE_ENV = 'production';
  for (const key of ['GOOGLE_APPLICATION_CREDENTIALS', 'FIRESTORE_EMULATOR_HOST', 'K_SERVICE', 'GAE_ENV', 'CLOUD_RUN_JOB', 'FUNCTION_TARGET']) {
    delete process.env[key];
  }
  app.use('/api/market', createMarketApiRouter({ store: createRuntimeMarketStore(false) }));
  const server = http.createServer(app);

  try {
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const baseUrl = `http://127.0.0.1:${address.port}`;

    for (const route of ['/categories', '/products', '/services']) {
      const response = await fetch(`${baseUrl}/api/market${route}`);
      assert.equal(response.status, 503, `${route} must fail closed with HTTP 503`);
      const body = await response.json() as { code?: string; error?: string };
      assert.equal(body.code, 'MARKET_PERSISTENCE_UNAVAILABLE');
      assert.equal(body.error, 'Zoovio Market no está disponible temporalmente.');
      assert.equal(JSON.stringify(body).includes('NO_ADC_FOUND'), false);
    }
  } finally {
    await new Promise<void>((resolve, reject) => {
      if (!server.listening) return resolve();
      server.close((error) => error ? reject(error) : resolve());
    });
    restore();
  }
});

test('Market recognizes ADC configuration and permits the Firestore emulator only outside production', () => {
  const restore = snapshotEnvironment();
  const directory = mkdtempSync(join(tmpdir(), 'zoovio-market-adc-'));
  const credentialsPath = join(directory, 'credentials.json');

  try {
    for (const key of ENV_KEYS) delete process.env[key];
    writeFileSync(credentialsPath, JSON.stringify({ type: 'service_account' }));
    process.env.NODE_ENV = 'production';
    process.env.GOOGLE_APPLICATION_CREDENTIALS = credentialsPath;

    assert.equal(hasFirebaseAdminCredentials(), true);
    assert.equal(canUseAdminFirestore(), true);

    delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
    process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
    assert.equal(canUseAdminFirestore(), false);

    process.env.NODE_ENV = 'test';
    assert.equal(canUseAdminFirestore(), true);
  } finally {
    restore();
    rmSync(directory, { recursive: true, force: true });
  }
});
