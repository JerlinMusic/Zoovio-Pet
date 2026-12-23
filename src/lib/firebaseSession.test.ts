import assert from 'node:assert/strict';
import test from 'node:test';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { getAdminAuth } from './firebaseAdmin.ts';
import { requireVerifiedFirebaseSession } from './firebaseSession.ts';

test('Firebase backend requires revocation check for every request and rejects any lookup failure', async (t) => {
  const original = process.env.FIREBASE_SESSION_REVOCATION_MODE;
  process.env.FIREBASE_SESSION_REVOCATION_MODE = 'admin';
  t.after(() => { if (original === undefined) delete process.env.FIREBASE_SESSION_REVOCATION_MODE; else process.env.FIREBASE_SESSION_REVOCATION_MODE = original; });
  const verified = { uid: 'test-identity', email_verified: true, firebase: { sign_in_provider: 'password' } } as DecodedIdToken;
  const auth = getAdminAuth();
  const verify = t.mock.method(auth, 'verifyIdToken', async (_token: string, checkRevoked?: boolean) => {
    assert.equal(checkRevoked, true);
    return verified;
  });
  assert.equal((await requireVerifiedFirebaseSession('Bearer sample-token')).uid, verified.uid);
  assert.equal((await requireVerifiedFirebaseSession('Bearer sample-token')).uid, verified.uid);
  assert.equal(verify.mock.callCount(), 2, 'A previous successful validation cannot bypass revocation lookup');
  for (const code of ['auth/id-token-revoked', 'auth/user-disabled', 'auth/user-not-found',
    'auth/id-token-expired', 'auth/invalid-id-token', 'auth/insufficient-permission', 'auth/internal-error']) {
    verify.mock.mockImplementation(async () => { throw Object.assign(new Error('sensitive raw SDK detail'), { code }); });
    await assert.rejects(requireVerifiedFirebaseSession('Bearer sample-token'), /^(Error: )?(SESSION_REVOKED|INVALID_SESSION)$/);
  }
  verify.mock.mockImplementation(async () => ({ ...verified, email_verified: false }));
  await assert.rejects(requireVerifiedFirebaseSession('Bearer sample-token'), /UNVERIFIED_ACCOUNT/);
  verify.mock.mockImplementation(async () => ({
    ...verified, email_verified: false, phone_number: '+573000000000', firebase: { sign_in_provider: 'phone' },
  } as DecodedIdToken));
  assert.equal((await requireVerifiedFirebaseSession('Bearer sample-token')).uid, verified.uid);
  await assert.rejects(requireVerifiedFirebaseSession(undefined), /MISSING_AUTH_HEADER/);
  await assert.rejects(requireVerifiedFirebaseSession('Bearer token extra'), /INVALID_TOKEN_FORMAT/);
});

test('Starter Tier checks Firebase REST revocation for every cryptographically verified session', async (t) => {
  const original = process.env.FIREBASE_SESSION_REVOCATION_MODE;
  process.env.FIREBASE_SESSION_REVOCATION_MODE = 'rest';
  t.after(() => { if (original === undefined) delete process.env.FIREBASE_SESSION_REVOCATION_MODE; else process.env.FIREBASE_SESSION_REVOCATION_MODE = original; });
  const auth = getAdminAuth();
  const verified = { uid: 'rest-user', auth_time: 100, email_verified: true, firebase: { sign_in_provider: 'password' } } as DecodedIdToken;
  const verify = t.mock.method(auth, 'verifyIdToken', async (_token: string, checkRevoked?: boolean) => {
    assert.equal(checkRevoked, false);
    return verified;
  });
  let payload: unknown = { users: [{ localId: verified.uid, validSince: '100' }] };
  let httpStatus = 200;
  const lookup = t.mock.method(globalThis, 'fetch', async (url: string, options?: RequestInit) => {
    assert.equal(new URL(url).origin, 'https://identitytoolkit.googleapis.com');
    assert.equal(new URL(url).pathname, '/v1/accounts:lookup');
    assert.equal(options?.method, 'POST');
    assert.equal(options?.cache, 'no-store');
    assert.equal(options?.redirect, 'error');
    assert.deepEqual(JSON.parse(String(options?.body)), { idToken: 'sample-token' });
    return new Response(JSON.stringify(payload), { status: httpStatus });
  });
  assert.equal((await requireVerifiedFirebaseSession('Bearer sample-token')).uid, verified.uid);
  assert.equal((await requireVerifiedFirebaseSession('Bearer sample-token')).uid, verified.uid);
  assert.equal(verify.mock.callCount(), 2);
  assert.equal(lookup.mock.callCount(), 2, 'No cached authorization or lookup bypass');

  payload = { users: [{ localId: verified.uid, validSince: '101' }] };
  await assert.rejects(requireVerifiedFirebaseSession('Bearer sample-token'), /SESSION_REVOKED/);
  payload = { users: [{ localId: verified.uid, validSince: '100', disabled: true }] };
  await assert.rejects(requireVerifiedFirebaseSession('Bearer sample-token'), /SESSION_REVOKED/);

  for (const invalid of [
    null, {}, { users: [] }, { users: [null] },
    { users: [{ localId: 'other', validSince: '100' }] },
    { users: [{ localId: verified.uid }] },
    { users: [{ localId: verified.uid, validSince: 'NaN' }] },
    { users: [{ localId: verified.uid, validSince: '-1' }] },
    { users: [{ localId: verified.uid, validSince: '999999999999999999999' }] },
    { users: [{ localId: verified.uid, validSince: '100', disabled: 'false' }] },
    { users: [{ localId: verified.uid, validSince: '100' }, { localId: 'other' }] },
  ]) {
    payload = invalid;
    await assert.rejects(requireVerifiedFirebaseSession('Bearer sample-token'), /INVALID_SESSION/);
  }
  for (const code of ['INVALID_ID_TOKEN', 'TOKEN_EXPIRED', 'USER_DISABLED', 'USER_NOT_FOUND']) {
    httpStatus = 400;
    payload = { error: { message: code } };
    await assert.rejects(requireVerifiedFirebaseSession('Bearer sample-token'), /SESSION_REVOKED/);
  }
  for (const status of [429, 500, 503]) {
    httpStatus = status;
    payload = { error: { message: 'INTERNAL_ERROR' } };
    await assert.rejects(requireVerifiedFirebaseSession('Bearer sample-token'), /INVALID_SESSION/);
  }
  lookup.mock.mockImplementation(async () => { throw new Error('sensitive network error'); });
  await assert.rejects(requireVerifiedFirebaseSession('Bearer sample-token'), /INVALID_SESSION/);
  const count = lookup.mock.callCount();
  verify.mock.mockImplementation(async () => { throw new Error('invalid JWT'); });
  await assert.rejects(requireVerifiedFirebaseSession('Bearer sample-token'), /INVALID_SESSION/);
  assert.equal(lookup.mock.callCount(), count, 'No REST request for invalid JWT');
});

test('backend denies a verified identity without an admitted workspace profile', async t => {
  const { requireAdmittedFirebaseSession } = await import('./firebaseSession.ts');
  const previous = process.env.FIREBASE_SESSION_REVOCATION_MODE;
  process.env.FIREBASE_SESSION_REVOCATION_MODE = 'admin';
  t.after(() => { if (previous === undefined) delete process.env.FIREBASE_SESSION_REVOCATION_MODE; else process.env.FIREBASE_SESSION_REVOCATION_MODE = previous; });
  t.mock.method(getAdminAuth(),'verifyIdToken',async () => ({uid:'admitted-test',email_verified:true,firebase:{sign_in_provider:'google.com'}} as DecodedIdToken));
  let exists = false;
  let owner = 'admitted-test';
  t.mock.method(globalThis,'fetch',async (url: string, init?: RequestInit) => {
    assert.ok(url.endsWith('/documents/users/admitted-test'));
    assert.equal((init?.headers as Record<string,string>).Authorization,'Bearer token');
    return exists ? new Response(JSON.stringify({fields:{uid:{stringValue:owner}}}),{status:200}) : new Response('{}',{status:404});
  });
  await assert.rejects(requireAdmittedFirebaseSession('Bearer token'),/ADMISSION_REQUIRED/);
  exists=true;owner='other';
  await assert.rejects(requireAdmittedFirebaseSession('Bearer token'),/ADMISSION_REQUIRED/);
  owner='admitted-test';
  assert.equal((await requireAdmittedFirebaseSession('Bearer token')).uid,'admitted-test');
});
