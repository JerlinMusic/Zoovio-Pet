import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CANONICAL_VERIFICATION_META,
  DEFAULT_SHARED_CATEGORIES,
  buildLongitudinalHealthProfile,
  buildUniversalIdentity,
  detectDuplicateClinicalImport,
  extractRecordProvenance,
  isClinicVerifiedStatus,
  isHealthGrantActive,
  normalizeVerificationStatus,
} from './zoovioHealth.ts';
import {
  ZOOVIO_HEALTH_SCHEMA_VERSION,
  buildInteroperabilityBundleV1,
  buildScopedHealthCsv,
  buildVeterinaryFhirCompatibleBundle,
  resolveExportCategoriesForScope,
  validateInteroperabilityBundleV1,
} from './interoperability.ts';
import type {
  ClinicalAddendum,
  HealthAccessGrant,
  MedicalRecord,
  MedicationDoseLog,
  MedicationPlan,
  OwnerMedicationAdherenceLog,
  PetDocument,
  PetPassport,
} from '../types/zoovioPet.ts';

const NOW = new Date('2026-11-27T12:00:00.000Z');
const FUTURE_ISO = '2026-12-30T12:00:00.000Z';
const PAST_ISO = '2026-11-01T12:00:00.000Z';

function makeRecord(overrides: Partial<MedicalRecord> = {}): MedicalRecord {
  return {
    id: 'rec_1',
    petId: 'pet_luna',
    ownerId: 'owner_1',
    category: 'consulta',
    title: 'Control general',
    date: '2026-10-15',
    clinicOrVet: 'Clínica Norte · Dra. Sofía Méndez',
    severityOrDose: '',
    nextDueDate: '2027-04-15',
    status: 'completado',
    notes: 'Control clínico sin hallazgos agudos.',
    createdAt: {} as MedicalRecord['createdAt'],
    updatedAt: {} as MedicalRecord['updatedAt'],
    ...overrides,
  };
}

function makeDoc(overrides: Partial<PetDocument> = {}): PetDocument {
  return {
    id: 'doc_1',
    petId: 'pet_luna',
    ownerId: 'owner_1',
    title: 'Carné Rabia 2026',
    docType: 'carne_vacunas',
    availability: 'disponible',
    date: '2026-09-20',
    clinicSource: 'Clínica Norte',
    fileName: 'carne-rabia-luna.pdf',
    mimeType: 'application/pdf',
    fileDataUrl: 'data:application/pdf;base64,JVBERi0xLjQ=',
    notes: 'Próximo refuerzo: 2027-09-20',
    createdAt: {} as PetDocument['createdAt'],
    updatedAt: {} as PetDocument['updatedAt'],
    ...overrides,
  };
}

test('normalizeVerificationStatus maps all 7 canonical states, legacy aliases, and blocks OCR auto-promotion', () => {
  const canonicalStates = [
    'registro_clinico_verificado',
    'aportado_propietario',
    'documento_importado',
    'ocr_pendiente_revision',
    'pendiente_confirmacion',
    'corregido_adenda',
    'ejemplo_prueba',
  ] as const;

  for (const state of canonicalStates) {
    assert.equal(normalizeVerificationStatus({ explicitStatus: state }), state);
    assert.ok(CANONICAL_VERIFICATION_META[state].label.length > 0);
  }

  // Legacy aliases compatibility
  assert.equal(normalizeVerificationStatus({ explicitStatus: 'emitido_profesional' }), 'registro_clinico_verificado');
  assert.equal(normalizeVerificationStatus({ explicitStatus: 'importado_documento' }), 'documento_importado');
  assert.equal(normalizeVerificationStatus({ explicitStatus: 'pendiente_validacion' }), 'pendiente_confirmacion');

  // OCR tag must NEVER auto-promote to clinic-verified even if clinic-like words appear
  const ocrStatus = normalizeVerificationStatus({
    notes: '[Digitalizado con OCR de PetBot · pendiente revisión profesional] emitido por veterinaria',
    statusLabel: 'Emitido por veterinaria',
    fileName: 'scan.png',
  });
  assert.equal(ocrStatus, 'ocr_pendiente_revision');
  assert.equal(isClinicVerifiedStatus(ocrStatus), false);

  // Addenda override promotes to corregido_adenda (verified addendum lineage)
  assert.equal(
    normalizeVerificationStatus({ explicitStatus: 'registro_clinico_verificado', addendaCount: 1 }),
    'corregido_adenda'
  );
  assert.equal(isClinicVerifiedStatus('corregido_adenda'), true);
});

test('allergies distinction: empty allergies with noKnownAllergies=false is ALWAYS desconocida, never sin_alergias_conocidas', () => {
  const unknownProfile = buildLongitudinalHealthProfile({
    pet: { id: 'pet_1', ownerId: 'owner_1', name: 'Milo', species: 'Gato' },
    passport: { petId: 'pet_1', allergies: [], noKnownAllergies: false },
    records: [],
    documents: [],
    medicationPlans: [],
    doseLogs: [],
    now: NOW,
  });

  assert.equal(unknownProfile.allergiesState.status, 'desconocida');
  assert.equal(unknownProfile.allergiesState.isUnknown, true);
  assert.equal(unknownProfile.sanitarySummary.allergiesStatus, 'desconocida');

  const declaredNoneProfile = buildLongitudinalHealthProfile({
    pet: { id: 'pet_1', ownerId: 'owner_1', name: 'Milo', species: 'Gato' },
    passport: { petId: 'pet_1', allergies: [], noKnownAllergies: true },
    records: [],
    documents: [],
    medicationPlans: [],
    doseLogs: [],
    now: NOW,
  });

  assert.equal(declaredNoneProfile.allergiesState.status, 'sin_alergias_conocidas');
  assert.equal(declaredNoneProfile.allergiesState.isUnknown, false);
});

test('buildUniversalIdentity assigns ZV-PET-* and detects microchip / passportCode collisions', () => {
  const { identity, collisions } = buildUniversalIdentity({
    petId: 'luna_1',
    passportCode: 'ZV-LUNA-01',
    microchip: '900118000123456',
    historicalIds: ['HIST-001', 'HIST-001'],
    allPets: [
      { id: 'luna_1', name: 'Luna', microchip: '900118000123456', passportCode: 'ZV-LUNA-01' },
      { id: 'otro_1', name: 'Kira', microchip: '900118000123456', passportCode: 'ZV-KIRA-02' },
      { id: 'otro_2', name: 'Max', microchip: '', passportCode: 'zv-luna-01' },
    ],
  });

  assert.equal(identity.zoovioId, 'ZV-PET-luna_1');
  assert.deepEqual(identity.historicalIds, ['HIST-001']);
  assert.equal(collisions.length, 2);
  assert.equal(collisions[0].field, 'microchip');
  assert.deepEqual(collisions[0].conflictingPetIds, ['otro_1']);
  assert.equal(collisions[1].field, 'passportCode');
  assert.deepEqual(collisions[1].conflictingPetIds, ['otro_2']);
});

test('detectDuplicateClinicalImport flags same file+date and similar title+date while ignoring samples', () => {
  const existing = [
    { id: 'e1', title: 'Hemograma completo', date: '2026-11-10', fileName: 'hemograma.pdf', sample: false },
    { id: 'e2', title: 'Vacuna ejemplo', date: '2026-11-10', fileName: 'ejemplo.pdf', sample: true },
  ];

  const byFile = detectDuplicateClinicalImport(
    { title: 'Examen distinto', date: '2026-11-10', fileName: 'hemograma.pdf' },
    existing
  );
  assert.equal(byFile.length, 1);
  assert.equal(byFile[0].existingId, 'e1');

  const byTitle = detectDuplicateClinicalImport(
    { title: 'hemograma completo control', date: '2026-11-10' },
    existing
  );
  assert.equal(byTitle.length, 1);

  const sampleIgnored = detectDuplicateClinicalImport(
    { title: 'Vacuna ejemplo', date: '2026-11-10', fileName: 'ejemplo.pdf' },
    existing
  );
  assert.equal(sampleIgnored.length, 0);
});

test('buildLongitudinalHealthProfile unifies single-source clinical domains, addenda, weight delta, adherence separation, and grants', () => {
  const recVaccine = makeRecord({
    id: 'rec_vac_1',
    category: 'vacuna',
    title: 'Pentavalente canina',
    date: '2026-11-01',
    nextDueDate: '2026-12-10',
    severityOrDose: 'Lote PV-991',
    verificationStatus: 'registro_clinico_verificado',
    notes: '[Emitido por veterinaria] Dosis refuerzo anual.',
  });
  const recConsult1 = makeRecord({
    id: 'rec_cons_1',
    category: 'consulta',
    title: 'Control inicial',
    date: '2026-08-01',
    severityOrDose: '7.5 kg',
    verificationStatus: 'registro_clinico_verificado',
  });
  const recConsult2 = makeRecord({
    id: 'rec_cons_2',
    category: 'consulta',
    title: 'Control nutricional',
    date: '2026-11-15',
    severityOrDose: '8.2 kg',
    verificationStatus: 'registro_clinico_verificado',
  });
  const recExam = makeRecord({
    id: 'rec_ex_1',
    category: 'examen',
    title: 'Perfil renal',
    date: '2026-11-16',
    status: 'pendiente',
    verificationStatus: 'registro_clinico_verificado',
  });
  const recSurgery = makeRecord({
    id: 'rec_proc_1',
    category: 'cirugia',
    title: 'Profilaxis dental',
    date: '2026-09-05',
    verificationStatus: 'registro_clinico_verificado',
  });
  const recHosp = makeRecord({
    id: 'rec_hosp_1',
    category: 'hospitalizacion',
    title: 'Observación hidratación',
    date: '2026-07-12',
    status: 'completado',
    verificationStatus: 'registro_clinico_verificado',
  });
  const recAllergy = makeRecord({
    id: 'rec_alg_1',
    category: 'alergia',
    title: 'Pollo',
    date: '2026-08-01',
    verificationStatus: 'aportado_propietario',
  });

  const docVaccine = makeDoc({
    id: 'doc_vac_1',
    docType: 'carne_vacunas',
    verificationStatus: 'documento_importado',
  });

  const plan: MedicationPlan = {
    id: 'plan_1',
    ownerId: 'owner_1',
    clinicOwnerId: 'vet_1',
    petId: 'pet_luna',
    petName: 'Luna',
    medicationName: 'Meloxicam 1.5mg/ml',
    dosage: '0.5 ml',
    timesPerDay: 1,
    dailyTimes: ['08:00'],
    startDate: '2026-11-25',
    durationDays: 5,
    instructions: 'Con alimento',
    prescribedBy: 'Dra. Sofía Méndez',
    status: 'activo',
  };

  const vetLogs: MedicationDoseLog[] = [
    {
      id: 'vlog_1',
      planId: 'plan_1',
      ownerId: 'owner_1',
      clinicOwnerId: 'vet_1',
      petId: 'pet_luna',
      doseDate: '2026-11-27',
      slotIndex: 0,
      scheduledTime: '08:00',
      taken: true,
      administeredAtIso: NOW.toISOString(),
      notes: 'Verificado',
    },
  ];

  const ownerAdherenceLogs: OwnerMedicationAdherenceLog[] = [
    {
      id: 'olog_1',
      planId: 'plan_1',
      ownerId: 'owner_1',
      petId: 'pet_luna',
      doseDate: '2026-11-27',
      slotIndex: 0,
      scheduledTime: '08:00',
      takenByOwnerReport: true,
      administeredAtIso: NOW.toISOString(),
      notes: 'Administrada por tutor en casa',
      recordedByRole: 'owner',
    },
  ];

  const addenda: ClinicalAddendum[] = [
    {
      id: 'add_1',
      petId: 'pet_luna',
      recordId: 'rec_cons_2',
      ownerId: 'owner_1',
      clinicId: 'clinic_1',
      clinicOwnerId: 'vet_1',
      clinicName: 'Clínica Norte',
      professionalName: 'Dra. Sofía Méndez',
      authorUid: 'vet_1',
      correctionReason: 'Ajuste de lectura de báscula calibrada',
      previousSnapshot: {
        title: 'Control nutricional',
        date: '2026-11-15',
        category: 'consulta',
        severityOrDose: '8.0 kg',
        nextDueDate: '',
        status: 'completado',
        notes: 'Control clínico',
      },
      newSnapshot: {
        title: 'Control nutricional',
        date: '2026-11-15',
        category: 'consulta',
        severityOrDose: '8.2 kg',
        nextDueDate: '',
        status: 'completado',
        notes: 'Control clínico corregido',
      },
      parentVersionId: 'rec_cons_2',
      createdAtIso: NOW.toISOString(),
    },
  ];

  const activeGrant: HealthAccessGrant = {
    id: 'pet_luna_vet_1',
    petId: 'pet_luna',
    petName: 'Luna',
    ownerId: 'owner_1',
    ownerName: 'Ana',
    granteeClinicId: 'clinic_1',
    granteeClinicName: 'Clínica Norte',
    granteeClinicOwnerUid: 'vet_1',
    scope: 'clinical_write',
    allowedCategories: ['resumen_sanitario', 'vacunas'],
    status: 'active',
    purpose: 'Control preventivo',
    expiresAtIso: FUTURE_ISO,
  };
  const expiredGrant: HealthAccessGrant = {
    ...activeGrant,
    id: 'pet_luna_vet_2',
    granteeClinicOwnerUid: 'vet_2',
    granteeClinicName: 'Clínica Sur',
    expiresAtIso: PAST_ISO,
  };

  const passport: Partial<PetPassport> = {
    petId: 'pet_luna',
    passportCode: 'ZV-LUNA-2026',
    allergies: ['Pollo'], // duplicate with rec_alg_1 -> should deduplicate cleanly
    noKnownAllergies: false,
    chronicConditions: [],
    permanentMedications: [],
    updatedAtIso: NOW.toISOString(),
  };

  const profile = buildLongitudinalHealthProfile({
    pet: {
      id: 'pet_luna',
      ownerId: 'owner_1',
      name: 'Luna',
      species: 'Perro',
      breed: 'Mestizo',
      weightKg: 8.2,
      microchip: '900118000555',
    },
    passport,
    records: [recVaccine, recConsult1, recConsult2, recExam, recSurgery, recHosp, recAllergy],
    documents: [docVaccine],
    medicationPlans: [plan],
    doseLogs: vetLogs,
    ownerAdherenceLogs,
    addenda,
    grants: [activeGrant, expiredGrant],
    now: NOW,
  });

  // Provenance check
  const prov = extractRecordProvenance(recConsult2);
  assert.equal(prov.clinicId, '');
  assert.equal(prov.professionalId, 'Dra. Sofía Méndez');
  assert.equal(prov.verificationStatus, 'registro_clinico_verificado');

  // Single-source domain aggregation & deduplication
  assert.equal(profile.vaccines.length, 2); // 1 clinical record + 1 carne_vacunas doc
  assert.equal(profile.sanitarySummary.verifiedVaccinesCount, 1);
  assert.equal(profile.allergiesState.items.length, 1); // deduplicated Pollo
  assert.equal(profile.consultations.length, 2);
  assert.equal(profile.examsAndLabs.length, 1);
  assert.equal(profile.procedures.length, 1);
  assert.equal(profile.hospitalizations.length, 1);
  assert.equal(profile.weightPoints.length, 2);
  assert.equal(profile.sanitarySummary.latestWeightKg, 8.2);
  assert.equal(profile.sanitarySummary.weightDeltaKg, 0.7);
  assert.equal(profile.addendaByRecordId.rec_cons_2?.length, 1);

  // Owner adherence stays separated from clinical dose logs
  assert.equal(profile.medications.length, 1);
  assert.equal(profile.medications[0].ownerLoggedTodayCount, 1);
  assert.equal(profile.medications[0].vetLoggedTodayCount, 1);

  // Active vs expired/revoked grants
  assert.equal(profile.accessControl.activeGrants.length, 1);
  assert.equal(profile.accessControl.inactiveGrants.length, 1);
  assert.equal(isHealthGrantActive(activeGrant, NOW), true);
  assert.equal(isHealthGrantActive(expiredGrant, NOW), false);
});

test('Interoperability zoovio.health/1.0 bundle enforces scoped grant filtering, CSV export, and rejects expired/revoked grants', () => {
  const activePartialGrant: HealthAccessGrant = {
    id: 'pet_luna_vet_1',
    petId: 'pet_luna',
    petName: 'Luna',
    ownerId: 'owner_1',
    ownerName: 'Ana',
    granteeClinicId: 'clinic_1',
    granteeClinicName: 'Clínica Norte',
    granteeClinicOwnerUid: 'vet_1',
    scope: 'read',
    allowedCategories: ['vacunas'], // ONLY vaccines authorized
    status: 'active',
    purpose: 'Revisión de esquema vacunal',
    expiresAtIso: FUTURE_ISO,
  };

  const revokedGrant: HealthAccessGrant = {
    ...activePartialGrant,
    status: 'revoked',
  };

  const vacRec = makeRecord({ id: 'rec_v1', category: 'vacuna', title: 'Antirrábica', verificationStatus: 'registro_clinico_verificado' });
  const examRec = makeRecord({ id: 'rec_e1', category: 'examen', title: 'Bioquímica sanguínea', verificationStatus: 'registro_clinico_verificado' });
  const medPlan: MedicationPlan = {
    id: 'plan_1',
    ownerId: 'owner_1',
    petId: 'pet_luna',
    petName: 'Luna',
    medicationName: 'Amoxicilina',
    dosage: '250 mg',
    timesPerDay: 2,
    dailyTimes: ['08:00', '20:00'],
    startDate: '2026-11-20',
    durationDays: 7,
    instructions: 'Cada 12 horas',
    prescribedBy: 'Clínica Norte',
    status: 'activo',
  };

  // Owner requested vacunas + examenes, but activePartialGrant only permits vacunas
  const bundle = buildInteroperabilityBundleV1({
    pet: { id: 'pet_luna', ownerId: 'owner_1', name: 'Luna', species: 'Perro', weightKg: 8.2 },
    records: [vacRec, examRec],
    documents: [
      makeDoc({ id: 'doc_v1', docType: 'carne_vacunas', title: 'Carné antirrábica' }),
      makeDoc({ id: 'doc_lab1', docType: 'laboratorio', title: 'PDF Bioquímica' }),
    ],
    medicationPlans: [medPlan],
    requestedCategories: ['vacunas', 'examenes_laboratorio', 'tratamientos_medicamentos'],
    activeGrant: activePartialGrant,
    now: NOW,
  });

  assert.equal(bundle.schemaVersion, ZOOVIO_HEALTH_SCHEMA_VERSION);
  assert.deepEqual(bundle.scopeSummary.includedCategories, ['vacunas']);
  assert.equal(bundle.events.length, 1);
  assert.equal(bundle.events[0].recordId, 'rec_v1');
  assert.equal(bundle.medications.length, 0);
  assert.equal(bundle.documents.length, 1);
  assert.equal(bundle.documents[0].documentId, 'doc_v1');
  assert.equal(bundle.sanitarySummary, undefined); // resumen_sanitario not authorized

  const validation = validateInteroperabilityBundleV1(bundle);
  assert.equal(validation.valid, true, validation.errors.join(', '));

  const csvOut = buildScopedHealthCsv(bundle);
  assert.equal(csvOut.rowCount, 2); // 1 vac event + 1 vac document
  assert.match(csvOut.csv, /Antirrábica/);
  assert.equal(/Bioquímica sanguínea|Amoxicilina/.test(csvOut.csv), false);

  for (const malformed of [
    { ...bundle, patient: { ...bundle.patient, name: 42 } },
    { ...bundle, events: [null] },
    { ...bundle, medications: [null] },
    { ...bundle, documents: [null] },
    { ...bundle, patient: { ...bundle.patient, externalIds: [{ systemName: 1 }] } },
  ]) assert.equal(validateInteroperabilityBundleV1(malformed).valid, false);
  const formulaBundle = { ...bundle, patient: { ...bundle.patient, name: '=1+1' } };
  assert.match(buildScopedHealthCsv(formulaBundle).csv, /'=1\+1/);
  assert.equal(formulaBundle.patient.name, '=1+1');

  // Invalid bundle rejected
  const invalidValidation = validateInteroperabilityBundleV1({ schemaVersion: 'legacy/0.1', events: 'bad' });
  assert.equal(invalidValidation.valid, false);
  assert.ok(invalidValidation.errors.length >= 3);

  // Revoked grant blocks export
  const revokedScope = resolveExportCategoriesForScope({
    requestedCategories: DEFAULT_SHARED_CATEGORIES,
    activeGrant: revokedGrant,
    now: NOW,
  });
  assert.equal(revokedScope.allowed, false);

  assert.throws(() =>
    buildInteroperabilityBundleV1({
      pet: { id: 'pet_luna', ownerId: 'owner_1', name: 'Luna', species: 'Perro' },
      records: [vacRec],
      documents: [],
      medicationPlans: [],
      activeGrant: revokedGrant,
      now: NOW,
    })
  );
});

test('buildVeterinaryFhirCompatibleBundle maps zoovio.health/1.0 records into FHIR R4-inspired resources', () => {
  const bundle = buildInteroperabilityBundleV1({
    pet: {
      id: 'pet_luna',
      ownerId: 'owner_1',
      name: 'Luna',
      species: 'Perro',
      breed: 'Beagle',
      microchip: '982000111222333',
      neutered: true,
    },
    records: [
      makeRecord({ id: 'r_vac', category: 'vacuna', title: 'Polivalente', nextDueDate: '2027-11-27' }),
      makeRecord({ id: 'r_alg', category: 'alergia', title: 'Alergia a pollo' }),
      makeRecord({ id: 'r_con', category: 'consulta', title: 'Control anual' }),
    ],
    documents: [
      makeDoc({ id: 'd_lab', docType: 'laboratorio', title: 'Hemograma', fileName: 'hemograma.pdf' }),
    ],
    medicationPlans: [
      {
        id: 'm_1',
        ownerId: 'owner_1',
        petId: 'pet_luna',
        petName: 'Luna',
        medicationName: 'Amoxicilina',
        dosage: '250 mg',
        timesPerDay: 2,
        dailyTimes: ['08:00', '20:00'],
        startDate: '2026-11-20',
        durationDays: 7,
        instructions: 'Con comida',
        prescribedBy: 'Clínica Norte',
        status: 'activo',
      },
    ],
    now: NOW,
  });

  const fhir = buildVeterinaryFhirCompatibleBundle(bundle);
  assert.equal(fhir.resourceType, 'Bundle');
  assert.equal(fhir.type, 'collection');
  assert.equal(fhir.meta.sourceSchema, ZOOVIO_HEALTH_SCHEMA_VERSION);
  assert.match(fhir.meta.standardsNote, /sin declarar certificación externa HL7/i);

  const types = fhir.entry.map((item) => item.resource.resourceType);
  assert.ok(types.includes('Patient'));
  assert.ok(types.includes('Immunization'));
  assert.ok(types.includes('AllergyIntolerance'));
  assert.ok(types.includes('Encounter'));
  assert.ok(types.includes('MedicationStatement'));
  assert.ok(types.includes('DocumentReference'));
});
