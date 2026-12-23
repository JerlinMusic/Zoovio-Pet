import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createFormSubmitGate,
  describeFormFailure,
  FORM_UNCONFIRMED_MESSAGE,
  isFormOffline,
} from './formSubmitResilience';

test('blocks two submits in the same turn until the first write settles', async () => {
  const gate = createFormSubmitGate();
  const release = gate.tryAcquire();
  assert.ok(release);
  assert.equal(gate.hasPending(), true);
  assert.equal(gate.tryAcquire(), undefined);
  await Promise.resolve();
  assert.equal(gate.tryAcquire(), undefined);
  release();
  assert.equal(gate.hasPending(), false);
  assert.ok(gate.tryAcquire());
});

test('a previous cleanup cannot unlock a later write', () => {
  const gate = createFormSubmitGate();
  const releaseFirst = gate.tryAcquire();
  assert.ok(releaseFirst);
  releaseFirst();
  const releaseSecond = gate.tryAcquire();
  assert.ok(releaseSecond);
  releaseFirst();
  assert.equal(gate.tryAcquire(), undefined);
  releaseSecond();
  assert.equal(gate.hasPending(), false);
});

test('a lost network acknowledgement tells the user to check before resending', () => {
  for (const code of ['unavailable', 'auth/network-request-failed', 'firestore/deadline-exceeded']) {
    assert.equal(describeFormFailure({ code }, 'fallback'), FORM_UNCONFIRMED_MESSAGE);
  }
  assert.equal(describeFormFailure(new Error('Permiso requerido'), 'fallback'), 'Permiso requerido');
  assert.equal(describeFormFailure(null, 'fallback'), 'fallback');
});

test('a disconnected browser is distinguished from an online or server environment', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  try {
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: false } });
    assert.equal(isFormOffline(), true);
    assert.equal(describeFormFailure(new Error('network dropped'), 'fallback'), FORM_UNCONFIRMED_MESSAGE);
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: true } });
    assert.equal(isFormOffline(), false);
  } finally {
    if (original) Object.defineProperty(globalThis, 'navigator', original);
    else Reflect.deleteProperty(globalThis, 'navigator');
  }
});
