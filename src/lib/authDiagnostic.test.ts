import assert from 'node:assert/strict';
import test from 'node:test';
import { isAuthDiagnosticEnabled, sanitizeAuthDiagnostic } from './authDiagnostic';

test('auth diagnostic never keeps identifiers or free text', () => {
  const safe = sanitizeAuthDiagnostic({
    init: 'initializeAuth local',
    lastEvent: 'user someone@example.com',
    hasUser: true,
    screen: 'login',
    errorCode: 'auth/session-lost',
  } as never);
  assert.equal(JSON.stringify(safe).includes('@'), false);
  assert.equal(safe.hasUser, true);
  assert.equal(safe.errorCode, 'auth/session-lost');
  assert.equal(isAuthDiagnosticEnabled('?vista=movil&diag=auth'), true);
  assert.equal(isAuthDiagnosticEnabled('?vista=movil'), false);
});
