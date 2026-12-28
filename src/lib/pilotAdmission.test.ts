import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validAdmissionCode, rememberPilotCode, readPendingPilotCode, clearPendingPilotCode } from './pilotAdmission';
import { generatePilotInviteCode } from './pilotMetrics';
test('new pilot codes are role-specific, mandatory, high entropy and strictly formatted', () => {
  const codes = new Set(Array.from({length:64}, () => generatePilotInviteCode('owner')));
  assert.equal(codes.size,64);
  for (const code of codes) { assert.ok(validAdmissionCode(code,'owner')); assert.ok(!validAdmissionCode(code,'vet')); }
  assert.ok(validAdmissionCode(generatePilotInviteCode('vet_independent'),'vet'));
  const storeCode = generatePilotInviteCode('store');
  assert.ok(validAdmissionCode(storeCode,'store'));
  assert.ok(!validAdmissionCode(storeCode,'owner'));
  assert.ok(!validAdmissionCode(storeCode,'vet'));
  for (const code of ['', 'ZV-TUT-AAAAAA','ZV-TUT-0000000000000000','ZV-TUT-AAAAAAAAAAAAAAA!', 'ZV-TUT-AAAAAAAAAAAAAAAAA']) assert.ok(!validAdmissionCode(code,'owner'));
});
test('pending code is scoped to verified email and role, and can be cleared', () => {
  const code = 'ZV-TUT-ABCDEFGHJKLMNPQR';
  rememberPilotCode('Tutor@Example.Test','owner',code);
  assert.equal(readPendingPilotCode('tutor@example.test','owner'),code);
  assert.equal(readPendingPilotCode('other@example.test','owner'),'');
  assert.equal(readPendingPilotCode('tutor@example.test','vet'),'');
  clearPendingPilotCode();
  assert.equal(readPendingPilotCode('tutor@example.test','owner'),'');
});
