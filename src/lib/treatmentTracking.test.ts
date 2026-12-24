import assert from 'node:assert/strict';
import test from 'node:test';
import { Timestamp } from 'firebase/firestore';
import {
  buildHomeAdherenceSummary,
  buildReminderOverviewCounts,
  isConcerningDoseObservation,
} from './treatmentTracking.ts';
import type { MedicationPlan, OwnerMedicationAdherenceLog } from '../types/zoovioPet.ts';
import type { UnifiedTreatmentEvent } from './careHub.ts';

test('isConcerningDoseObservation flags warning symptoms and ignores routine positive updates', () => {
  assert.equal(isConcerningDoseObservation('Vómito 1 hora después de la dosis'), true);
  assert.equal(isConcerningDoseObservation('Presenta reacción en piel'), true);
  assert.equal(isConcerningDoseObservation('Mejoría observada y buen apetito'), false);
});

test('buildHomeAdherenceSummary calculates home compliance and surfaces clinic-visible observations', () => {
  const plans: MedicationPlan[] = [
    {
      id: 'p1',
      ownerId: 'u1',
      petId: 'pet1',
      petName: 'Milo',
      medicationName: 'Amoxicilina',
      dosage: '250 mg',
      timesPerDay: 2,
      dailyTimes: ['08:00', '20:00'],
      startDate: '2026-12-20',
      durationDays: 7,
      instructions: '',
      prescribedBy: 'Dra. Gómez',
      status: 'activo',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    },
  ];
  const logs: OwnerMedicationAdherenceLog[] = [
    {
      id: 'ownerDose_2026-12-22_0',
      planId: 'p1',
      ownerId: 'u1',
      petId: 'pet1',
      doseDate: '2026-12-22',
      slotIndex: 0,
      scheduledTime: '08:00',
      takenByOwnerReport: true,
      adherenceStatus: 'tomada',
      administeredAtIso: '2026-12-22T08:05:00',
      notes: 'Mejoría observada',
      recordedByRole: 'owner',
    },
    {
      id: 'ownerDose_2026-12-22_1',
      planId: 'p1',
      ownerId: 'u1',
      petId: 'pet1',
      doseDate: '2026-12-22',
      slotIndex: 1,
      scheduledTime: '20:00',
      takenByOwnerReport: true,
      adherenceStatus: 'tomada',
      administeredAtIso: '2026-12-22T20:10:00',
      notes: 'Vómito leve después de la cena',
      recordedByRole: 'owner',
    },
    {
      id: 'ownerDose_2026-12-23_0',
      planId: 'p1',
      ownerId: 'u1',
      petId: 'pet1',
      doseDate: '2026-12-23',
      slotIndex: 0,
      scheduledTime: '08:00',
      takenByOwnerReport: false,
      adherenceStatus: 'omitida',
      administeredAtIso: '',
      notes: 'Marcada como omitida por tutor en casa',
      recordedByRole: 'owner',
    },
  ];

  const summary = buildHomeAdherenceSummary(plans, logs);
  assert.equal(summary.reportedTaken, 2);
  assert.equal(summary.reportedOmitted, 1);
  assert.equal(summary.compliancePct, 67);
  assert.equal(summary.notesCount, 2);
  assert.equal(summary.alertNotesCount, 1);
  assert.equal(summary.recentNotes[0].isAlert, true);
});

test('buildReminderOverviewCounts aggregates active medications, vaccines, appointments, and controls', () => {
  const mk = (id: string, category: UnifiedTreatmentEvent['category'], urgency: UnifiedTreatmentEvent['urgency']): UnifiedTreatmentEvent => ({
    id,
    petId: 'pet1',
    petName: 'Milo',
    category,
    title: id,
    date: '2026-12-24',
    time: '09:00',
    subtitle: '',
    statusLabel: urgency,
    urgency,
  });
  const counts = buildReminderOverviewCounts([
    mk('1', 'medicamento', 'hoy'),
    mk('2', 'vacuna', 'vencido'),
    mk('3', 'cita', 'proximo'),
    mk('4', 'control', 'programado'),
    mk('5', 'vacuna', 'completado'),
  ]);
  assert.deepEqual(counts, {
    medicamentos: 1,
    vacunas: 1,
    citas: 1,
    controles: 1,
    vencidos: 1,
  });
});
