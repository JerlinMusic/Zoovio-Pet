import fs from 'node:fs';
import { getApp, getApps, initializeApp, cert, type App, type ServiceAccount } from 'firebase-admin/app';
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

function readServiceAccount(): ServiceAccount | null {
  const credentialsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
  if (!credentialsPath) return null;

  try {
    const raw = fs.readFileSync(credentialsPath, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (
      parsed.type !== 'service_account' ||
      typeof parsed.project_id !== 'string' ||
      typeof parsed.client_email !== 'string' ||
      typeof parsed.private_key !== 'string' ||
      parsed.project_id !== ADMIN_FIREBASE_PROJECT_ID
    ) {
      return null;
    }
    return parsed as ServiceAccount;
  } catch {
    // Never expose credential contents or filesystem details in logs.
    return null;
  }
}

export function hasAdminCredentials(): boolean {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd && process.env.FIRESTORE_EMULATOR_HOST) return true;
  return readServiceAccount() !== null;
}

export function getAdminApp(): App {
  if (process.env.NODE_ENV === 'production' && process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error('AUTH_EMULATOR_NOT_ALLOWED_IN_PRODUCTION');
  }

  // Validate production credentials before reusing an initialized app. Otherwise,
  // an app initialized earlier without the required service account could bypass
  // the production credential guard on subsequent calls.
  const serviceAccount = readServiceAccount();
  if (process.env.NODE_ENV === 'production' && !serviceAccount) {
    throw new Error('FIREBASE_ADMIN_CREDENTIALS_UNAVAILABLE');
  }

  const existing = getApps().find(app => app.name === '[DEFAULT]');
  if (existing) {
    if (existing.options.projectId !== ADMIN_FIREBASE_PROJECT_ID) {
      throw new Error('FIREBASE_ADMIN_PROJECT_MISMATCH');
    }
    return getApp();
  }

  return initializeApp({
    ...(serviceAccount ? { credential: cert(serviceAccount) } : {}),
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
