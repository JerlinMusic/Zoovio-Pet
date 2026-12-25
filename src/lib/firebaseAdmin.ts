import fs from 'node:fs';
import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

export const ADMIN_FIREBASE_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID || firebaseConfig.projectId;

export const ADMIN_FIRESTORE_DATABASE_ID =
  process.env.FIRESTORE_DATABASE_ID || firebaseConfig.firestoreDatabaseId;

export const ADMIN_STORAGE_BUCKET =
  process.env.FIREBASE_STORAGE_BUCKET || firebaseConfig.storageBucket;

export function hasFirebaseAdminCredentials(): boolean {
  const credentialsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (credentialsPath) {
    try {
      if (fs.statSync(credentialsPath).isFile()) {
        const credentials = JSON.parse(fs.readFileSync(credentialsPath, 'utf8')) as { type?: unknown };
        if (
          typeof credentials.type === 'string' &&
          ['service_account', 'external_account', 'authorized_user'].includes(credentials.type)
        ) {
          return true;
        }
      }
    } catch {
      // An invalid or unreadable ADC file is not a usable credential source.
    }
  }

  // Google-managed runtimes provide ADC through their attached workload identity.
  // FIREBASE_CONFIG only describes project configuration; it is not an ADC credential.
  return Boolean(
    process.env.K_SERVICE ||
    process.env.GAE_ENV ||
    process.env.CLOUD_RUN_JOB ||
    process.env.FUNCTION_TARGET
  );
}

export function getAdminApp(): App {
  if (process.env.NODE_ENV === 'production' && !hasFirebaseAdminCredentials()) {
    throw new Error('FIREBASE_ADMIN_CREDENTIALS_UNAVAILABLE');
  }
  if (process.env.NODE_ENV === 'production' && process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error('AUTH_EMULATOR_NOT_ALLOWED_IN_PRODUCTION');
  }
  const existing = getApps().find(app => app.name === '[DEFAULT]');
  if (existing) {
    if (existing.options.projectId !== ADMIN_FIREBASE_PROJECT_ID) {
      throw new Error('FIREBASE_ADMIN_PROJECT_MISMATCH');
    }
    return getApp();
  }
  return initializeApp({
    projectId: ADMIN_FIREBASE_PROJECT_ID,
    storageBucket: ADMIN_STORAGE_BUCKET,
  });
}

export function getAdminAuth(): Auth {
  return getAuth(getAdminApp());
}

export function getAdminFirestore(): Firestore {
  const app = getAdminApp();
  return ADMIN_FIRESTORE_DATABASE_ID && ADMIN_FIRESTORE_DATABASE_ID !== '(default)'
    ? getFirestore(app, ADMIN_FIRESTORE_DATABASE_ID)
    : getFirestore(app);
}

export function getAdminStorageBucket() {
  return getStorage(getAdminApp()).bucket(ADMIN_STORAGE_BUCKET);
}
