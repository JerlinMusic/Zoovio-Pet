import assert from 'node:assert/strict';
import test from 'node:test';
import type {
  Appointment,
  HealthAccessGrant,
  HospitalizationCase,
  MedicalRecord,
  OwnerMedicationAdherenceLog,
  ScheduleBlockEntry,
  VeterinaryTriageEntry,
} from '../types/zoovioPet.ts';
import {
  buildClinicReportPdfBlob,
  buildIdempotencyLockId,
  buildMinimizedClinicReportCsv,
  buildOdontogramPdfBlob,
  buildScheduleSlotLockId,
  buildVeterinaryRxPdfBlob,
  checkMedicationAllergyConflicts,
  CLINICAL_STANDARDS_DVM_REVIEW_NOTICE,
  computeClinicKpiMetrics,
  createEmptyStructuredVitals,
  detectConsultationDuplicate,
  detectScheduleConflict,
  evaluateVitalsAnomalies,
  findPotentialPatientDuplicates,
  formatPetBotVetDraftSuggestion,
  formatVitalSummaryLine,
  getDentalChartForSpecies,
  normalizeIdentifierCode,
  PETBOT_VET_DRAFT_PREFIX,
  sanitizeCsvCell,
  sortTriageQueue,
  validateKardexAdministration,
} from './zoovioVet.ts';
import { validateFileMagicBytes } from './files.ts';
import { evaluateVetAccess, resolveInstitutionalMembership } from './zoovioVetPermissions.ts';
import { ZOOVIO_VET_NAV_GROUPS } from './workspaceNavigation.ts';

function makeActiveGrant(overrides: Partial<HealthAccessGrant> = {}): HealthAccessGrant {
  return {
    id: 'pet1_clinic1',
    petId: 'pet1',
    petName: 'Luna',
    ownerId: 'owner1',
    ownerName: 'Ana López',
    granteeClinicOwnerUid: 'clinic1',
    granteeClinicId: 'cl1',
    granteeClinicName: 'Clínica Norte',
    scope: 'clinical_write',
    allowedCategories: [
      'consultas',
      'vacunas',
      'examenes_laboratorio',
      'tratamientos_medicamentos',
      'procedimientos_hospitalizaciones',
    ],
    status: 'active',
    purpose: 'Atención veterinaria integral',
    expiresAtIso: '2030-01-01T00:00:00.000Z',
    createdAtIso: '2026-01-01T00:00:00.000Z',
    updatedAtIso: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('ZOOVIO_VET_NAV_GROUPS defines exactly 5 semantic groups covering all 19 sections', () => {
  assert.equal(ZOOVIO_VET_NAV_GROUPS.length, 5);
  const totalItems = ZOOVIO_VET_NAV_GROUPS.reduce((acc, g) => acc + g.items.length, 0);
  assert.equal(totalItems, 19);
});

test('evaluateVetAccess enforces multi-factor RBAC + ABAC rules across roles, branches, and grants', () => {
  const base = {
    signedIn: true,
    verifiedAccount: true,
    portalMode: 'vet' as const,
    approvalStatus: 'aprobado' as const,
    role: 'medico_veterinario' as const,
    action: 'prescribe_medication' as const,
    requiresPatientGrant: true,
    requiresClinicalWrite: true,
    requiredCategory: 'tratamientos_medicamentos' as const,
    grant: makeActiveGrant(),
    nowMs: Date.parse('2026-06-01T00:00:00.000Z'),
  };

  assert.equal(evaluateVetAccess(base).allowed, true);

  // Reception cannot prescribe medication
  const receptionRx = evaluateVetAccess({ ...base, role: 'recepcion' });
  assert.equal(receptionRx.allowed, false);
  assert.equal(receptionRx.code, 'role_denied');

  // Read-only consultant cannot finalize consultation or administer kardex
  const readonlyFinalize = evaluateVetAccess({
    ...base,
    role: 'consulta_profesional',
    action: 'finalize_consultation',
  });
  assert.equal(readonlyFinalize.allowed, false);
  assert.equal(readonlyFinalize.code, 'role_denied');

  // Suspended/revoked staff member blocked immediately
  const revokedStaff = evaluateVetAccess({ ...base, staffStatus: 'revocado' });
  assert.equal(revokedStaff.allowed, false);
  assert.equal(revokedStaff.code, 'staff_revoked_or_suspended');

  // Inactive clinic blocked immediately
  const inactiveClinic = evaluateVetAccess({ ...base, clinicActive: false });
  assert.equal(inactiveClinic.allowed, false);
  assert.equal(inactiveClinic.code, 'clinic_inactive');

  // Branch mismatch blocked for non-admin/director clinical roles
  const wrongBranch = evaluateVetAccess({
    ...base,
    activeBranchId: 'branch_sur',
    allowedBranchIds: ['branch_norte'],
  });
  assert.equal(wrongBranch.allowed, false);
  assert.equal(wrongBranch.code, 'branch_unauthorized');

  // Expired grant rejected
  const expiredGrant = evaluateVetAccess({
    ...base,
    grant: makeActiveGrant({ expiresAtIso: '2025-01-01T00:00:00.000Z' }),
  });
  assert.equal(expiredGrant.allowed, false);
  assert.equal(expiredGrant.code, 'expired_or_revoked_grant');

  // Read-only owner grant blocks clinical writes
  const readOnlyGrant = evaluateVetAccess({
    ...base,
    grant: makeActiveGrant({ scope: 'read' }),
  });
  assert.equal(readOnlyGrant.allowed, false);
  assert.equal(readOnlyGrant.code, 'grant_readonly');

  // Category exclusion blocks access to excluded category
  const excludedCategory = evaluateVetAccess({
    ...base,
    grant: makeActiveGrant({ allowedCategories: ['vacunas'] }),
  });
  assert.equal(excludedCategory.allowed, false);
  assert.equal(excludedCategory.code, 'category_not_shared');

  // Provisional patient inside clinic bypasses external HealthAccessGrant while staying RBAC-gated
  const provisionalAllowed = evaluateVetAccess({
    ...base,
    isProvisionalPatient: true,
    grant: null,
  });
  assert.equal(provisionalAllowed.allowed, true);
});

test('evaluateVitalsAnomalies flags out-of-range species vitals and handles "No realizada" safely', () => {
  const vitals = createEmptyStructuredVitals('Gato', 'Dra. Sofía');
  vitals.temperatureC.value = '40.3';
  vitals.heartRateBpm.notPerformed = true;
  vitals.respiratoryRateRpm.value = '26';

  const findings = evaluateVitalsAnomalies(vitals);
  assert.equal(findings.some((f) => f.field === 'temperatureC'), true);
  assert.equal(findings.some((f) => f.field === 'heartRateBpm'), false);
  assert.equal(formatVitalSummaryLine('FC', vitals.heartRateBpm), 'FC: No realizada');
});

test('detectScheduleConflict prevents overlapping clinic appointments and blocked hours', () => {
  const existingAppt: Appointment = {
    id: 'appt1',
    ownerId: 'o1',
    ownerName: 'Ana',
    petId: 'p1',
    petName: 'Luna',
    petSpecies: 'Perro',
    clinicId: 'cl1',
    clinicName: 'Clínica Norte',
    clinicOwnerId: 'cowner1',
    branchId: 'b1',
    assignedProfessionalId: 'vet1',
    packetId: '',
    reason: 'Control',
    requestedDate: '2026-11-30',
    requestedTime: '10:00',
    durationMinutes: 30,
    status: 'confirmada',
    clinicNotes: '',
    ownerNotes: '',
  };
  const block: ScheduleBlockEntry = {
    id: 'blk1',
    clinicId: 'cl1',
    clinicOwnerId: 'cowner1',
    branchId: 'b1',
    professionalId: 'vet1',
    professionalName: 'Dr. Mateo',
    date: '2026-11-30',
    startTime: '12:00',
    endTime: '13:00',
    reason: 'Almuerzo quirúrgico',
    blockType: 'bloqueo',
  };

  const clashAppt = detectScheduleConflict(
    { clinicId: 'cl1', branchId: 'b1', professionalId: 'vet1', date: '2026-11-30', startTime: '10:15', durationMinutes: 30 },
    [existingAppt],
    [block]
  );
  assert.equal(clashAppt.hasConflict, true);
  assert.equal(clashAppt.conflictType, 'appointment');

  const clashBlock = detectScheduleConflict(
    { clinicId: 'cl1', branchId: 'b1', professionalId: 'vet1', date: '2026-11-30', startTime: '12:30', durationMinutes: 30 },
    [existingAppt],
    [block]
  );
  assert.equal(clashBlock.hasConflict, true);
  assert.equal(clashBlock.conflictType, 'block');

  const openSlot = detectScheduleConflict(
    { clinicId: 'cl1', branchId: 'b1', professionalId: 'vet1', date: '2026-11-30', startTime: '14:00', durationMinutes: 30 },
    [existingAppt],
    [block]
  );
  assert.equal(openSlot.hasConflict, false);
});

test('sortTriageQueue orders critical/emergency cases ahead of standard/elective cases', () => {
  const entries: VeterinaryTriageEntry[] = [
    {
      id: 't_low',
      clinicId: 'cl1',
      clinicOwnerId: 'u1',
      petId: 'p1',
      petName: 'Milo',
      species: 'Perro',
      priority: 'electivo_IV',
      chiefComplaint: 'Corte de uñas',
      arrivalAtIso: '2026-11-28T08:00:00Z',
      temperatureC: '38.4',
      heartRateBpm: '92',
      respiratoryRateRpm: '22',
      assignedProfessionalName: 'Auxiliar',
      painFlag: false,
      status: 'en_espera',
      reassessments: [],
    },
    {
      id: 't_crit',
      clinicId: 'cl1',
      clinicOwnerId: 'u1',
      petId: 'p2',
      petName: 'Kira',
      species: 'Gato',
      priority: 'critico_I',
      chiefComplaint: 'Disnea aguda',
      arrivalAtIso: '2026-11-28T08:25:00Z',
      temperatureC: '39.8',
      heartRateBpm: '220',
      respiratoryRateRpm: '54',
      assignedProfessionalName: 'Médico',
      painFlag: true,
      status: 'en_espera',
      reassessments: [],
    },
  ];
  const sorted = sortTriageQueue(entries);
  assert.equal(sorted[0].id, 't_crit');
});

test('checkMedicationAllergyConflicts flags direct and cross-reactive allergies and builds valid Rx PDF', () => {
  const alerts = checkMedicationAllergyConflicts('Amoxicilina + Ácido Clavulánico', 'Amoxicilina', [
    'Alergia a penicilina',
  ]);
  assert.equal(alerts.length > 0, true);
  assert.equal(alerts[0].matchedFamily, 'Betalactámicos / Penicilinas');

  const rx = buildVeterinaryRxPdfBlob({
    clinicName: 'Clínica Zoovio Norte',
    prescribedBy: 'Dr. Andrés Gómez',
    petName: 'Max',
    petSpecies: 'Perro',
    ownerName: 'Sofía Pérez',
    medicationName: 'Meloxicam',
    dosage: '0.1 mg/kg',
    timesPerDay: 1,
    dailyTimes: ['08:00'],
    startDate: '2026-11-28',
    durationDays: 5,
    instructions: 'Administrar después del alimento.',
  });
  assert.ok(rx.blob.size > 500);
  assert.match(rx.filename, /^Zoovio-Vet-Formula-.*\.pdf$/);
});

test('getDentalChartForSpecies generates exact Modified Triadan tooth counts and PDF', () => {
  assert.equal(getDentalChartForSpecies('Perro', 'permanente').length, 42);
  assert.equal(getDentalChartForSpecies('Perro', 'decidua').length, 28);
  assert.equal(getDentalChartForSpecies('Gato', 'permanente').length, 30);
  assert.equal(getDentalChartForSpecies('Gato', 'decidua').length, 26);

  const chart = getDentalChartForSpecies('Perro', 'permanente');
  const teethRecord = Object.fromEntries(chart.map((t) => [t.code, t]));
  const pdf = buildOdontogramPdfBlob(
    {
      id: 'odo1',
      clinicId: 'cl1',
      clinicOwnerId: 'u1',
      petId: 'p1',
      petName: 'Max',
      species: 'Perro',
      dentition: 'permanente',
      examDate: '2026-11-28',
      professionalName: 'Dra. Elena',
      generalFindings: 'Enfermedad periodontal leve en molar 109.',
      teeth: teethRecord,
      createdAtIso: '2026-11-28T10:00:00Z',
    },
    'Clínica Dental Vet'
  );
  assert.ok(pdf.blob.size > 500);
});

test('validateKardexAdministration blocks duplicate scheduled doses and post-discharge administrations', () => {
  const baseHosp: HospitalizationCase = {
    id: 'hosp1',
    clinicId: 'cl1',
    clinicOwnerId: 'u1',
    branchId: 'main',
    petId: 'p1',
    petName: 'Rocky',
    species: 'Perro',
    admissionDate: '2026-11-28',
    admissionTime: '09:00',
    wardOrCage: 'Jaula C-01',
    reason: 'Gastroenteritis',
    workingDiagnosis: 'Deshidratación moderada',
    fluidTherapyPlan: 'Ringer Lactato',
    attendingVetName: 'Dr. Luis',
    status: 'hospitalizado',
    orders: [
      {
        id: 'ord1',
        medicationOrCare: 'Ondansetrón',
        doseAndRoute: '0.5 mg/kg IV',
        frequencyLabel: '2 veces/día',
        scheduledSlots: ['08:00', '20:00'],
        active: true,
      },
    ],
    administrations: [
      {
        id: 'adm1',
        hospitalizationId: 'hosp1',
        orderId: 'ord1',
        doseDate: '2026-11-28',
        scheduledSlot: '08:00',
        shift: 'manana',
        administeredAtIso: '2026-11-28T08:05:00Z',
        administeredByUid: 'u1',
        administeredByName: 'Auxiliar',
        notes: 'Sin incidencias',
      },
    ],
  };

  const duplicateCheck = validateKardexAdministration(baseHosp, 'ord1', '2026-11-28', '08:00');
  assert.equal(duplicateCheck.allowed, false);

  const openCheck = validateKardexAdministration(baseHosp, 'ord1', '2026-11-28', '20:00');
  assert.equal(openCheck.allowed, true);

  const dischargedCheck = validateKardexAdministration(
    { ...baseHosp, status: 'alta_clinica' },
    'ord1',
    '2026-11-28',
    '20:00'
  );
  assert.equal(dischargedCheck.allowed, false);
});

test('detectConsultationDuplicate, PetBot draft banner, KPI calculations, and CSV formula sanitization work accurately', () => {
  const existingRec: Pick<MedicalRecord, 'id' | 'petId' | 'date' | 'category' | 'title'> = {
    id: 'r1',
    petId: 'p1',
    date: '2026-11-28',
    category: 'consulta',
    title: 'Control dermatológico',
  };
  assert.equal(
    detectConsultationDuplicate(
      { petId: 'p1', date: '2026-11-28', category: 'consulta', title: 'Control dermatologico' },
      [existingRec]
    ),
    true
  );

  const draftText = formatPetBotVetDraftSuggestion('Considerar hemograma completo.');
  assert.equal(draftText.startsWith(PETBOT_VET_DRAFT_PREFIX), true);

  const adherenceLog: OwnerMedicationAdherenceLog = {
    id: 'oa1',
    planId: 'pl1',
    ownerId: 'o1',
    petId: 'p1',
    doseDate: '2026-11-28',
    slotIndex: 0,
    scheduledTime: '08:00',
    takenByOwnerReport: true,
    administeredAtIso: '2026-11-28T08:00:00Z',
    recordedByRole: 'owner',
    notes: '',
  };

  const metrics = computeClinicKpiMetrics({
    appointments: [
      {
        id: 'a1',
        ownerId: 'o1',
        ownerName: 'Ana',
        petId: 'p1',
        petName: 'Luna',
        petSpecies: 'Perro',
        clinicId: 'cl1',
        clinicName: 'Clínica Norte',
        clinicOwnerId: 'u1',
        packetId: '',
        reason: 'Vacuna',
        requestedDate: '2026-11-28',
        requestedTime: '09:00',
        status: 'completada',
        clinicNotes: '',
        ownerNotes: '',
      },
    ],
    triageEntries: [],
    hospitalizations: [],
    labOrders: [],
    medicationPlans: [],
    doseLogs: [],
    ownerAdherenceLogs: [adherenceLog],
    medicalRecords: [],
  });
  assert.equal(metrics.find((m) => m.id === 'appt_completion_rate')?.value, '100%');
  assert.equal(metrics.find((m) => m.id === 'owner_adherence_reported')?.value, '100%');

  // CSV injection neutralization
  assert.equal(sanitizeCsvCell('=CMD("calc")'), '"\'=CMD(""calc"")"');
  const csvExport = buildMinimizedClinicReportCsv(metrics, {
    clinicName: '=EVIL()',
    generatedAtIso: '2026-11-28T10:00:00Z',
    scopeLabel: 'Todas las sedes',
  });
  assert.match(csvExport.csv, /"'=EVIL\(\)"/);

  const pdfReport = buildClinicReportPdfBlob(metrics, {
    clinicName: 'Clínica Norte',
    generatedAtIso: '2026-11-28T10:00:00Z',
    scopeLabel: 'Todas las sedes',
  });
  assert.ok(pdfReport.blob.size > 500);
});

test('resolveInstitutionalMembership resolves owner, active staff, suspended staff, and cross-clinic non-members', () => {
  const clinicA = { id: 'clinicA', ownerId: 'ownerA', isActive: true };
  const activeStaff = {
    id: 'clinicA_staff1',
    clinicId: 'clinicA',
    clinicOwnerId: 'ownerA',
    memberUid: 'staff1',
    memberEmail: 'dra@clinicA.test',
    fullName: 'Dra. Sofía',
    role: 'medico_veterinario' as const,
    specialty: 'Medicina interna',
    professionalLicense: 'MP-9901',
    branchIds: ['b_norte'],
    status: 'activo' as const,
    createdAtIso: '2026-01-01T00:00:00Z',
    updatedAtIso: '2026-01-01T00:00:00Z',
  };

  const ownerRes = resolveInstitutionalMembership({
    callerUid: 'ownerA',
    activeClinic: clinicA,
    memberships: [activeStaff],
  });
  assert.equal(ownerRes.isClinicOwner, true);
  assert.equal(ownerRes.authoritativeRole, 'admin_establecimiento');
  assert.equal(ownerRes.canOperateInClinic, true);

  const staffRes = resolveInstitutionalMembership({
    callerUid: 'staff1',
    activeClinic: clinicA,
    memberships: [activeStaff],
  });
  assert.equal(staffRes.isClinicOwner, false);
  assert.equal(staffRes.authoritativeRole, 'medico_veterinario');
  assert.deepEqual(staffRes.allowedBranchIds, ['b_norte']);
  assert.equal(staffRes.canOperateInClinic, true);

  const suspendedRes = resolveInstitutionalMembership({
    callerUid: 'staff1',
    activeClinic: clinicA,
    memberships: [{ ...activeStaff, status: 'suspendido' }],
  });
  assert.equal(suspendedRes.canOperateInClinic, false);
  assert.equal(suspendedRes.staffStatus, 'suspendido');

  const strangerRes = resolveInstitutionalMembership({
    callerUid: 'stranger99',
    activeClinic: clinicA,
    memberships: [activeStaff],
  });
  assert.equal(strangerRes.canOperateInClinic, false);
  assert.equal(strangerRes.staffStatus, 'revocado');
});

test('findPotentialPatientDuplicates, lock key builders, and DVM clinical notice work deterministically', () => {
  assert.equal(normalizeIdentifierCode(' zv-pet 900* '), 'ZV-PET900');
  assert.ok(CLINICAL_STANDARDS_DVM_REVIEW_NOTICE.includes('médico veterinario'));

  const dupes = findPotentialPatientDuplicates(
    { name: 'Luna', species: 'Perro', microchip: '900-123-456', ownerContactPhone: '3001112233' },
    [
      { id: 'pet1', name: 'Luna', species: 'Perro', breed: 'Criolla', zoovioId: 'ZV-1', microchip: '900123456', ownerId: 'o1' },
      { id: 'pet2', name: 'Max', species: 'Perro', breed: 'Labrador', zoovioId: 'ZV-2', microchip: '900999999', ownerId: 'o2' },
    ]
  );
  assert.equal(dupes.length, 1);
  assert.equal(dupes[0].petId, 'pet1');
  assert.equal(dupes[0].score, 160);

  const slotId = buildScheduleSlotLockId({
    clinicId: 'clinicA',
    branchId: 'b1',
    professionalId: 'vet1',
    date: '2026-11-30',
    time: '10:00',
  });
  assert.match(slotId, /^slot_clinicA_b1_vet1_2026-11-30_10_00$/);

  const idemId = buildIdempotencyLockId('kardex_admin', ['hosp1', 'ord1', '2026-11-30', '08:00']);
  assert.match(idemId, /^idem_kardex_admin_hosp1_ord1_2026-11-30_08_00$/);
});

test('validateFileMagicBytes accepts genuine PDF/JPEG/PNG/WEBP headers and rejects spoofed MIME payloads', async () => {
  const validPdf = new Blob(['%PDF-1.7\n1 0 obj\n<<>>'], { type: 'application/pdf' });
  const pdfRes = await validateFileMagicBytes(validPdf);
  assert.equal(pdfRes.valid, true);
  assert.equal(pdfRes.detectedMime, 'application/pdf');

  const validJpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])], { type: 'image/jpeg' });
  const jpegRes = await validateFileMagicBytes(validJpeg);
  assert.equal(jpegRes.valid, true);

  const validPng = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], { type: 'image/png' });
  const pngRes = await validateFileMagicBytes(validPng);
  assert.equal(pngRes.valid, true);

  const validWebp = new Blob(
    [new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50])],
    { type: 'image/webp' }
  );
  const webpRes = await validateFileMagicBytes(validWebp);
  assert.equal(webpRes.valid, true);

  // Spoofed HTML claiming application/pdf
  const htmlSpoof = new Blob(['<html><script>alert(1)</script></html>'], { type: 'application/pdf' });
  const htmlSpoofRes = await validateFileMagicBytes(htmlSpoof);
  assert.equal(htmlSpoofRes.valid, false);

  // Spoofed PE executable (MZ header) claiming image/jpeg
  const exeSpoof = new Blob([new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00])], { type: 'image/jpeg' });
  const exeSpoofRes = await validateFileMagicBytes(exeSpoof);
  assert.equal(exeSpoofRes.valid, false);

  // JPEG bytes claiming image/png (MIME mismatch)
  const mimeMismatch = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])], { type: 'image/png' });
  const mismatchRes = await validateFileMagicBytes(mimeMismatch);
  assert.equal(mismatchRes.valid, false);
});

