import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { ADMIN_FIREBASE_PROJECT_ID, hasAdminCredentials } from './firebaseAdmin.ts';

test('Firebase Admin credential detection requires a matching service-account file', () => {
  const previous = {
    nodeEnv: process.env.NODE_ENV,
    credentialsPath: process.env.GOOGLE_APPLICATION_CREDENTIALS,
    firebaseConfig: process.env.FIREBASE_CONFIG,
    emulatorHost: process.env.FIRESTORE_EMULATOR_HOST,
  };
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'zoovio-firebase-admin-'));
  const credentialsPath = path.join(directory, 'service-account.json');

  try {
    process.env.NODE_ENV = 'production';
    delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
    delete process.env.FIRESTORE_EMULATOR_HOST;
    process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: ADMIN_FIREBASE_PROJECT_ID });

    assert.equal(
      hasAdminCredentials(),
      false,
      'FIREBASE_CONFIG is configuration, not an Admin SDK credential',
    );

    process.env.GOOGLE_APPLICATION_CREDENTIALS = path.join(directory, 'missing.json');
    assert.equal(hasAdminCredentials(), false, 'a missing credential file must not be accepted');

    fs.writeFileSync(credentialsPath, JSON.stringify({
      type: 'service_account',
      project_id: 'different-project',
      client_email: 'test@example.iam.gserviceaccount.com',
      private_key: 'test-private-key',
    }));
    process.env.GOOGLE_APPLICATION_CREDENTIALS = credentialsPath;
    assert.equal(hasAdminCredentials(), false, 'credentials for another project must be rejected');

    fs.writeFileSync(credentialsPath, '{invalid-json');
    assert.equal(hasAdminCredentials(), false, 'malformed JSON must be rejected');

    fs.writeFileSync(credentialsPath, JSON.stringify({
      type: 'service_account',
      project_id: ADMIN_FIREBASE_PROJECT_ID,
      client_email: 'test@example.iam.gserviceaccount.com',
      private_key: 'test-private-key',
    }));
    assert.equal(hasAdminCredentials(), true, 'a structurally valid matching service account must be accepted');

    delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
    process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
    assert.equal(hasAdminCredentials(), false, 'emulator credentials must never be accepted in production');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
    if (previous.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous.nodeEnv;
    if (previous.credentialsPath === undefined) delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
    else process.env.GOOGLE_APPLICATION_CREDENTIALS = previous.credentialsPath;
    if (previous.firebaseConfig === undefined) delete process.env.FIREBASE_CONFIG;
    else process.env.FIREBASE_CONFIG = previous.firebaseConfig;
    if (previous.emulatorHost === undefined) delete process.env.FIRESTORE_EMULATOR_HOST;
    else process.env.FIRESTORE_EMULATOR_HOST = previous.emulatorHost;
  }
});
