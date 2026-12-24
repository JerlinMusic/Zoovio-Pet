import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClinicAnalytics,
  buildClinicAnalyticsCsv,
  buildPetDigitalTwin,
  buildPredictiveAlerts,
  buildSmartScheduleAnalysis,
  estimateAppointmentDuration,
} from './zoovioIntelligence';
import type { Appointment, MedicationPlan, OwnerPetEntry } from '../types/zoovioPet';

const makeEntry = (
  id: string,
  petId: string,
  entryType: OwnerPetEntry['entryType'],
  entryDate: string,
  payload: unknown
): OwnerPetEntry => ({
  id,
  ownerId: 'owner-1',
  petId,
  entryType,
  entryDate,
  title: id,
  payloadJson: JSON.stringify(payload),
  sourceOrigin: 'aporte_propietario',
  createdAtIso: '2026-12-01T00:00:00.000Z',
  updatedAtIso: '2026-12-01T00:00:00.000Z',
  createdAt: null as never,
  updatedAt: null as never,
});

const makeAppt = (overrides: Partial<Appointment>): Appointment => ({
  id: overrides.id || 'appt-1',
  ownerId: 'owner-1',
  ownerName: 'Ana',
  petId: overrides.petId || 'pet-1',
  petName: overrides.petName || 'Luna',
  petSpecies: 'perro',
  clinicId: 'clinic-1',
  clinicName: 'Clínica Demo',
  clinicOwnerId: 'vet-1',
  packetId: '',
  reason: overrides.reason || 'Consulta general',
  requestedDate: overrides.requestedDate || '2026-12-22',
  requestedTime: overrides.requestedTime || '09:00',
  status: overrides.status || 'confirmada',
  clinicNotes: overrides.clinicNotes || '',
  ownerNotes: '',
  createdAt: null as never,
  updatedAt: null as never,
});

test('buildPetDigitalTwin computes life stage, weight trend, timeline, and non-diagnostic scenarios', () => {
  const entries: OwnerPetEntry[] = [
    makeEntry('w1', 'pet-1', 'owner_weight', '2026-10-01', { weightKg: 10, context: 'basc_casa', notes: '' }),
    makeEntry('w2', 'pet-1', 'owner_weight', '2026-12-01', { weightKg: 11, context: 'basc_casa', notes: '' }),
    makeEntry('wl1', 'pet-1', 'wellness_log', '2026-12-10', {
      mood: 'activo',
      appetite: 'normal',
      stoolQuality: 'normal',
      activityMinutes: 45,
      sleepHours: 12,
      symptoms: ['sin_sintomas'],
      observation: '',
    }),
  ];

  const twin = buildPetDigitalTwin({
    petId: 'pet-1',
    petName: 'Luna',
    species: 'Perro',
    birthDate: '2018-01-01',
    breed: 'Golden Retriever',
    sex: 'Hembra',
    size: 'Grande',
    neutered: true,
    microchip: '982000123456789',
    clinicalWeightKg: 10.5,
    clinicalWeightPoints: [
      { date: '2026-09-15', weightKg: 9.8, clinic: 'Clínica Norte' },
      { date: '2026-11-15', weightKg: 10.5, clinic: 'Clínica Norte' },
    ],
    latestHomeWeightKg: 11,
    completenessPercent: 85,
    allergies: ['Pollo'],
    chronicConditions: ['Sensibilidad digestiva'],
    permanentMedications: ['Probiótico'],
    historyEvents: [
      { id: 'rec-1', date: '2026-11-15', title: 'Control anual', category: 'consulta', clinic: 'Clínica Norte', verified: true },
    ],
    ownerEntries: entries,
    activeMedPlans: [],
    horizonDays: 180,
    todayIso: '2026-12-22',
  });

  assert.equal(twin.lifeStage, 'Senior');
  assert.equal(twin.weightDeltaPercent, 10);
  assert.equal(twin.weightDeltaKg, 1);
  assert.equal(twin.traits.length, 5);
  assert.equal(twin.antecedents.allergiesLabel, 'Pollo');
  assert.deepEqual(twin.antecedents.chronicConditions, ['Sensibilidad digestiva']);
  assert.deepEqual(twin.antecedents.permanentMedications, ['Probiótico']);
  assert.equal(twin.fidelityFactors.length, 6);
  assert.equal(twin.nextMissingHint, null);
  assert.ok(twin.evolutionItems.length >= 4);
  assert.equal(twin.scenarios.length, 3);
  assert.equal(twin.scenarios[0].horizonDays, 180);
  assert.ok(twin.scenarios[0].checklist.length > 0);
  assert.ok(twin.disclaimer.includes('No es una simulación médica'));
  assert.ok(twin.fullTimeline.length >= 4);
});

test('buildPredictiveAlerts generates reason and confidence for overdue vaccines, weight shifts, and symptom patterns', () => {
  const med: MedicationPlan = {
    id: 'med-1',
    ownerId: 'owner-1',
    petId: 'pet-1',
    petName: 'Luna',
    medicationName: 'Meloxicam',
    dosage: '1 tab',
    timesPerDay: 1,
    dailyTimes: ['08:00'],
    startDate: '2026-12-01',
    durationDays: 30,
    instructions: 'Con alimento',
    prescribedBy: 'Dr. Demo',
    status: 'activo',
    createdAt: null as never,
    updatedAt: null as never,
  };
  const entries: OwnerPetEntry[] = [
    makeEntry('wl1', 'pet-1', 'wellness_log', '2026-12-01', {
      mood: 'decaido',
      appetite: 'disminuido',
      stoolQuality: 'blanda',
      activityMinutes: 10,
      sleepHours: 15,
      symptoms: ['energia_baja'],
      observation: '',
    }),
    makeEntry('wl2', 'pet-1', 'wellness_log', '2026-12-02', {
      mood: 'decaido',
      appetite: 'nulo',
      stoolQuality: 'diarrea',
      activityMinutes: 5,
      sleepHours: 16,
      symptoms: ['vomito'],
      observation: '',
    }),
  ];

  const alerts = buildPredictiveAlerts({
    petId: 'pet-1',
    petName: 'Luna',
    clinicalWeightKg: 10,
    latestHomeWeightKg: 11.4,
    ownerEntries: entries,
    activeMedPlans: [med],
    sanitarySummary: {
      overdueVaccineCount: 1,
      upcomingVaccineAlertsCount: 0,
      verifiedVaccinesCount: 2,
    } as never,
    clinicalFollowUps: [],
    todayIso: '2026-12-22',
  });

  assert.ok(alerts.length >= 4);
  for (const alert of alerts) {
    assert.ok(alert.reason.length > 10);
    assert.ok(alert.confidenceScore >= 50 && alert.confidenceScore <= 100);
    assert.ok(['alta', 'media', 'baja'].includes(alert.confidence));
  }
});

test('buildClinicAnalytics aggregates patients, specialties, cancellations, and potential no-shows', () => {
  const report = buildClinicAnalytics({
    todayIso: '2026-12-22',
    appointments: [
      makeAppt({ id: 'a1', petId: 'p1', reason: 'Vacunación anual', status: 'completada', requestedDate: '2026-12-10' }),
      makeAppt({ id: 'a2', petId: 'p1', reason: 'Control posoperatorio', status: 'confirmada', requestedDate: '2026-12-22' }),
      makeAppt({ id: 'a3', petId: 'p2', reason: 'Cirugía de esterilización', status: 'confirmada', requestedDate: '2026-12-15' }),
      makeAppt({ id: 'a4', petId: 'p3', reason: 'Odontología', status: 'cancelada', requestedDate: '2026-12-18' }),
    ],
  });

  assert.equal(report.patientsServed, 3);
  assert.equal(report.returningPatientsCount, 1);
  assert.equal(report.completedCount, 1);
  assert.equal(report.completedRate, 25);
  assert.equal(report.cancelledCount, 1);
  assert.equal(report.noShowCount, 1);
  assert.equal(report.followUpRate, 33);
  assert.equal(report.weekdayLoad.length, 7);
  assert.equal(
    report.weekdayLoad.reduce((sum, row) => sum + row.count, 0),
    4
  );
  const vaxRow = report.consultationsBySpecialty.find((row) => row.specialty === 'Vacunación');
  assert.ok(vaxRow);
  assert.equal(vaxRow.sharePct, 25);
  assert.equal(vaxRow.completionPct, 100);

  const recentOnly = buildClinicAnalytics({
    todayIso: '2026-12-22',
    rangeDays: 30,
    appointments: [
      makeAppt({ id: 'old1', petId: 'p9', requestedDate: '2026-09-01', status: 'completada' }),
      makeAppt({ id: 'new1', petId: 'p1', requestedDate: '2026-12-10', status: 'completada', clinicNotes: 'Control OK' }),
    ],
  });
  assert.equal(recentOnly.totalAppointments, 1);
  assert.equal(recentOnly.documentedClosureRate, 100);

  const csv = buildClinicAnalyticsCsv(recentOnly, '30 días');
  assert.ok(csv.startsWith('\uFEFF'));
  assert.match(csv, /rango_analizado,30 días/);
  assert.equal(/Luna|Ana/.test(csv), false);
});

test('buildSmartScheduleAnalysis estimates duration, detects no-shows, and recommends conflict-free slots', () => {
  assert.equal(estimateAppointmentDuration('Cirugía programada'), 90);
  assert.equal(estimateAppointmentDuration('TeleVet seguimiento'), 20);

  const analysis = buildSmartScheduleAnalysis({
    todayIso: '2026-12-22',
    targetDate: '2026-12-22',
    specialty: 'Control posoperatorio',
    patientNeed: 'posoperatorio',
    appointments: [
      makeAppt({ id: 'b1', requestedDate: '2026-12-22', requestedTime: '09:00', status: 'confirmada' }),
      makeAppt({ id: 'ns1', petId: 'pet-repeat', requestedDate: '2026-12-19', requestedTime: '10:00', status: 'confirmada' }),
      makeAppt({ id: 'ns2', petId: 'pet-repeat', requestedDate: '2026-12-14', requestedTime: '11:00', status: 'solicitada' }),
    ],
  });

  assert.equal(analysis.estimatedDurationMinutes, 25);
  assert.equal(analysis.noShowCandidates.length, 2);
  assert.equal(analysis.noShowCandidates[0].repeatNoShowCount, 2);
  assert.equal(analysis.nextRecommendedDate, '2026-12-23');
  assert.ok(analysis.freeMinutes >= 0);
  assert.ok(analysis.freeSlots.length > 0);
  assert.ok(!analysis.freeSlots.some((slot) => slot.time === '09:00'));

  const afternoonCustom = buildSmartScheduleAnalysis({
    todayIso: '2026-12-22',
    targetDate: '2026-12-22',
    customDurationMinutes: 60,
    preferredWindow: 'tarde',
    appointments: [],
  });
  assert.equal(afternoonCustom.estimatedDurationMinutes, 60);
  assert.ok(afternoonCustom.freeSlots.length > 0);
  assert.ok(afternoonCustom.freeSlots.every((slot) => slot.time >= '14:00'));
});
