import assert from 'node:assert/strict';
import test from 'node:test';
import type { Appointment } from '../types/zoovioPet';
import { demoCalendarEvents } from './demoCalendar';
import { buildBatchCalendarIcs } from './icsExport';

test('demo calendar exports only the chosen future appointments, with Bogotá time and no alerts', async () => {
  const sample = {
    id: 'example', petId: 'luna', petName: 'Luna Demo', requestedDate: '2026-12-08',
    requestedTime: '16:30', status: 'solicitada', durationMinutes: 20, clinicNotes: 'No incluir',
  } as Appointment;
  const events = demoCalendarEvents([
    sample, { ...sample, id: 'old', requestedDate: '2026-12-06' },
    { ...sample, id: 'cancelled', status: 'cancelada' },
    { ...sample, id: 'other', petId: 'milo' },
  ], 'luna', { date: '2026-12-07', time: '09:00' });
  assert.equal(events.length, 1);
  const calendar = buildBatchCalendarIcs(events);
  assert.ok(calendar);
  const ics = await calendar.blob.text();
  assert.match(ics, /DTSTART:20261208T213000Z/);
  assert.match(ics, /DTEND:20261208T215000Z/);
  assert.match(ics, /STATUS:TENTATIVE/);
  assert.doesNotMatch(ics, /VALARM|No incluir/);
});
