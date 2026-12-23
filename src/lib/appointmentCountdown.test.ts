import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateAppointmentCountdown,
  getNextScheduledAppointment,
} from './appointmentCountdown';
import type { Appointment } from '../types/zoovioPet';

function makeAppointment(overrides: Partial<Appointment> = {}): Appointment {
  return {
    id: 'appt_1',
    ownerId: 'u1',
    ownerName: 'Ana',
    petId: 'p1',
    petName: 'Luna',
    petSpecies: 'Perro',
    clinicId: 'c1',
    clinicName: 'Clínica Norte',
    clinicOwnerId: 'v1',
    packetId: '',
    reason: 'Control general',
    requestedDate: '2026-11-24',
    requestedTime: '10:00',
    status: 'confirmada',
    clinicNotes: '',
    ownerNotes: '',
    ...overrides,
  };
}

test('evaluateAppointmentCountdown highlights appointments within 48 hours and computes day counts', () => {
  const now = new Date(2026, 10, 22, 10, 0, 0); // 2026-11-22 10:00 local

  const in24h = evaluateAppointmentCountdown(
    makeAppointment({ requestedDate: '2026-11-23', requestedTime: '10:00' }),
    now
  );
  assert.equal(in24h.isUpcoming, true);
  assert.equal(in24h.isWithin48Hours, true);
  assert.equal(in24h.daysUntil, 1);
  assert.match(in24h.countdownLabel, /1 día/);

  const exact48h = evaluateAppointmentCountdown(
    makeAppointment({ requestedDate: '2026-11-24', requestedTime: '10:00' }),
    now
  );
  assert.equal(exact48h.isUpcoming, true);
  assert.equal(exact48h.isWithin48Hours, true);
  assert.equal(exact48h.daysUntil, 2);
  assert.match(exact48h.countdownLabel, /2 días/);

  const beyond48h = evaluateAppointmentCountdown(
    makeAppointment({ requestedDate: '2026-11-24', requestedTime: '11:30' }),
    now
  );
  assert.equal(beyond48h.isUpcoming, true);
  assert.equal(beyond48h.isWithin48Hours, false);
  assert.equal(beyond48h.daysUntil, 2);

  const cancelled = evaluateAppointmentCountdown(
    makeAppointment({
      requestedDate: '2026-11-23',
      requestedTime: '10:00',
      status: 'cancelada',
    }),
    now
  );
  assert.equal(cancelled.isUpcoming, false);
  assert.equal(cancelled.isWithin48Hours, false);
});

test('getNextScheduledAppointment picks the soonest non-terminal upcoming appointment', () => {
  const now = new Date(2026, 10, 22, 9, 0, 0); // 2026-11-22 09:00 local
  const appts: Appointment[] = [
    makeAppointment({
      id: 'past',
      requestedDate: '2026-11-21',
      requestedTime: '10:00',
      status: 'confirmada',
    }),
    makeAppointment({
      id: 'later',
      requestedDate: '2026-11-27',
      requestedTime: '15:00',
      status: 'confirmada',
    }),
    makeAppointment({
      id: 'cancelled_soon',
      requestedDate: '2026-11-22',
      requestedTime: '11:00',
      status: 'cancelada',
    }),
    makeAppointment({
      id: 'next_soon',
      requestedDate: '2026-11-23',
      requestedTime: '08:30',
      status: 'solicitada',
    }),
  ];

  const next = getNextScheduledAppointment(appts, now);
  assert.ok(next);
  assert.equal(next.appointment.id, 'next_soon');
  assert.equal(next.countdown.isWithin48Hours, true);
  assert.equal(next.countdown.daysUntil, 1);
});
