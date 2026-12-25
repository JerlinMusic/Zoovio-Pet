import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { canUseAdminFirestore, createRuntimeMarketStore } from './firestoreStore.ts';
import { hasFirebaseAdminCredentials } from '../lib/firebaseAdmin.ts';

const ENV_KEYS = [
  'NODE_ENV',
  'GOOGLE_APPLICATION_CREDENTIALS',
  'FIRESTORE_EMULATOR_HOST',
  'K_SERVICE',
  'GAE_ENV',
  'CLOUD_RUN_JOB',
  'FUNCTION_TARGET',
] as const;

test('Market fails closed in production without ADC and never falls back to memory', async () => {
  const previous = new Map(ENV_KEYS.map((key) => [key, process.env[key]]));
  const restore = () => {
    for (const key of ENV_KEYS) {
      const value = previous.get(key);
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };

  try {
    for (const key of ENV_KEYS) delete process.env[key];
    process.env.NODE_ENV = 'production';

    assert.equal(hasFirebaseAdminCredentials(), false);
    assert.equal(canUseAdminFirestore(), false);

    const store = createRuntimeMarketStore(false);
    await assert.rejects(store.listCategories(), /MARKET_PERSISTENCE_UNAVAILABLE/);
  } finally {
    restore();
  }
});

test('Market accepts a valid ADC file and allows the Firestore emulator only outside production', () => {
  const previous = new Map(ENV_KEYS.map((key) => [key, process.env[key]]));
  const directory = mkdtempSync(join(tmpdir(), 'zoovio-market-adc-'));
  const credentialsPath = join(directory, 'credentials.json');
  const restore = () => {
    for (const key of ENV_KEYS) {
      const value = previous.get(key);
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    rmSync(directory, { recursive: true, force: true });
  };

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
  }
});
