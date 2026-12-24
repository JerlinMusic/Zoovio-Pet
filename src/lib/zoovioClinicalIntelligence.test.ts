import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzePatientClinicalIntelligence } from './zoovioClinicalIntelligence.ts';
import type { MedicationPlan, VeterinaryLabOrder } from '../types/zoovioPet.ts';
import { Timestamp } from 'firebase/firestore';

test('analyzePatientClinicalIntelligence identifies allergy conflicts, renal-med patterns, and overdue vaccines without autonomous diagnosis', () => {
  const medPlans: MedicationPlan[] = [
    {
      id: 'med_1',
      petId: 'pet_1',
      ownerId: 'u1',
      petName: 'Max',
      medicationName: 'Amoxicilina con ácido clavulánico',
      dosage: '250 mg',
      instructions: 'Con alimento',
      startDate: '2026-12-01',
      durationDays: 10,
      timesPerDay: 2,
      dailyTimes: ['08:00', '20:00'],
      prescribedBy: 'Dra. Gómez',
      status: 'activo',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    },
  ];

  const labs: VeterinaryLabOrder[] = [
    {
      id: 'lab_1',
      clinicId: 'c1',
      clinicOwnerId: 'v1',
      branchId: 'main',
      petId: 'pet_1',
      petName: 'Max',
      species: 'Perro',
      panel: 'bioquimica',
      orderTitle: 'Perfil bioquímico',
      requestedDate: '2026-12-15',
      specimenCollectedAtIso: '2026-12-15T10:00:00.000Z',
      status: 'completado',
      requestedByName: 'Dra. Gómez',
      results: [{ analyte: 'Creatinina', value: '2.5', unit: 'mg/dL', referenceRange: '0.5 - 1.8', flag: 'alto' }],
      clinicalInterpretation: '',
    },
  ];

  const report = analyzePatientClinicalIntelligence({
    petId: 'pet_1',
    petName: 'Max',
    species: 'Perro',
    allergies: ['Penicilina'],
    chronicConditions: ['Enfermedad renal crónica'],
    timelineEvents: [
      {
        id: 'ev_1',
        sourceType: 'record',
        sourceId: 'rec_1',
        year: '2025',
        yearMonth: '2025-11',
        category: 'vacuna',
        categoryLabel: 'Vacuna',
        title: 'Rabia',
        date: '2025-11-01',
        followUpDate: '2026-11-01',
        clinicName: 'Clínica Norte',
        professionalName: 'Dra. Gómez',
        description: '',
        relatedDocuments: [],
        verificationStatus: 'registro_clinico_verificado',
        verificationLabel: 'Verificado',
      },
    ],
    medicationPlans: medPlans,
    labOrders: labs,
    imagingStudies: [],
    todayIso: '2026-12-23',
  });

  assert.equal(report.overallLevel, 'critico');
  assert.ok(report.signals.some((s) => s.id === 'sig_pharma_allergy'));
  assert.ok(report.signals.some((s) => s.id === 'sig_pattern_renal_meds'));
  assert.ok(report.signals.some((s) => s.id === 'sig_vax_overdue'));
  assert.match(report.disclaimer, /no emite diagnósticos autónomos/i);
});
