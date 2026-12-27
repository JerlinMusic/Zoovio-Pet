import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeNavigationContext,
  resolveRestoredId,
  processStateLabel,
  describeRecoverableError,
  tableWindow,
} from './experienceContinuity.ts';

test('contexto: conserva solo ids válidos y recientes', () => {
  const now = Date.now();
  assert.deepEqual(
    sanitizeNavigationContext({ petId: ' luna ', section: 'salud', clinicalNote: 'secreto', updatedAt: now }, now),
    { petId: 'luna', section: 'salud', updatedAt: now },
  );
  assert.equal(sanitizeNavigationContext({ petId: 'luna', updatedAt: now - 8 * 864e5 }, now), null);
  assert.equal(sanitizeNavigationContext({ updatedAt: now }, now), null);
  assert.equal(sanitizeNavigationContext(null, now), null);
});

test('contexto restaurado solo si el id sigue autorizado', () => {
  assert.equal(resolveRestoredId('luna', ['luna', 'max']), 'luna');
  assert.equal(resolveRestoredId('ajena', ['luna']), '');
  assert.equal(resolveRestoredId(undefined, ['luna']), '');
});

test('estados de proceso en lenguaje claro', () => {
  assert.match(processStateLabel('borrador'), /sin guardar/);
  assert.match(processStateLabel('error'), /reintentar/);
  assert.match(processStateLabel('sin_conexion'), /conserva/);
});

test('errores recuperables distinguen reintento y permiso', () => {
  assert.equal(describeRecoverableError({ code: 'firestore/unavailable' }).retryable, true);
  assert.equal(describeRecoverableError({ code: 'permission-denied' }).retryable, false);
  assert.ok(describeRecoverableError({ code: 'resource-exhausted' }).retryDelayMs >= 15_000);
  assert.ok(describeRecoverableError(new Error('x'), 3).retryDelayMs > describeRecoverableError(new Error('x'), 0).retryDelayMs);
});

test('ventana de tabla grande acota página y filas', () => {
  const rows = Array.from({ length: 230 }, (_, i) => i);
  const w = tableWindow(rows, 99, 50);
  assert.equal(w.totalPages, 5);
  assert.equal(w.page, 4);
  assert.equal(w.rows.length, 30);
  assert.equal(w.hasNext, false);
  assert.equal(tableWindow([], 0).totalPages, 1);
});
