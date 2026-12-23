import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildBatchCalendarIcs,
  buildCalendarIcs,
  collectMedicalCalendarEvents,
} from './icsExport';

test('buildCalendarIcs generates a valid single VEVENT calendar', async () => {
  const res = buildCalendarIcs({
    id: 'vac-1',
    kind: 'vacuna',
    petName: 'Luna',
    speciesLabel: 'Perro',
    eventTitle: 'Antirrábica',
    dateStr: '2026-06-15',
    clinic: 'Vet Care',
  });
  assert.ok(res);
  assert.equal(res.filename, 'Zoovio-Pet-proxima-vacuna-luna-20260615.ics');
  const text = await res.blob.text();
  assert.match(text, /BEGIN:VCALENDAR/);
  assert.match(text, /BEGIN:VEVENT/);
  assert.match(text, /DTSTART;VALUE=DATE:20260615/);
  assert.match(text, /SUMMARY:Próxima vacuna: Antirrábica \(Luna\)/);
  assert.match(text, /END:VCALENDAR/);
});

test('collectMedicalCalendarEvents gathers appointments, entries, follow-ups, and treatments without duplicates or cancelled items', () => {
  const collected = collectMedicalCalendarEvents({
    pets: [{ id: 'pet-1', name: 'Luna', speciesLabel: 'Perro' }],
    appointments: [
      {
        id: 'appt-1',
        petId: 'pet-1',
        petName: 'Luna',
        clinicName: 'Clínica Norte',
        reason: 'Control anual',
        requestedDate: '2026-05-20',
        requestedTime: '14:30',
        status: 'confirmada',
      },
      {
        id: 'appt-2',
        petId: 'pet-1',
        petName: 'Luna',
        clinicName: 'Clínica Norte',
        reason: 'Cita cancelada',
        requestedDate: '2026-05-22',
        requestedTime: '10:00',
        status: 'cancelada',
      },
    ],
    entries: [
      {
        id: 'rec-1',
        petId: 'pet-1',
        petName: 'Luna',
        typeLabel: 'Vacuna',
        title: 'Polivalente',
        date: '2026-04-10',
        followUp: '2027-04-10',
        clinic: 'Clínica Norte',
        sample: false,
      },
      {
        id: 'rec-sample',
        petId: 'pet-1',
        petName: 'Luna',
        typeLabel: 'Vacuna',
        title: 'Ejemplo',
        date: '2026-04-12',
        sample: true,
      },
    ],
    medicationPlans: [
      {
        id: 'med-1',
        petId: 'pet-1',
        petName: 'Luna',
        medicationName: 'Amoxicilina',
        dosage: '250 mg',
        startDate: '2026-05-18',
        durationDays: 7,
        dailyTimes: ['08:00', '20:00'],
        status: 'activo',
      },
    ],
  });

  assert.equal(collected.length, 4);
  assert.equal(collected[0].category, 'vacuna');
  assert.equal(collected[1].category, 'tratamiento');
  assert.equal(collected[1].timeStr, '08:00');
  assert.equal(collected[2].category, 'cita');
  assert.equal(collected[2].timeStr, '14:30');
  assert.equal(collected[3].category, 'proxima_vacuna');
});

test('buildBatchCalendarIcs emits multiple VEVENT blocks with timed and all-day formatting', async () => {
  const events = collectMedicalCalendarEvents({
    pets: [{ id: 'pet-1', name: 'Milo', speciesLabel: 'Gato' }],
    appointments: [
      {
        id: 'a1',
        petId: 'pet-1',
        petName: 'Milo',
        clinicName: 'Vet Sur',
        reason: 'Revisión dental',
        requestedDate: '2026-07-10',
        requestedTime: '09:15',
        status: 'solicitada',
      },
    ],
    entries: [
      {
        id: 'e1',
        petId: 'pet-1',
        petName: 'Milo',
        typeLabel: 'Vacuna',
        title: 'Triple felina',
        date: '2026-06-01',
        followUp: '2027-06-01',
        clinic: 'Vet Sur',
      },
    ],
  });

  const batch = buildBatchCalendarIcs(events, { filenameLabel: 'Milo' });
  assert.ok(batch);
  assert.equal(batch.eventCount, 3);
  assert.match(batch.filename, /^Zoovio-Pet-Calendario-milo-\d{8}\.ics$/);

  const text = await batch.blob.text();
  const veventMatches = text.match(/BEGIN:VEVENT/g) || [];
  assert.equal(veventMatches.length, 3);
  assert.match(text, /DTSTART:20260710T091500/);
  assert.match(text, /DTEND:20260710T101500/);
  assert.match(text, /DTSTART;VALUE=DATE:20270601/);
  assert.match(text, /TRIGGER:-PT2H/);
  assert.match(text, /TRIGGER:-P1D/);
  assert.equal(buildBatchCalendarIcs([]), null);
});
