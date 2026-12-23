import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMedicationDoseKey,
  evaluateDueMedicationDoses,
  formatDoseCountdownEs,
  getNextScheduledMedicationDose,
} from './medicationReminders';
import type { MedicationDoseLog, MedicationPlan } from '../types/zoovioPet';

function localMs(year: number, month1: number, day: number, hh: number, mm: number): number {
  return new Date(year, month1 - 1, day, hh, mm, 0, 0).getTime();
}

const ACTIVE_PLAN: MedicationPlan = {
  id: 'plan_1',
  ownerId: 'owner_1',
  petId: 'pet_luna',
  petName: 'Luna',
  medicationName: 'Oclacitinib 5.4 mg',
  dosage: '1 tableta',
  timesPerDay: 2,
  dailyTimes: ['08:00', '20:00'],
  startDate: '2026-11-20',
  durationDays: 7,
  instructions: 'Administrar con alimento',
  prescribedBy: 'Dra. Camila Restrepo',
  status: 'activo',
};

test('evaluateDueMedicationDoses detects dose due right on schedule and suppresses taken doses', () => {
  const nowExact = localMs(2026, 11, 23, 8, 2);
  const due = evaluateDueMedicationDoses({
    plans: [ACTIVE_PLAN],
    doseLogs: [],
    nowMs: nowExact,
    leadMinutes: 0,
  });

  assert.equal(due.length, 1);
  assert.equal(due[0].scheduledTime, '08:00');
  assert.equal(due[0].urgency, 'ahora');

  const takenLog: MedicationDoseLog = {
    id: 'dose_1',
    planId: 'plan_1',
    ownerId: 'owner_1',
    petId: 'pet_luna',
    doseDate: '2026-11-23',
    slotIndex: 0,
    scheduledTime: '08:00',
    taken: true,
    administeredAtIso: '2026-11-23T08:03:00',
    notes: '',
  };

  const afterTaken = evaluateDueMedicationDoses({
    plans: [ACTIVE_PLAN],
    doseLogs: [takenLog],
    nowMs: nowExact,
    leadMinutes: 0,
  });
  assert.equal(afterTaken.length, 0);
});

test('evaluateDueMedicationDoses triggers early according to leadMinutes and respects snooze', () => {
  const now10MinBefore = localMs(2026, 11, 23, 19, 50);

  const withoutLead = evaluateDueMedicationDoses({
    plans: [ACTIVE_PLAN],
    doseLogs: [],
    nowMs: now10MinBefore,
    leadMinutes: 0,
  });
  assert.equal(withoutLead.length, 0);

  const withLead15 = evaluateDueMedicationDoses({
    plans: [ACTIVE_PLAN],
    doseLogs: [],
    nowMs: now10MinBefore,
    leadMinutes: 15,
  });
  assert.equal(withLead15.length, 1);
  assert.equal(withLead15[0].urgency, 'proxima');
  assert.equal(withLead15[0].scheduledTime, '20:00');

  const doseKey = buildMedicationDoseKey('plan_1', '2026-11-23', 1);
  const snoozed = evaluateDueMedicationDoses({
    plans: [ACTIVE_PLAN],
    doseLogs: [],
    nowMs: now10MinBefore,
    leadMinutes: 15,
    snoozes: {
      [doseKey]: now10MinBefore + 15 * 60_000,
    },
  });
  assert.equal(snoozed.length, 0);
});

test('evaluateDueMedicationDoses skips paused or completed plans and marks overdue doses cleanly', () => {
  const nowOverdue = localMs(2026, 11, 23, 8, 30);
  const pausedPlan: MedicationPlan = { ...ACTIVE_PLAN, id: 'plan_paused', status: 'pausado' };

  const due = evaluateDueMedicationDoses({
    plans: [ACTIVE_PLAN, pausedPlan],
    doseLogs: [],
    nowMs: nowOverdue,
    leadMinutes: 0,
  });

  assert.equal(due.length, 1);
  assert.equal(due[0].planId, 'plan_1');
  assert.equal(due[0].urgency, 'vencida');
  assert.equal(due[0].minutesDelta, 30);
});

test('getNextScheduledMedicationDose finds the next untaken slot and formats countdown', () => {
  const nowAfternoon = localMs(2026, 11, 23, 15, 30);
  const next = getNextScheduledMedicationDose({
    plans: [ACTIVE_PLAN],
    doseLogs: [],
    nowMs: nowAfternoon,
  });

  assert.ok(next);
  assert.equal(next.scheduledTime, '20:00');
  assert.equal(next.isToday, true);
  assert.equal(next.minutesUntil, 270);
  assert.equal(formatDoseCountdownEs(next.minutesUntil), 'en 4 h 30 min');
});
