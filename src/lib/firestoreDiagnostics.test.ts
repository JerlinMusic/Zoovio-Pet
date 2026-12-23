import assert from 'node:assert/strict';
import test from 'node:test';
import { firestoreErrorDiagnostic, OperationType, safeFirestoreOperationError } from './firestoreDiagnostics';

test('preserves the allowlisted SDK code and operation, without a path, identity or provider details', () => {
  const privateData = 'Luna /pets/private-id tutor@example.test https://private.example/file';
  const original = Object.assign(new Error(privateData), {
    code: 'firestore/permission-denied',
    cause: { auth: { uid: 'private-user', email: privateData } },
    path: privateData,
    stack: privateData,
  });
  const diagnostic = firestoreErrorDiagnostic(original, OperationType.GET);
  assert.deepEqual(diagnostic, {
    event: 'firestore_operation_failed', operationType: 'get', code: 'permission-denied',
  });
  const thrown = safeFirestoreOperationError(diagnostic);
  assert.ok(thrown instanceof Error);
  assert.equal(thrown.code, 'permission-denied');
  assert.doesNotMatch(thrown.message + thrown.stack + JSON.stringify(thrown), /private|tutor@|Luna/);
  assert.equal(thrown.cause, undefined);
});

test('does not read getters or log arbitrary code and operation values', () => {
  let reads = 0;
  const error = Object.defineProperty({}, 'code', { get: () => { reads++; return 'unavailable'; } });
  assert.equal(firestoreErrorDiagnostic(error, OperationType.LIST).code, 'unknown');
  assert.equal(reads, 0);
  assert.deepEqual(firestoreErrorDiagnostic({ code: 'user@example.test' }, 'private-path' as OperationType), {
    event: 'firestore_operation_failed', operationType: 'unknown', code: 'unknown',
  });
});
