import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPatientExamIntelligence,
  evaluateAnalyteAgainstReference,
  parseCustomReferenceRange,
  parseNumericAnalyteValue,
} from './examIntelligence.ts';
import type { VeterinaryImagingStudy, VeterinaryLabOrder } from '../types/zoovioPet.ts';

test('parseNumericAnalyteValue and parseCustomReferenceRange handle decimals and Spanish notation', () => {
  assert.equal(parseNumericAnalyteValue('42,5 %'), 42.5);
  assert.equal(parseNumericAnalyteValue('n/a'), null);
  assert.deepEqual(parseCustomReferenceRange('0.5 - 1.8 mg/dL'), { min: 0.5, max: 1.8 });
  assert.deepEqual(parseCustomReferenceRange('< 125 U/L'), { max: 125 });
});

test('evaluateAnalyteAgainstReference detects species-specific abnormal and critical flags', () => {
  const highCreaCat = evaluateAnalyteAgainstReference({
    analyte: { analyte: 'Creatinina', value: '3.2', unit: 'mg/dL', referenceRange: '', flag: 'normal' },
    species: 'Gato',
  });
  assert.equal(highCreaCat.status, 'alto');
  assert.equal(highCreaCat.source, 'referencia_especie');

  const critKDog = evaluateAnalyteAgainstReference({
    analyte: { analyte: 'Potasio', value: '7.1', unit: 'mmol/L', referenceRange: '', flag: 'normal' },
    species: 'Perro',
  });
  assert.equal(critKDog.status, 'critico');

  const normalHctDog = evaluateAnalyteAgainstReference({
    analyte: { analyte: 'Hematocrito', value: '45', unit: '%', referenceRange: '37 - 55', flag: 'normal' },
    species: 'Perro',
  });
  assert.equal(normalHctDog.status, 'normal');
});

test('buildPatientExamIntelligence tracks evolution across dates and flags imaging highlights', () => {
  const labs: VeterinaryLabOrder[] = [
    {
      id: 'lab_1',
      clinicId: 'c1',
      clinicOwnerId: 'v1',
      branchId: 'main',
      petId: 'pet_1',
      petName: 'Luna',
      species: 'Perro',
      panel: 'bioquimica',
      orderTitle: 'Perfil renal inicial',
      requestedDate: '2026-09-01',
      specimenCollectedAtIso: '2026-09-01T10:00:00.000Z',
      status: 'completado',
      requestedByName: 'Dra. Gómez',
      results: [{ analyte: 'Creatinina', value: '1.4', unit: 'mg/dL', referenceRange: '0.5 - 1.8', flag: 'normal' }],
      clinicalInterpretation: 'Estable',
    },
    {
      id: 'lab_2',
      clinicId: 'c1',
      clinicOwnerId: 'v1',
      branchId: 'main',
      petId: 'pet_1',
      petName: 'Luna',
      species: 'Perro',
      panel: 'bioquimica',
      orderTitle: 'Control renal',
      requestedDate: '2026-12-01',
      specimenCollectedAtIso: '2026-12-01T10:00:00.000Z',
      status: 'completado',
      requestedByName: 'Dra. Gómez',
      results: [{ analyte: 'Creatinina', value: '2.1', unit: 'mg/dL', referenceRange: '0.5 - 1.8', flag: 'alto' }],
      clinicalInterpretation: '',
    },
  ];

  const imaging: VeterinaryImagingStudy[] = [
    {
      id: 'img_1',
      clinicId: 'c1',
      clinicOwnerId: 'v1',
      branchId: 'main',
      petId: 'pet_1',
      petName: 'Luna',
      modality: 'radiografia',
      anatomicalRegion: 'Tórax',
      studyDate: '2026-12-02',
      findingsReport: 'Ligera opacidad intersticial difusa.',
      impression: 'Hallazgo anormal leve; correlacionar con clínica.',
      radiologistName: 'Dr. Ruiz',
    },
  ];

  const summary = buildPatientExamIntelligence({
    petId: 'pet_1',
    petName: 'Luna',
    species: 'Perro',
    labOrders: labs,
    imagingStudies: imaging,
  });

  assert.equal(summary.totalLabOrders, 2);
  assert.equal(summary.flaggedForReview.length, 1);
  assert.equal(summary.uninterpretedLabOrders.length, 1);
  assert.equal(summary.imagingHighlights[0].needsReview, true);
  assert.equal(summary.evolutionSeries[0].trend, 'ascendente');
  assert.equal(summary.evolutionSeries[0].deltaPercent, 50);
  assert.match(summary.ownerSummary, /Luna/);
});
