import test from 'node:test';
import assert from 'node:assert/strict';
import type { Appointment, Clinic } from '../types/zoovioPet.ts';
import {
  calculateDistanceKm,
  getDefaultClinicServices,
  resolveClinicCatalog,
  detectAppointmentScheduleConflict,
  formatDistanceKm,
  getConflictFreeTimeSuggestions,
} from './careHub.ts';

const baseAppt = (overrides: Partial<Appointment>): Appointment => ({
  id: 'appt_1',
  ownerId: 'owner_1',
  ownerName: 'Jerlin',
  petId: 'luna',
  petName: 'Luna',
  petSpecies: 'Perro',
  clinicId: 'clinic_a',
  clinicName: 'Clínica Bosque Verde',
  clinicOwnerId: 'vet_1',
  packetId: '',
  reason: 'Control preventivo',
  requestedDate: '2026-12-01',
  requestedTime: '10:30',
  status: 'confirmada',
  clinicNotes: '',
  ownerNotes: '',
  ...overrides,
});

test('detectAppointmentScheduleConflict flags confirmed appointments at the same date and time across clinics', () => {
  const appointments: Appointment[] = [
    baseAppt({ id: 'appt_confirmed', clinicId: 'clinic_a', status: 'confirmada' }),
    baseAppt({ id: 'appt_cancelled', clinicId: 'clinic_b', requestedTime: '14:00', status: 'cancelada' }),
  ];

  const crossClinicConflict = detectAppointmentScheduleConflict({
    appointments,
    requestedDate: '2026-12-01',
    requestedTime: '10:30',
    targetClinicId: 'clinic_b',
    targetPetId: 'milo',
  });

  assert.equal(crossClinicConflict.hasConflict, true);
  assert.equal(crossClinicConflict.conflictingAppointment?.id, 'appt_confirmed');
  assert.equal(crossClinicConflict.sameClinic, false);
  assert.ok(crossClinicConflict.suggestedNextTime && crossClinicConflict.suggestedNextTime !== '10:30');
  assert.match(crossClinicConflict.message, /cita confirmada/i);

  const cancelledSlot = detectAppointmentScheduleConflict({
    appointments,
    requestedDate: '2026-12-01',
    requestedTime: '14:00',
    targetClinicId: 'clinic_b',
  });
  assert.equal(cancelledSlot.hasConflict, false);
  assert.equal(cancelledSlot.conflictingAppointment, null);
});

test('detectAppointmentScheduleConflict excludes pending/completed appointments and prioritizes same-clinic match', () => {
  const appointments: Appointment[] = [
    baseAppt({ id: 'appt_pending', clinicId: 'clinic_target', requestedTime: '09:00', status: 'solicitada' }),
    baseAppt({ id: 'appt_other', clinicId: 'clinic_other', requestedTime: '11:00', status: 'confirmada' }),
    baseAppt({ id: 'appt_same', clinicId: 'clinic_target', requestedTime: '11:00', status: 'confirmada' }),
  ];

  const pendingCheck = detectAppointmentScheduleConflict({
    appointments,
    requestedDate: '2026-12-01',
    requestedTime: '09:00',
    targetClinicId: 'clinic_target',
  });
  assert.equal(pendingCheck.hasConflict, false);

  const prioritizedCheck = detectAppointmentScheduleConflict({
    appointments,
    requestedDate: '2026-12-01',
    requestedTime: '11:00',
    targetClinicId: 'clinic_target',
  });
  assert.equal(prioritizedCheck.hasConflict, true);
  assert.equal(prioritizedCheck.conflictingAppointment?.id, 'appt_same');
  assert.equal(prioritizedCheck.sameClinic, true);

  const freeSlots = getConflictFreeTimeSuggestions('2026-12-01', appointments, 'clinic_target');
  assert.ok(!freeSlots.includes('09:00'));
  assert.ok(!freeSlots.includes('11:00'));
  assert.ok(freeSlots.includes('08:00'));
});

test('calculateDistanceKm and formatDistanceKm compute accurate proximity distances', () => {
  // Calle 72 Chapinero (~4.658, -74.060) to Usaquén (~4.696, -74.041) in Bogotá
  const bogotaDistance = calculateDistanceKm(4.658, -74.06, 4.696, -74.041);
  assert.ok(bogotaDistance > 4.2 && bogotaDistance < 5.2, `Expected ~4.7km, got ${bogotaDistance}`);
  assert.equal(formatDistanceKm(bogotaDistance), `${Number(bogotaDistance.toFixed(1))} km`);
  assert.equal(formatDistanceKm(0.45), '450 m');
});

test('configured catalog never restores paused or archived defaults', () => {
  const clinic = {id:'clinic_a', ownerId:'vet_1', name:'Demo'} as Clinic;
  const defaults = getDefaultClinicServices(clinic);
  assert.ok(defaults.length > 0);
  assert.equal(resolveClinicCatalog(clinic, []).length, defaults.length);
  const service = {...defaults[0], isActive:false};
  assert.deepEqual(resolveClinicCatalog(clinic, [service]), []);
  assert.deepEqual(resolveClinicCatalog(clinic, [service], true), [service]);
  assert.deepEqual(resolveClinicCatalog(clinic, [{...service, isArchived:true}], true), []);
  assert.deepEqual(resolveClinicCatalog({...clinic,catalogConfigured:true}, []), []);
  assert.equal(resolveClinicCatalog(clinic, [{...service,clinicId:'clinic_b'}]).length, defaults.length);
});
