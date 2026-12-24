import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildClinicalDocumentationDraft,
  buildEcosystemPillars,
} from './ecosystemPillars.ts';

test('buildEcosystemPillars computes real metrics across memory, prevention, and collaboration', () => {
  const pillars = buildEcosystemPillars({
    petId: 'pet_1',
    petName: 'Luna',
    todayIso: '2026-12-24',
    sanitarySummary: {
      petId: 'pet_1',
      petName: 'Luna',
      species: 'Perro',
      breed: 'Mestiza',
      sex: 'Hembra',
      birthDate: '2022-05-01',
      latestWeightKg: 10,
      weightDeltaKg: 0.4,
      microchip: '982000123456',
      passportCode: 'ZV-123',
      zoovioId: 'ZV-PET-001',
      allergiesStatus: 'confirmada',
      allergiesHeadline: 'Pollo',
      activeConditionsCount: 1,
      activeTreatmentsCount: 1,
      vaccinesCount: 3,
      verifiedVaccinesCount: 2,
      lastConsultationDate: '2026-11-10',
      lastConsultationTitle: 'Control anual',
      pendingExamOrControlCount: 1,
      upcomingVaccineAlertsCount: 1,
      overdueVaccineCount: 1,
      authorizedClinicsCount: 2,
      lastUpdatedIso: '2026-12-01T00:00:00.000Z',
    },
    historyEvents: [
      { date: '2026-11-10', clinic: 'Clínica Norte', verified: true },
      { date: '2026-10-02', clinic: 'Clínica Sur', verified: true },
      { date: '2026-12-01', clinic: 'Aporte propietario', verified: false },
    ],
    clinicalWeightKg: 10,
    latestHomeWeightKg: 11.2,
  });

  assert.equal(pillars.length, 3);
  const [memoria, preventiva, colaborativa] = pillars;
  assert.equal(memoria.id, 'memoria');
  assert.equal(memoria.state, 'al_dia');
  assert.equal(memoria.metrics[0].value, '3');
  assert.equal(memoria.metrics[1].value, '2');
  assert.equal(memoria.metrics[2].value, '3');
  assert.equal(memoria.metrics[3].value, '2');

  assert.equal(preventiva.id, 'preventiva');
  assert.equal(preventiva.state, 'atencion');
  assert.match(preventiva.stateLabel, /1 seguimiento/);

  assert.equal(colaborativa.id, 'colaborativa');
  assert.equal(colaborativa.state, 'atencion');
  assert.match(colaborativa.summary, /12%/);
});

test('buildEcosystemPillars handles empty patient profile safely', () => {
  const pillars = buildEcosystemPillars({
    petId: 'pet_empty',
    petName: 'Milo',
    todayIso: '2026-12-24',
  });
  assert.equal(pillars[0].state, 'pendiente');
  assert.equal(pillars[1].state, 'pendiente');
  assert.equal(pillars[2].state, 'pendiente');
});

test('buildClinicalDocumentationDraft builds structured SOAP grounded in authorized antecedents without fabricating diagnoses', () => {
  const draft = buildClinicalDocumentationDraft({
    petName: 'Luna',
    species: 'Perro',
    breed: 'Beagle',
    weightKg: 12.4,
    allergies: ['Penicilina'],
    chiefComplaint: 'Prurito auricular',
    focus: 'seguimiento',
    lastConsultation: { title: 'Otitis externa', date: '2026-12-10' },
    activeMedications: ['Limpiador ótico'],
    openLabsCount: 1,
  });

  assert.equal(draft.focus, 'seguimiento');
  assert.ok(draft.antecedentsConsulted.some((line) => line.includes('Penicilina')));
  assert.ok(draft.antecedentsConsulted.some((line) => line.includes('Otitis externa')));
  assert.match(draft.subjective, /Prurito auricular/);
  assert.match(draft.objective, /12\.4 kg/);
  assert.match(draft.assessment, /No se infiere diagnóstico automático/);
  assert.match(draft.plan, /Limpiador ótico/);
  assert.match(draft.plan, /1 orden\(es\) de laboratorio/);
  assert.match(draft.ownerSummary, /Penicilina/);
  assert.match(draft.validationNotice, /validación expresa del médico veterinario/i);
});
