import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUpcomingHealthItems,
  type UpcomingSourceAppointment,
  type UpcomingSourceEntry,
} from './upcomingEvents';

const TODAY_MS = Date.UTC(2026, 10, 21); // 2026-11-21

test('buildUpcomingHealthItems filters to next 30 days and prioritizes pending status first', () => {
  const entries: UpcomingSourceEntry[] = [
    {
      key: 'e1',
      id: 'e1',
      source: 'record',
      petId: 'p1',
      petName: 'Luna',
      title: 'Vacuna Séxtuple',
      typeLabel: 'Vacuna',
      recordCategory: 'vacuna',
      recordStatus: 'vigente',
      date: '2025-11-24',
      followUp: '2026-11-24', // +3 days, vigente
      clinic: 'Clínica Norte',
      statusLabel: 'Registrada por el tutor',
      hasFile: false,
    },
    {
      key: 'e2',
      id: 'e2',
      source: 'record',
      petId: 'p1',
      petName: 'Luna',
      title: 'Control renal semestral',
      typeLabel: 'Historia clínica',
      recordCategory: 'control',
      recordStatus: 'pendiente',
      date: '2026-12-10', // +19 days, pendiente
      clinic: 'Dr. Ruiz',
      statusLabel: 'Pendiente',
      hasFile: false,
    },
    {
      key: 'e3',
      id: 'e3',
      source: 'document',
      petId: 'p1',
      petName: 'Luna',
      title: 'Antirrábica anual',
      typeLabel: 'Vacuna',
      docType: 'carne_vacunas',
      date: '2026-12-01', // +10 days, sin archivo -> pendiente
      clinic: 'Veterinaria Sur',
      statusLabel: 'Archivo pendiente',
      hasFile: false,
    },
    {
      key: 'e_far',
      id: 'e_far',
      source: 'record',
      petId: 'p1',
      petName: 'Luna',
      title: 'Control lejano',
      typeLabel: 'Consulta',
      recordCategory: 'control',
      recordStatus: 'pendiente',
      date: '2027-01-15', // >30 days -> excluded
      clinic: 'Clínica Norte',
      statusLabel: 'Pendiente',
    },
    {
      key: 'e_past',
      id: 'e_past',
      source: 'record',
      petId: 'p1',
      petName: 'Luna',
      title: 'Control pasado',
      typeLabel: 'Consulta',
      recordCategory: 'control',
      recordStatus: 'pendiente',
      date: '2026-11-10', // <0 days -> excluded
      clinic: 'Clínica Norte',
      statusLabel: 'Pendiente',
    },
  ];

  const appointments: UpcomingSourceAppointment[] = [
    {
      id: 'a1',
      petId: 'p1',
      petName: 'Luna',
      clinicName: 'Clínica Bosque Verde',
      reason: 'Control post-operatorio',
      requestedDate: '2026-11-22', // +1 day, confirmada (not pending)
      requestedTime: '10:00',
      status: 'confirmada',
    },
    {
      id: 'a2',
      petId: 'p1',
      petName: 'Luna',
      clinicName: 'Clínica Bosque Verde',
      reason: 'Vacunación tos de las perreras',
      requestedDate: '2026-12-15', // +24 days, solicitada -> pending
      requestedTime: '15:30',
      status: 'solicitada',
    },
  ];

  const result = buildUpcomingHealthItems({
    entries,
    appointments,
    activePetId: 'p1',
    todayUtcMs: TODAY_MS,
  });

  assert.equal(result.length, 5);
  // First 3 must all be pending, ordered by soonest date (+10, +19, +24)
  assert.equal(result[0].isPending, true);
  assert.equal(result[0].dueDate, '2026-12-01');
  assert.equal(result[1].isPending, true);
  assert.equal(result[1].dueDate, '2026-12-10');
  assert.equal(result[2].isPending, true);
  assert.equal(result[2].dueDate, '2026-12-15');
  // Next 2 are non-pending, ordered by soonest date (+1, +3)
  assert.equal(result[3].isPending, false);
  assert.equal(result[3].dueDate, '2026-11-22');
  assert.equal(result[4].isPending, false);
  assert.equal(result[4].dueDate, '2026-11-24');
});
