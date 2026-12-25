import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };
import { getAdminFirestore, ADMIN_FIREBASE_PROJECT_ID, ADMIN_FIRESTORE_DATABASE_ID } from './firebaseAdmin.ts';
import { decodeFirestoreFields, type FirestorePlainMap } from './serverVetAuth.ts';
import { isValidQrTokenId } from './qrPassportAccess.ts';

export type QrTokenLoadResult =
  | { status: 'found'; data: Record<string, unknown> }
  | { status: 'missing' }
  | { status: 'denied' }
  | { status: 'unavailable' };

function canUseAdminFirestore(): boolean {
  if (process.env.NODE_ENV !== 'production' && process.env.FIRESTORE_EMULATOR_HOST) return true;
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) return true;
  if (process.env.FIREBASE_CONFIG) return true;
  return false;
}

function firestoreRestUrl(tokenId: string): string {
  const emulatorHost = process.env.NODE_ENV === 'production' ? undefined : process.env.FIRESTORE_EMULATOR_HOST;
  const projectId = ADMIN_FIREBASE_PROJECT_ID;
  const databaseId = ADMIN_FIRESTORE_DATABASE_ID || '(default)';
  const baseHost = emulatorHost
    ? `http://${emulatorHost.replace(/^https?:\/\//, '')}/v1`
    : 'https://firestore.googleapis.com/v1';
  const path =
    `projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}` +
    `/documents/qrAccessTokens/${encodeURIComponent(tokenId)}`;
  const apiKey = typeof firebaseConfig.apiKey === 'string' ? firebaseConfig.apiKey : '';
  const keyQuery = !emulatorHost && apiKey ? `?key=${encodeURIComponent(apiKey)}` : '';
  return `${baseHost}/${path}${keyQuery}`;
}

async function loadViaAdmin(tokenId: string): Promise<QrTokenLoadResult | null> {
  if (!canUseAdminFirestore()) return null;
  try {
    const snap = await Promise.race([
      getAdminFirestore().collection('qrAccessTokens').doc(tokenId).get(),
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('ADMIN_FIRESTORE_TIMEOUT')), 4000);
      }),
    ]);
    if (!snap.exists) return { status: 'missing' };
    return { status: 'found', data: (snap.data() as Record<string, unknown>) || {} };
  } catch {
    return null;
  }
}

async function loadViaRest(tokenId: string, bearerToken?: string): Promise<QrTokenLoadResult> {
  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (bearerToken) {
      headers.Authorization = bearerToken.startsWith('Bearer ') ? bearerToken : `Bearer ${bearerToken}`;
    }
    const response = await fetch(firestoreRestUrl(tokenId), {
      method: 'GET',
      headers,
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 404) return { status: 'missing' };
    if (response.status === 401 || response.status === 403) return { status: 'denied' };
    if (!response.ok) return { status: 'unavailable' };
    const json = (await response.json()) as { fields?: Record<string, unknown> };
    const data = decodeFirestoreFields(json.fields as Parameters<typeof decodeFirestoreFields>[0]) as FirestorePlainMap;
    return { status: 'found', data };
  } catch {
    return { status: 'unavailable' };
  }
}

export async function loadQrAccessTokenRecord(
  tokenId: string,
  bearerToken?: string
): Promise<QrTokenLoadResult> {
  if (!isValidQrTokenId(tokenId)) return { status: 'missing' };

  const adminResult = await loadViaAdmin(tokenId);
  if (adminResult) return adminResult;

  return loadViaRest(tokenId, bearerToken);
}
