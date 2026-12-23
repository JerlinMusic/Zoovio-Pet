import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTimeToMinutes, detectScheduleConflict, normalizeSpanishText, normalizeIdentifierCode, buildIdempotencyLockId, buildScheduleSlotLockId, validateKardexAdministration } from './vetOperationCore';
import type { HospitalizationCase, ScheduleBlockEntry } from '../types/zoovioPet';
test('scheduling and safe identifiers remain independent of PDF rendering', () => {
  assert.equal(parseTimeToMinutes('08:30'), 510);
  assert.equal(parseTimeToMinutes('24:00'), null);
  assert.equal(normalizeSpanishText('  MÉDICO '), 'medico');
  assert.equal(normalizeIdentifierCode(' ab-1 '), 'AB-1');
  assert.equal(buildIdempotencyLockId('kardex_admin',['p/1']), 'idem_kardex_admin_p_1');
  assert.equal(buildScheduleSlotLockId({clinicId:'c',date:'2026-12-05',time:'08:30'}), 'slot_c_main_clinic_2026-12-05_08_30');
});
test('existing block and adjacent free slot', () => {
  const base = {clinicId:'c',date:'2026-12-05',startTime:'08:30',durationMinutes:30};
  const block = {clinicId:'c',date:base.date,startTime:'08:45',endTime:'09:00',reason:'Prueba'} as ScheduleBlockEntry;
  assert.equal(detectScheduleConflict(base, [], [block]).hasConflict,true);
  assert.equal(detectScheduleConflict({...base,startTime:'09:00'}, [], [block]).hasConflict,false);
});
test('discharged hospitalization blocks administration', () => {
  const patient = {status:'alta_clinica',orders:[]} as unknown as HospitalizationCase;
  assert.equal(validateKardexAdministration(patient,'o','2026-12-05','08:00').allowed,false);
});
