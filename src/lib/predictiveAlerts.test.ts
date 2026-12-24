import assert from 'node:assert/strict';
import test from 'node:test';
import { Timestamp } from 'firebase/firestore';
import { generatePredictiveAlerts } from './predictiveAlerts.ts';
import type { TimelineEvent } from './timeline.ts';
import type { MedicationPlan } from '../types/zoovioPet.ts';

function makeEvent(partial: Partial<TimelineEvent> & Pick<TimelineEvent, 'id' | 'date' | 'category' | 'title'>): TimelineEvent {
  return {
    sourceType: 'record',
    sourceId: partial.id,
    year: partial.date.slice(0, 4),
    yearMonth: partial.date.slice(0, 7),
    categoryLabel: partial.category,
    description: '',
    clinicName: 'Clínica Zoovio',
    professionalName: 'Dra. Gómez',
    relatedDocuments: [],
    verificationStatus: 'registro_clinico_verificado',
    verificationLabel: 'Verificado',
    ...partial,
  };
}

test('generatePredictiveAlerts detects overdue vaccines, missed controls, stale treatments, and significant weight changes with confidence', () => {
  const medPlans: MedicationPlan[] = [
    {
      id: 'med_1',
      ownerId: 'u1',
      petId: 'pet_1',
      petName: 'Milo',
      medicationName: 'Prednisolona',
      dosage: '5 mg',
      timesPerDay: 1,
      dailyTimes: ['08:00'],
      startDate: '2026-11-01',
      durationDays: 10,
      instructions: 'Con alimento',
      prescribedBy: 'Dra. Gómez',
      status: 'activo',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    },
  ];

  const report = generatePredictiveAlerts({
    petId: 'pet_1',
    petName: 'Milo',
    species: 'Perro',
    chronicConditions: ['Dermatitis alérgica'],
    todayIso: '2026-12-23',
    medicationPlans: medPlans,
    timelineEvents: [
      makeEvent({
        id: 'ev_vax',
        date: '2025-11-10',
        category: 'vacuna',
        title: 'Rabia',
        followUpDate: '2026-11-10',
      }),
      makeEvent({
        id: 'ev_ctrl',
        date: '2026-06-01',
        category: 'consulta',
        title: 'Consulta dermatológica',
        followUpDate: '2026-09-01',
      }),
      makeEvent({
        id: 'ev_w1',
        date: '2026-10-01',
        category: 'peso',
        title: 'Control de peso',
        weightKg: 20,
      }),
      makeEvent({
        id: 'ev_w2',
        date: '2026-12-10',
        category: 'peso',
        title: 'Control de peso',
        weightKg: 17.4,
      }),
    ],
  });

  assert.ok(report.alerts.some((a) => a.category === 'vacuna_pendiente'));
  assert.ok(report.alerts.some((a) => a.category === 'control_omitido'));
  assert.ok(report.alerts.some((a) => a.category === 'tratamiento_sin_seguimiento'));
  assert.ok(report.alerts.some((a) => a.category === 'parametro_clinico'));

  for (const alert of report.alerts) {
    assert.ok(alert.whyGenerated.length > 10);
    assert.ok(alert.confidenceBasis.length > 10);
    assert.ok(alert.confidenceScore >= 25 && alert.confidenceScore <= 98);
  }
  assert.ok(report.counts.highPriority >= 2);
});
