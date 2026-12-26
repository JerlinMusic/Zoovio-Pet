import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPendingTasks } from './pendingTasks.ts';

test('buildPendingTasks prioritizes medications, appointments, upcoming vaccines, and unread alerts', () => {
  const tasks = buildPendingTasks({
    profile: 'owner',
    receipts: {},
    dueMedicationAlerts: [
      {
        alertKey: 'med-key-1',
        doseKey: 'pl1_2026-12-26_0',
        planId: 'pl1',
        petId: 'p1',
        petName: 'Luna',
        medicationName: 'Amoxicilina',
        dosage: '5 ml',
        doseDate: '2026-12-26',
        slotIndex: 0,
        scheduledTime: '10:00',
        scheduledMs: 1798279200000,
        triggerMs: 1798279200000,
        instructions: 'Con alimento',
        urgency: 'vencida',
        minutesDelta: 15,
      },
    ],
    tomorrowAppointmentAlerts: [
      {
        appointmentId: 'a1',
        petId: 'p1',
        petName: 'Luna',
        clinicName: 'Clínica Norte',
        reason: 'Control anual',
        requestedDate: '2026-12-27',
        requestedTime: '09:00',
        status: 'confirmada',
        alertKey: 'appt-key-1',
      },
    ],
    upcomingVaccineAlerts: [
      {
        recordId: 'r1',
        sourceType: 'record',
        petId: 'p1',
        petName: 'Luna',
        vaccineTitle: 'Rabia',
        nextDueDate: '2026-12-30',
        clinicOrVet: 'Clínica Norte',
        daysRemaining: 4,
        status: 'pendiente',
        alertKey: 'vac-key-1',
      },
    ],
    contextAlerts: [
      {
        id: 'c1',
        category: 'mensaje',
        priority: 'baja',
        title: 'Nuevo mensaje',
        body: 'Tienes una respuesta.',
        target: 'mensajes',
        count: 1,
        petId: 'p1',
      },
    ],
  });

  assert.equal(tasks.length, 4);
  assert.equal(tasks[0].priority, 'alta');
  assert.equal(tasks[0].kind, 'medicamento');
  assert.equal(tasks[1].kind, 'cita');
  assert.equal(tasks[2].priority, 'media');
  assert.equal(tasks[2].kind, 'vacuna');
  assert.equal(tasks[3].priority, 'normal');
  assert.equal(tasks[3].kind, 'mensaje');
});
