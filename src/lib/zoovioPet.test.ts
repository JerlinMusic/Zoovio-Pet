import assert from 'node:assert/strict';
import test from 'node:test';
import type {
  Appointment,
  LostPetReport,
  MedicationPlan,
  OwnerPetEntry,
  PetCollaborator,
  PetPassport,
} from '../types/zoovioPet';
import {
  buildSmartOwnerNotifications,
  buildUnifiedCareCalendar,
  buildUniversalIdentitySummary,
  buildWellnessSummaryForClinicChat,
  calculateWeightComparisonSummary,
  COLLABORATOR_ROLE_DEFAULTS,
  createDefaultOwnerPrivacySettings,
  detectDuplicatePetCandidates,
  evaluateCollaboratorAccess,
  filterUnifiedVaultItems,
  formatSightingSummaryLine,
  formatWeightInUnit,
  mergeOwnerAndVetWeights,
  parseEntryPayload,
  sanitizeLostPetPublicCard,
  serializeEntryPayload,
  validateLostSightingInput,
  type UnifiedVaultFilterItem,
} from './zoovioPet';
import {
  buildScopedTokenPayload,
  createDefaultPassport,
  resolveEffectiveQrVisibility,
} from './passport';
import {
  ZOOVIO_PET_NAV_GROUPS,
  mapOwnerTabToDefaultSection,
  mapSectionToOwnerTab,
} from './workspaceNavigation';

test('parseEntryPayload and serializeEntryPayload preserve defaults and safely handle corrupted JSON', () => {
  const serialized = serializeEntryPayload({ foodBrand: 'Marca Balanceada', gramsPerDay: 320 });
  assert.match(serialized, /Marca Balanceada/);

  const validEntry: OwnerPetEntry = {
    id: 'entry_1',
    ownerId: 'owner_1',
    petId: 'pet_1',
    entryType: 'nutrition_plan',
    entryDate: '2026-11-20',
    title: 'Dieta diaria',
    payloadJson: serialized,
    sourceOrigin: 'aporte_propietario',
    createdAtIso: '2026-11-20T10:00:00.000Z',
    updatedAtIso: '2026-11-20T10:00:00.000Z',
  };

  const parsed = parseEntryPayload(validEntry, { foodBrand: '', gramsPerDay: 0, mealsPerDay: 2 });
  assert.equal(parsed.foodBrand, 'Marca Balanceada');
  assert.equal(parsed.gramsPerDay, 320);
  assert.equal(parsed.mealsPerDay, 2);

  const malformedEntry: OwnerPetEntry = { ...validEntry, payloadJson: '{bad-json' };
  const fallback = parseEntryPayload(malformedEntry, { foodBrand: 'Default', gramsPerDay: 100 });
  assert.equal(fallback.foodBrand, 'Default');
  assert.equal(fallback.gramsPerDay, 100);
});

test('detectDuplicatePetCandidates detects matching microchip, species+name, or birthDate while excluding current petId', () => {
  const existing = [
    { id: 'pet_1', name: 'Luna', species: 'Perro' as const, microchip: '900118000123456', birthDate: '2022-03-10' },
    { id: 'pet_2', name: 'Milo', species: 'Gato' as const, microchip: '900118000999888', birthDate: '2021-07-04' },
  ];

  const dupByNameAndChip = detectDuplicatePetCandidates(
    { name: ' luna ', species: 'Perro', microchip: '900118000123456', birthDate: '2022-03-10' },
    existing
  );
  assert.equal(dupByNameAndChip.length, 1);
  assert.equal(dupByNameAndChip[0].reasons.length, 3);

  // Editing the same pet does not flag itself
  const selfEdit = detectDuplicatePetCandidates(
    { petId: 'pet_1', name: 'Luna', species: 'Perro', microchip: '900118000123456', birthDate: '2022-03-10' },
    existing
  );
  assert.equal(selfEdit.length, 0);
});

test('buildUniversalIdentitySummary derives ZV-PET identifier, passport code, and filters correction audit entries by petId', () => {
  const passport: PetPassport = createDefaultPassport({ petId: 'pet_alpha', ownerId: 'owner_1' });
  const entries: OwnerPetEntry[] = [
    {
      id: 'c1',
      ownerId: 'owner_1',
      petId: 'pet_alpha',
      entryType: 'id_correction_request',
      entryDate: '2026-11-25',
      title: 'Corrección de microchip',
      payloadJson: serializeEntryPayload({
        field: 'microchip',
        currentValue: '123',
        requestedValue: '900118000123456',
        reason: 'Digito invertido en carnet anterior',
        reviewStatus: 'pendiente_revision_clinica',
      }),
      sourceOrigin: 'aporte_propietario',
      createdAtIso: '2026-11-25T10:00:00.000Z',
      updatedAtIso: '2026-11-25T10:00:00.000Z',
    },
    {
      id: 'c2',
      ownerId: 'owner_1',
      petId: 'pet_beta',
      entryType: 'id_correction_request',
      entryDate: '2026-11-25',
      title: 'Otra mascota',
      payloadJson: '{}',
      sourceOrigin: 'aporte_propietario',
      createdAtIso: '2026-11-25T10:00:00.000Z',
      updatedAtIso: '2026-11-25T10:00:00.000Z',
    },
  ];

  const summary = buildUniversalIdentitySummary({
    petId: 'pet_alpha',
    petName: 'Luna',
    species: 'Perro',
    microchip: '900118000123456',
    passport,
    correctionRequests: entries,
  });

  assert.equal(summary.zoovioId, 'ZV-PET-pet_alpha');
  assert.equal(summary.passportCode, passport.passportCode);
  assert.equal(summary.requests.length, 1);
  assert.equal(summary.requests[0].payload.requestedValue, '900118000123456');
});

test('home weight vs verified clinical weight merge preserves provenance, converts units, and calculates delta without diagnosis', () => {
  assert.equal(formatWeightInUnit(10, 'metric').formatted, '10 kg');
  assert.equal(formatWeightInUnit(10, 'imperial').label, 'lb');

  const ownerWeight: OwnerPetEntry = {
    id: 'w_owner_1',
    ownerId: 'owner_1',
    petId: 'pet_1',
    entryType: 'owner_weight',
    entryDate: '2026-11-26',
    title: 'Peso en casa',
    payloadJson: serializeEntryPayload({
      weightKg: 11.2,
      context: 'basc_casa',
      notes: 'Antes de comer',
    }),
    sourceOrigin: 'aporte_propietario',
    createdAtIso: '2026-11-26T08:00:00.000Z',
    updatedAtIso: '2026-11-26T08:00:00.000Z',
  };

  const merged = mergeOwnerAndVetWeights({
    petId: 'pet_1',
    vetPoints: [{ id: 'vet_1', date: '2026-11-01', weightKg: 10.0, sourceLabel: 'Clínica Norte' }],
    ownerEntries: [ownerWeight],
    unitSystem: 'metric',
  });

  assert.equal(merged.length, 2);
  assert.equal(merged[0].sourceOrigin, 'clinico_verificado');
  assert.equal(merged[1].sourceOrigin, 'aporte_propietario');

  const summary = calculateWeightComparisonSummary(merged);
  assert.equal(summary.deltaKg, 1.2);
  assert.equal(summary.deltaPercent, 12);
  assert.equal(summary.hasSignificantVariation, true);
});

test('buildUnifiedCareCalendar aggregates appointments, vaccines, active meds, deworming, and personal reminders with provenance', () => {
  const appointments: Appointment[] = [
    {
      id: 'ap_1',
      ownerId: 'owner_1',
      ownerName: 'Tutor Demo',
      petId: 'pet_1',
      petName: 'Luna',
      petSpecies: 'Perro',
      clinicId: 'cl_1',
      clinicName: 'Clínica Norte',
      clinicOwnerId: 'vet_1',
      packetId: '',
      requestedDate: '2026-11-28',
      requestedTime: '14:30',
      reason: 'Control anual',
      clinicNotes: '',
      ownerNotes: '',
      status: 'confirmada',
      createdAt: {} as Appointment['createdAt'],
      updatedAt: {} as Appointment['updatedAt'],
    },
  ];
  const medPlans: MedicationPlan[] = [
    {
      id: 'mp_1',
      ownerId: 'owner_1',
      petId: 'pet_1',
      petName: 'Luna',
      medicationName: 'Omeprazol',
      dosage: '10 mg',
      timesPerDay: 2,
      dailyTimes: ['08:00', '20:00'],
      startDate: '2026-11-20',
      durationDays: 12,
      instructions: 'Antes de comer',
      prescribedBy: 'Dra. Gómez',
      status: 'activo',
      createdAt: {} as MedicationPlan['createdAt'],
      updatedAt: {} as MedicationPlan['updatedAt'],
    },
  ];
  const entries: OwnerPetEntry[] = [
    {
      id: 'rem_1',
      ownerId: 'owner_1',
      petId: 'pet_1',
      entryType: 'personal_reminder',
      entryDate: '2026-11-28',
      title: 'Comprar concentrado',
      payloadJson: serializeEntryPayload({
        category: 'compra_alimento',
        dueDate: '2026-11-28',
        dueTime: '18:00',
        repeatDays: 30,
        completed: false,
        notes: 'Bolsa de 4 kg',
      }),
      sourceOrigin: 'aporte_propietario',
      createdAtIso: '2026-11-28T07:00:00.000Z',
      updatedAtIso: '2026-11-28T07:00:00.000Z',
    },
  ];

  const items = buildUnifiedCareCalendar({
    petId: 'pet_1',
    petNamesById: { pet_1: 'Luna' },
    appointments,
    vaccineAlerts: [
      {
        recordId: 'rec_v1',
        sourceType: 'record',
        petId: 'pet_1',
        petName: 'Luna',
        vaccineTitle: 'Rabia',
        nextDueDate: '2026-11-29',
        daysRemaining: 1,
        clinicOrVet: 'Clínica Norte',
        status: 'pendiente',
        alertKey: 'rec_v1_2026-11-29',
      },
    ],
    medicationPlans: medPlans,
    ownerEntries: entries,
    todayIso: '2026-11-28',
  });

  assert.equal(items.length, 5);
  assert.equal(items.filter((i) => i.provenance === 'zoovio_connect').length, 1);
  assert.equal(items.filter((i) => i.provenance === 'zoovio_health').length, 3);
  assert.equal(items.filter((i) => i.provenance === 'zoovio_pet').length, 1);
});

test('buildSmartOwnerNotifications sorts lost-pet and collaborator invites above medium/low alerts', () => {
  const lostReport: LostPetReport = {
    id: 'lost_1',
    petId: 'pet_1',
    ownerId: 'owner_1',
    petName: 'Luna',
    species: 'Perro',
    breed: 'Criollo',
    photoUrl: '',
    physicalTraits: 'Collar azul',
    lostDate: '2026-11-28',
    lastSeenZone: 'Chapinero Alto',
    contactPhone: '3001234567',
    rewardNote: '',
    status: 'activo',
    createdAtIso: '2026-11-28T09:00:00.000Z',
    updatedAtIso: '2026-11-28T09:00:00.000Z',
  };

  const notifications = buildSmartOwnerNotifications({
    activePetId: 'pet_1',
    activePetName: 'Luna',
    completenessPercent: 55,
    vaccineAlerts: [],
    appointments: [],
    medicationPlans: [],
    ownerEntries: [],
    lostReports: [lostReport],
    pendingCollaboratorInvitesCount: 1,
    todayIso: '2026-11-28',
  });

  assert.equal(notifications.length, 3);
  assert.equal(notifications[0].priority, 'alta');
  assert.equal(notifications[1].priority, 'alta');
  assert.equal(notifications[2].priority, 'baja');
});

test('COLLABORATOR_ROLE_DEFAULTS and evaluateCollaboratorAccess block principal owner escalation and enforce status/expiry', () => {
  assert.equal('propietario_principal' in COLLABORATOR_ROLE_DEFAULTS, false);
  assert.equal(COLLABORATOR_ROLE_DEFAULTS.consulta.permissions.logWellnessAndMeals, false);
  assert.equal(COLLABORATOR_ROLE_DEFAULTS.cuidador.permissions.manageAppointments, false);

  const baseCollab: PetCollaborator = {
    id: 'col_1',
    petId: 'pet_1',
    petName: 'Luna',
    ownerId: 'owner_1',
    ownerName: 'Tutor',
    collaboratorEmail: 'cuidador@test.com',
    collaboratorName: 'Cuidador',
    role: 'cuidador',
    status: 'activo',
    permissions: COLLABORATOR_ROLE_DEFAULTS.cuidador.permissions,
    expiresAtIso: '2026-12-31T23:59:59.000Z',
    createdAtIso: '2026-11-01T10:00:00.000Z',
    updatedAtIso: '2026-11-01T10:00:00.000Z',
  };

  const activeEval = evaluateCollaboratorAccess(baseCollab, new Date('2026-11-15T10:00:00.000Z').getTime());
  assert.equal(activeEval.isActive, true);
  assert.equal(activeEval.canModifyClinicalRecords, false);
  assert.equal(activeEval.canModifyClinicalWeight, false);
  assert.equal(activeEval.canEscalateToPrincipalOwner, false);

  const expiredEval = evaluateCollaboratorAccess(baseCollab, new Date('2027-01-05T10:00:00.000Z').getTime());
  assert.equal(expiredEval.isActive, false);

  const revokedEval = evaluateCollaboratorAccess({ ...baseCollab, status: 'revocado' });
  assert.equal(revokedEval.isActive, false);
});

test('lost pet projection strips private metadata and sighting validation rejects incomplete reports', () => {
  const report: LostPetReport = {
    id: 'lost_2',
    petId: 'pet_1',
    ownerId: 'secret_uid',
    petName: 'Milo',
    species: 'Gato',
    breed: 'Siamés',
    photoUrl: 'https://cdn.example/milo.jpg',
    physicalTraits: 'Oreja derecha con marca',
    lostDate: '2026-11-27',
    lastSeenZone: 'Parque Virrey',
    contactPhone: '3109998877',
    rewardNote: 'Recompensa simbólica',
    status: 'activo',
    createdAtIso: '2026-11-27T12:00:00.000Z',
    updatedAtIso: '2026-11-27T12:00:00.000Z',
  };

  const publicCard = sanitizeLostPetPublicCard(report) as Record<string, unknown>;
  assert.equal('ownerId' in publicCard, false);
  assert.equal('petId' in publicCard, false);
  assert.equal(publicCard.lastSeenZone, 'Parque Virrey');

  assert.equal(
    validateLostSightingInput({ reporterName: 'Ana', reporterContact: '3001112233', zone: 'Ab', notes: 'Visto cerca al parque' }).valid,
    false
  );
  assert.equal(
    validateLostSightingInput({ reporterName: 'Ana', reporterContact: '', zone: 'Parque Virrey', notes: 'Visto cerca al parque' }).valid,
    false
  );
  assert.equal(
    validateLostSightingInput({ reporterName: 'Ana', reporterContact: '3001112233', zone: 'Parque Virrey', notes: 'Caminando hacia la calle 88' }).valid,
    true
  );

  const line = formatSightingSummaryLine({
    id: 's1',
    reportId: 'lost_2',
    reporterName: 'Ana',
    reporterContact: '3001112233',
    zone: 'Parque Virrey',
    notes: 'Cerca a la fuente',
    observedAtIso: '2026-11-28T10:15:00.000Z',
  });
  assert.match(line, /^2026-11-28 · Parque Virrey \(Ana\): Cerca a la fuente$/);
});

test('wellness summary for clinic chat, unified vault filtering, privacy settings defaults, and QR public visibility scoping', () => {
  const summaryText = buildWellnessSummaryForClinicChat({
    petName: 'Luna',
    latestClinicalWeightLabel: '14.2 kg',
    latestHomeWeightLabel: '14.4 kg',
    nutritionPlan: {
      foodBrand: 'NutraVet Adulto',
      foodType: 'concentrado',
      gramsPerDay: 280,
      mealsPerDay: 2,
      waterTargetMl: 700,
      restrictions: ['pollo'],
      supplements: [],
      notes: '',
    },
    recentWellnessLogs: [
      {
        date: '2026-11-28',
        payload: {
          mood: 'activo',
          appetite: 'normal',
          stoolQuality: 'normal',
          activityMinutes: 45,
          sleepHours: 10,
          symptoms: ['sin_sintomas'],
          observation: 'Buen ánimo',
        },
      },
    ],
  });
  assert.match(summaryText, /no sustituye valoración médica presencial/i);
  assert.match(summaryText, /NutraVet Adulto/);

  const vaultItems: UnifiedVaultFilterItem[] = [
    {
      id: 'd1',
      source: 'zoovio_health',
      title: 'Carnet Rabia',
      categoryLabel: 'Clínico',
      date: '2026-10-01',
      mimeType: 'application/pdf',
      fileName: 'rabia.pdf',
      verificationLabel: 'Verificado',
      petId: 'pet_1',
    },
    {
      id: 'd2',
      source: 'zoovio_pet_vault',
      title: 'Póliza Seguro',
      categoryLabel: 'Seguro',
      date: '2026-11-15',
      mimeType: 'application/pdf',
      fileName: 'poliza.pdf',
      verificationLabel: 'Tutor',
      petId: 'pet_1',
    },
  ];
  assert.equal(filterUnifiedVaultItems(vaultItems, '', 'zoovio_pet_vault').length, 1);
  assert.equal(filterUnifiedVaultItems(vaultItems, 'rabia', 'all').length, 1);

  const defaults = createDefaultOwnerPrivacySettings('owner_9');
  assert.equal(defaults.ownerId, 'owner_9');
  assert.equal(defaults.unitSystem, 'metric');
  assert.equal(defaults.allowUsageAnalytics, false);

  const passport = createDefaultPassport({ petId: 'pet_1', ownerId: 'owner_9', emergencyContact: 'Carlos 3001112233' });
  const vis = resolveEffectiveQrVisibility({ showEmergencyContact: false, showPhoto: false });
  const scoped = buildScopedTokenPayload({
    tokenId: 'qr_test',
    petId: 'pet_1',
    ownerId: 'owner_9',
    passport,
    accessLevel: 'publico_limitado',
    recipientLabel: 'Placa Collar',
    expiresHours: 24,
    petName: 'Luna',
    petSpecies: 'Perro',
    petBreed: 'Beagle',
    petSex: 'Hembra',
    petBirthDate: '2022-01-01',
    petWeightLabel: '12 kg',
    petPhotoUrl: 'https://example.com/luna.jpg',
    microchip: '900118000123456',
    vaccinesSummary: ['Rabia'],
    recentClinicalSummary: ['Consulta general'],
    createdByName: 'Tutor',
    publicVisibility: vis,
  });

  assert.equal(scoped.petPhotoUrl, '');
  assert.match(scoped.emergencyContactLine, /protegido por configuración de privacidad/i);
  assert.equal(scoped.microchip, '');
  assert.equal(scoped.recentClinicalSummary.length, 0);
});

test('ZOOVIO_PET_NAV_GROUPS structures 5 semantic groups with 12 bidirectional owner sections', () => {
  assert.equal(ZOOVIO_PET_NAV_GROUPS.length, 5);
  const totalSections = ZOOVIO_PET_NAV_GROUPS.reduce((sum, g) => sum + g.items.length, 0);
  assert.equal(totalSections, 12);
  assert.equal(mapOwnerTabToDefaultSection('reservas'), 'reservas_chat');
  assert.equal(mapSectionToOwnerTab('nutricion'), 'inicio');
});
