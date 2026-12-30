import assert from 'node:assert/strict';
import test from 'node:test';
import {
  attachBackupIntegrity,
  canonicalizeBackupPayload,
  verifyBackupIntegrity,
} from './backupIntegrity.ts';

test('attachBackupIntegrity seals a JSON bundle deterministically regardless of key order or whitespace', async () => {
  const sample = {
    schemaVersion: 'zoovio.health/1.0',
    bundleId: 'bundle-test-1',
    patient: { zoovioId: 'ZV-001', name: 'Luna' },
    events: [{ recordId: 'r1', title: 'Vacuna anual' }],
  };
  const sealed = await attachBackupIntegrity(sample, new Date('2026-12-30T00:00:00.000Z'));
  assert.equal(sealed.backupIntegrity.algorithm, 'SHA-256');
  assert.match(sealed.backupIntegrity.digest, /^[a-f0-9]{64}$/);
  assert.ok(sealed.backupIntegrity.canonicalBytes > 0);

  // Reorder keys at top level and nested levels; integrity must remain valid.
  const reordered = {
    events: [{ title: 'Vacuna anual', recordId: 'r1' }],
    backupIntegrity: sealed.backupIntegrity,
    patient: { name: 'Luna', zoovioId: 'ZV-001' },
    bundleId: 'bundle-test-1',
    schemaVersion: 'zoovio.health/1.0',
  };
  assert.equal(canonicalizeBackupPayload(sealed), canonicalizeBackupPayload(reordered));
  const check = await verifyBackupIntegrity(reordered);
  assert.equal(check.status, 'verified');
});

test('verifyBackupIntegrity detects tampered content and handles legacy unsigned backups', async () => {
  const original = {
    schemaVersion: 'zoovio.health/1.0',
    bundleId: 'bundle-test-2',
    patient: { zoovioId: 'ZV-002', name: 'Milo' },
    events: [{ recordId: 'r1', title: 'Control sano', notes: 'Sin hallazgos' }],
  };
  const sealed = await attachBackupIntegrity(original, new Date('2026-12-30T00:00:00.000Z'));

  // Tamper with a single field.
  const tampered = structuredClone(sealed);
  tampered.events[0].notes = 'Alterado manualmente';
  const tamperedResult = await verifyBackupIntegrity(tampered);
  assert.equal(tamperedResult.status, 'tampered');
  assert.match(tamperedResult.reason, /no coincide/i);

  // Invalid seal metadata must be rejected as tampered.
  const brokenSeal = { ...original, backupIntegrity: { algorithm: 'SHA-256', digest: 'invalid' } };
  const brokenResult = await verifyBackupIntegrity(brokenSeal);
  assert.equal(brokenResult.status, 'tampered');

  // Legacy export without seal reports unsigned honestly.
  const unsignedResult = await verifyBackupIntegrity(original);
  assert.equal(unsignedResult.status, 'unsigned');
});
