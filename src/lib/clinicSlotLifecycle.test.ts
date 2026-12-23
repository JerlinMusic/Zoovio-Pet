import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clinicSlotMatches, isReleasedClinicSlot, type ClinicSlotIdentity } from './clinicSlotLifecycle';

const slot: ClinicSlotIdentity = { clinicId: 'clinic-a', clinicOwnerId: 'staff-a', branchId: 'main', professionalId: 'general', date: '2030-01-07', time: '08:00' };
const lock = { ...slot, appointmentId: 'appointment-a' };
const previous = { clinicId: slot.clinicId, clinicOwnerId: slot.clinicOwnerId, requestedDate: slot.date, requestedTime: slot.time };

test('an unchanged confirmation holds the time, but a cancellation or reprogrammed appointment elsewhere releases it', () => {
  assert.equal(isReleasedClinicSlot(lock, { ...previous, status: 'confirmada' }, slot), false);
  assert.equal(isReleasedClinicSlot(lock, { ...previous, status: 'cancelada' }, slot), true);
  assert.equal(isReleasedClinicSlot(lock, { ...previous, status: 'reprogramada', requestedTime: '09:00' }, slot), true);
  assert.equal(isReleasedClinicSlot(lock, { ...previous, status: 'confirmada', requestedDate: '2030-01-08' }, slot), true);
  assert.equal(isReleasedClinicSlot(lock, { ...previous, status: 'completada', requestedTime: '09:00' }, slot), false);
  assert.equal(isReleasedClinicSlot(lock, { ...previous, status: 'solicitada', requestedTime: '09:00' }, slot), false);
  assert.equal(isReleasedClinicSlot(lock, { ...previous, status: 'reprogramada', requestedTime: '09:0' }, slot), false);
});

test('an inconsistent clinic or mismatched full slot never qualifies for release', () => {
  assert.equal(clinicSlotMatches(lock, slot), true);
  assert.equal(clinicSlotMatches({ ...lock, branchId: 'other' }, slot), false);
  assert.equal(clinicSlotMatches({ ...lock, professionalId: 'other' }, slot), false);
  assert.equal(clinicSlotMatches({ ...lock, time: '09:00' }, slot), false);
  assert.equal(isReleasedClinicSlot(lock, { ...previous, clinicOwnerId: 'owner-b', status: 'cancelada' }, slot), false);
  assert.equal(isReleasedClinicSlot(lock, undefined, slot), false);
});

test('the clinic can choose among incoming requests without ignoring a confirmed hold', async () => {
  const { detectScheduleConflict } = await import('./vetOperationCore');
  const request = { id: 'appointment-a', requestedDate: slot.date, requestedTime: slot.time,
    clinicId: slot.clinicId, status: 'solicitada', petName: 'Luna', durationMinutes: 30 } as const;
  const { date, time, clinicId } = slot;
  const candidate = { date, startTime: time, clinicId, durationMinutes: 30 };
  const pending = request as unknown as import('../types/zoovioPet').Appointment;
  assert.equal(detectScheduleConflict(candidate, [pending], []).hasConflict, false);
  assert.equal(detectScheduleConflict(candidate, [{ ...pending, status: 'confirmada' }], []).hasConflict, true);
});
