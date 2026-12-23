import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveLabOrderWrite } from './labOrderWrite.ts';
import type { ClinicVetOp } from '../types/zoovioPet';

const scope = { clinicId: 'clinic_demo', clinicOwnerId: 'vet_demo', petId: 'pet_demo', branchId: 'main' };
const draft = {
  id: 'persisted_legacy', ...scope, opType: 'lab_order', status: 'en_proceso',
  payloadJson: JSON.stringify({ id: 'lab_original' }), updatedAtIso: '2026-12-08',
} as ClinicVetOp;

test('publishing a pending lab order retains its persisted identity, including older rows', () => {
  const write = resolveLabOrderWrite('lab_original', [draft], scope);
  assert.equal(write.id, 'persisted_legacy');
  assert.equal(write.existing, draft);
  assert.equal(write.allowed, true);
});

test('a completed lab order cannot be rewritten even if an old draft duplicate remains', () => {
  const complete = { ...draft, id: 'persisted_final', status: 'completado' };
  assert.equal(resolveLabOrderWrite('lab_original', [draft, complete], scope).allowed, false);
  assert.equal(resolveLabOrderWrite('persisted_legacy', [draft], { ...scope, petId: 'different_pet' }).allowed, false);
});
