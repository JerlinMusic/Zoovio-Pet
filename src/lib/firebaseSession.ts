import type { DecodedIdToken } from 'firebase-admin/auth';
import { ADMIN_FIREBASE_PROJECT_ID, ADMIN_FIRESTORE_DATABASE_ID, getAdminAuth } from './firebaseAdmin.ts';
import { createFirestoreRestDeps, isValidFirestoreDocId } from './serverVetAuth.ts';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

export interface VerifiedFirebaseCaller {
  uid: string;
  emailVerified: boolean;
  signInProvider: string;
}

const REVOKED_LOOKUP_CODES = new Set([
  'INVALID_ID_TOKEN', 'TOKEN_EXPIRED', 'USER_DISABLED', 'USER_NOT_FOUND',
  'INVALID_REFRESH_TOKEN',
]);

type SessionLookupAccount = {
  localId?: unknown;
  validSince?: unknown;
  disabled?: unknown;
};

type SessionLookupResponse = {
  users?: unknown;
  error?: { message?: unknown };
};

/**
 * Explicitly select one revocation authority, with no runtime fallback.
 * Starter Tier cannot issue a Firebase Admin credential: use Firebase's
 * authenticated, own-account REST lookup instead. It reports the revocation
 * boundary (validSince) or rejects the stale ID token. The Admin SDK still
 * independently validates the JWT's signature, issuer, audience and expiry.
 * Admin mode remains available for credentialed environments and emulators.
 */
function revocationMode(): 'admin' | 'rest' {
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    if (process.env.NODE_ENV === 'production') throw new Error('INVALID_SESSION');
    return 'admin';
  }
  const mode = process.env.FIREBASE_SESSION_REVOCATION_MODE ?? 'rest';
  if (mode !== 'admin' && mode !== 'rest') throw new Error('INVALID_SESSION');
  return mode;
}

async function checkRestRevocation(token: string, decoded: DecodedIdToken): Promise<void> {
  // Restrict the credential-free lookup to the same configured Firebase project.
  if (ADMIN_FIREBASE_PROJECT_ID !== firebaseConfig.projectId ||
      typeof firebaseConfig.apiKey !== 'string' || !firebaseConfig.apiKey ||
      !Number.isSafeInteger(decoded.auth_time) || decoded.auth_time < 0) {
    throw new Error('INVALID_SESSION');
  }

  let response: Response;
  let data: SessionLookupResponse;
  try {
    response = await fetch(
      'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' +
        encodeURIComponent(firebaseConfig.apiKey), {
        method: 'POST',
        redirect: 'error',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: token }),
        signal: AbortSignal.timeout(8000),
      },
    );
    data = await response.json() as SessionLookupResponse;
  } catch {
    // No cached success, local decoding, or permissive behavior on network errors.
    throw new Error('INVALID_SESSION');
  }

  if (!response.ok) {
    const code = data?.error?.message;
    if ([400, 401, 403].includes(response.status) &&
        typeof code === 'string' && REVOKED_LOOKUP_CODES.has(code)) {
      throw new Error('SESSION_REVOKED');
    }
    throw new Error('INVALID_SESSION');
  }

  if (!Array.isArray(data?.users) || data.users.length !== 1) {
    throw new Error('INVALID_SESSION');
  }
  const account = data.users[0] as SessionLookupAccount | null;
  if (!account || account.localId !== decoded.uid ||
      (account.disabled !== undefined && typeof account.disabled !== 'boolean')) {
    throw new Error('INVALID_SESSION');
  }
  if (account.disabled === true) throw new Error('SESSION_REVOKED');
  if (typeof account.validSince !== 'string' || !/^\d+$/.test(account.validSince)) {
    throw new Error('INVALID_SESSION');
  }
  const validSince = Number(account.validSince);
  if (!Number.isSafeInteger(validSince) || validSince < 0) {
    throw new Error('INVALID_SESSION');
  }
  if (decoded.auth_time < validSince) throw new Error('SESSION_REVOKED');
}

/** The single trust boundary: validate cryptographic identity and current
 * Firebase revocation state on every request. Fail closed on any uncertainty.
 */
export async function requireVerifiedFirebaseSession(
  authHeader: string | undefined
): Promise<DecodedIdToken> {
  if (!authHeader) throw new Error('MISSING_AUTH_HEADER');
  const match = /^Bearer\s+([^\s]+)$/i.exec(authHeader.trim());
  if (!match) throw new Error('INVALID_TOKEN_FORMAT');
  const mode = revocationMode();
  let decoded: DecodedIdToken;
  try {
    decoded = await getAdminAuth().verifyIdToken(match[1], mode === 'admin');
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    if (code === 'auth/id-token-revoked' || code === 'auth/user-disabled' ||
        code === 'auth/user-not-found') {
      throw new Error('SESSION_REVOKED');
    }
    throw new Error('INVALID_SESSION');
  }
  if (mode === 'rest') await checkRestRevocation(match[1], decoded);

  const hasVerifiedEmail = decoded.email_verified === true;
  const hasVerifiedPhone = decoded.firebase?.sign_in_provider === 'phone' &&
    typeof decoded.phone_number === 'string' && decoded.phone_number.length >= 8;
  if (!hasVerifiedEmail && !hasVerifiedPhone) throw new Error('UNVERIFIED_ACCOUNT');
  return decoded;
}

/** Same workspace boundary as Firestore, using the caller's own authenticated
 * REST read (no paid Identity Platform or Admin database credentials required). */
export async function requireAdmittedFirebaseSession(authHeader: string | undefined): Promise<DecodedIdToken> {
  const decoded = await requireVerifiedFirebaseSession(authHeader);
  if (!isValidFirestoreDocId(decoded.uid)) throw new Error('ADMISSION_REQUIRED');
  const deps = createFirestoreRestDeps({
    projectId: ADMIN_FIREBASE_PROJECT_ID,
    databaseId: ADMIN_FIRESTORE_DATABASE_ID || '(default)',
    bearerToken: authHeader,
    emulatorHost: process.env.NODE_ENV === 'production' ? undefined : process.env.FIRESTORE_EMULATOR_HOST,
  });
  const profile = await deps.fetchDocument('users/' + decoded.uid);
  if (!profile || profile.uid !== decoded.uid) throw new Error('ADMISSION_REQUIRED');
  return decoded;
}

export async function requireVerifiedFirebaseBearerToken(
  authHeader: string | undefined
): Promise<VerifiedFirebaseCaller> {
  const decoded = await requireAdmittedFirebaseSession(authHeader);
  return {
    uid: decoded.uid,
    emailVerified: decoded.email_verified === true,
    signInProvider: decoded.firebase?.sign_in_provider || '',
  };
}
