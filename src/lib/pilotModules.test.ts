import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createIsolatedPilotDemoState,
  DEMO_SYNTHETIC_IDENTIFIERS,
} from './pilotDemoData.ts';
import {
  canTransitionLegalStatus,
  getPendingPublishedLegalDocsForUser,
  getPilotSetupChecklist,
  getPilotTourSteps,
  PILOT_FAQ_ITEMS,
  validateLegalPublish,
  validateLegalReviewApproval,
} from './pilotResources.ts';
import {
  computePilotMetricsSummary,
  generatePilotInviteCode,
  normalizeInviteCode,
} from './pilotMetrics.ts';
import type {
  LegalAcceptanceRecord,
  LegalDocumentVersion,
  PilotAnalyticsEvent,
  PilotFeedbackItem,
  PilotParticipant,
  VetRegistration,
} from '../types/zoovioPet.ts';

function makeLegalDoc(overrides: Partial<LegalDocumentVersion> = {}): LegalDocumentVersion {
  return {
    id: 'legal_doc_1',
    docType: 'consentimiento_piloto',
    version: '1.0',
    title: 'Consentimiento Piloto Zoovio Pet',
    summary: 'Documento de consentimiento informado para el piloto controlado.',
    bodyMarkdown:
      'Este documento describe las condiciones del piloto controlado de Zoovio Pet sin cobros ni datos reales compartidos sin permiso.',
    status: 'borrador',
    requiresReacceptance: true,
    authorUid: 'admin_1',
    createdAtIso: '2026-11-01T10:00:00.000Z',
    updatedAtIso: '2026-11-01T10:00:00.000Z',
    ...overrides,
  };
}

test('createIsolatedPilotDemoState genera exclusivamente datos sintéticos sin PII real', () => {
  const state = createIsolatedPilotDemoState();

  assert.equal(state.demoOwnerEmail, DEMO_SYNTHETIC_IDENTIFIERS.ownerEmail);
  assert.equal(state.demoOwnerEmail.endsWith('.invalid'), true);
  assert.equal(DEMO_SYNTHETIC_IDENTIFIERS.vetEmail.endsWith('.invalid'), true);
  assert.equal(state.demoClinic.phone, DEMO_SYNTHETIC_IDENTIFIERS.secondarySyntheticPhone);
  assert.equal(state.pets.length, 2);
  assert.equal(state.pets.every((p) => p.name.includes('Demo')), true);
  assert.equal(state.clinics.length, 1);
  assert.equal(state.privacySettings.allowUsageAnalytics, false);
  assert.ok(state.publishedLegalDocs.length >= 2);
});

test('recorrido guiado, checklist inicial y FAQ cubren roles owner/vet y los cinco módulos oficiales', () => {
  const ownerTour = getPilotTourSteps('owner');
  const vetTour = getPilotTourSteps('vet');
  assert.equal(ownerTour.length, 4);
  assert.equal(vetTour.length, 4);
  assert.deepEqual(
    ownerTour.map((s) => s.moduleId),
    ['zoovio_pet', 'zoovio_health', 'zoovio_connect', 'petbot_ia']
  );
  assert.equal(vetTour.map((s) => s.moduleId).includes('zoovio_vet'), true);

  const ownerSetup = getPilotSetupChecklist('owner');
  const vetSetup = getPilotSetupChecklist('vet');
  assert.equal(ownerSetup.length, 4);
  assert.equal(vetSetup.length, 4);
  assert.equal(ownerSetup.some((s) => s.required), true);
  assert.equal(vetSetup.every((s) => s.required), true);

  const faqCategories = new Set(PILOT_FAQ_ITEMS.map((item) => item.category));
  assert.equal(faqCategories.has('cuenta'), true);
  assert.equal(faqCategories.has('seguridad'), true);
  assert.equal(faqCategories.has('privacidad_piloto'), true);
  assert.equal(faqCategories.has('zoovio_pet'), true);
  assert.equal(faqCategories.has('zoovio_market'), true);
  assert.equal(faqCategories.has('petbot_ia'), true);
  assert.equal(faqCategories.has('zoovio_vet'), true);
  assert.equal(faqCategories.has('zoovio_admin'), true);
  assert.equal(PILOT_FAQ_ITEMS.some((item) => item.id === 'faq_invite_code'), false);
  assert.equal(PILOT_FAQ_ITEMS.filter((item) => item.category === 'privacidad_piloto').length, 1);
  assert.equal(PILOT_FAQ_ITEMS.filter((item) => item.category === 'zoovio_pet').length, 1);
  assert.equal(PILOT_FAQ_ITEMS.length, faqCategories.size);
});

test('bloquea publicación de textos legales sin revisión y aprobación previas', () => {
  const draft = makeLegalDoc({ status: 'borrador' });
  assert.equal(canTransitionLegalStatus('borrador', 'publicado'), false);
  assert.equal(validateLegalPublish(draft).ok, false);

  const inReview = makeLegalDoc({ status: 'en_revision' });
  assert.equal(canTransitionLegalStatus('en_revision', 'publicado'), false);
  assert.equal(validateLegalPublish(inReview).ok, false);

  assert.equal(
    validateLegalReviewApproval({
      doc: inReview,
      reviewerUid: 'admin_1',
      reviewNotes: 'ok',
    }).ok,
    false
  );

  assert.equal(
    validateLegalReviewApproval({
      doc: inReview,
      reviewerUid: 'admin_1',
      reviewNotes: 'Cláusulas revisadas y aprobadas por cumplimiento.',
    }).ok,
    true
  );

  const approvedMissingMeta = makeLegalDoc({ status: 'aprobado' });
  assert.equal(validateLegalPublish(approvedMissingMeta).ok, false);

  const approvedReady = makeLegalDoc({
    status: 'aprobado',
    reviewerUid: 'admin_1',
    reviewerName: 'revisor@ejemplo.invalid',
    reviewNotes: 'Aprobado para fase piloto',
    reviewedAtIso: '2026-11-02T12:00:00.000Z',
  });
  assert.equal(canTransitionLegalStatus('aprobado', 'publicado'), true);
  assert.equal(validateLegalPublish(approvedReady).ok, true);
});

test('detecta correctamente versiones legales publicadas pendientes de re-aceptación', () => {
  const doc1 = makeLegalDoc({ id: 'legal_1', status: 'publicado', requiresReacceptance: true });
  const doc2 = makeLegalDoc({ id: 'legal_2', status: 'publicado', requiresReacceptance: true });
  const doc3 = makeLegalDoc({ id: 'legal_3', status: 'publicado', requiresReacceptance: false });
  const doc4 = makeLegalDoc({ id: 'legal_4', status: 'borrador', requiresReacceptance: true });

  const pending = getPendingPublishedLegalDocsForUser(
    [doc1, doc2, doc3, doc4],
    [{ docId: 'legal_1', uid: 'u1' }],
    'u1'
  );
  assert.deepEqual(
    pending.map((d) => d.id),
    ['legal_2']
  );
  assert.deepEqual(getPendingPublishedLegalDocsForUser([doc1], [], ''), []);
});

test('normaliza y genera códigos de invitación válidos por rol', () => {
  assert.equal(normalizeInviteCode(' zv-vet 9x2a! '), 'ZV-VET9X2A');
  assert.match(generatePilotInviteCode('owner'), /^ZV-TUT-[A-HJ-NP-Z2-9]{16}$/);
  assert.match(generatePilotInviteCode('vet_independent'), /^ZV-VET-[A-HJ-NP-Z2-9]{16}$/);
});

test('computePilotMetricsSummary devuelve ceros exactos sin datos y calcula KPIs reales sin inventar cifras', () => {
  const empty = computePilotMetricsSummary({
    participants: [],
    events: [],
    feedbackItems: [],
    legalDocuments: [],
    legalAcceptances: [],
    vetRegistrations: [],
  });
  assert.equal(empty.totalParticipants, 0);
  assert.equal(empty.activationRatePercent, 0);
  assert.equal(empty.day1RetentionPercent, 0);
  assert.equal(empty.day7RetentionPercent, 0);
  assert.equal(empty.moduleUtilization.length, 5);
  assert.equal(empty.moduleUtilization.every((m) => m.eventCount === 0), true);

  const participants: PilotParticipant[] = [
    {
      id: 'p1',
      email: 'a@ejemplo.invalid',
      displayName: 'Tutor A',
      participantType: 'owner',
      status: 'activo',
      inviteCode: 'ZV-TUT-AAAAAA',
      cohortTag: 'piloto-1',
      invitedByUid: 'admin_1',
      onboardingCompleted: true,
      tourCompleted: true,
      createdAtIso: '2026-11-01T00:00:00.000Z',
      updatedAtIso: '2026-11-01T00:00:00.000Z',
    },
    {
      id: 'p2',
      email: 'vet@ejemplo.invalid',
      clinicName: 'Clínica B',
      displayName: 'Vet B',
      participantType: 'vet_independent',
      status: 'invitado',
      inviteCode: 'ZV-VET-BBBBBB',
      cohortTag: 'piloto-1',
      invitedByUid: 'admin_1',
      onboardingCompleted: false,
      tourCompleted: false,
      createdAtIso: '2026-11-01T00:00:00.000Z',
      updatedAtIso: '2026-11-01T00:00:00.000Z',
    },
  ];

  const events: PilotAnalyticsEvent[] = [
    {
      id: 'e1',
      uid: 'u1',
      roleContext: 'owner',
      moduleId: 'zoovio_pet',
      eventType: 'session_start',
      dayKey: '2026-11-01',
      createdAtIso: '2026-11-01T09:00:00.000Z',
    },
    {
      id: 'e2',
      uid: 'u1',
      roleContext: 'owner',
      moduleId: 'zoovio_health',
      eventType: 'module_visit',
      dayKey: '2026-11-08',
      createdAtIso: '2026-11-08T09:00:00.000Z',
    },
  ];

  const feedbackItems: PilotFeedbackItem[] = [
    {
      id: 'f1',
      authorUid: 'u1',
      authorName: 'Tutor A',
      portalMode: 'owner',
      moduleId: 'zoovio_health',
      category: 'usabilidad',
      severity: 'alta',
      status: 'nuevo',
      title: 'Mejorar contraste de botón',
      description: 'Detalles claros del contraste en móvil.',
      createdAtIso: '2026-11-02T10:00:00.000Z',
      updatedAtIso: '2026-11-02T10:00:00.000Z',
    },
  ];

  const legalDocuments = [makeLegalDoc({ id: 'legal_pub', status: 'publicado' })];
  const legalAcceptances: LegalAcceptanceRecord[] = [
    {
      id: 'u1_legal_pub',
      uid: 'u1',
      docId: 'legal_pub',
      docType: 'consentimiento_piloto',
      version: '1.0',
      roleContext: 'owner',
      acceptedAtIso: '2026-11-01T09:05:00.000Z',
    },
  ];
  const vetRegistrations: VetRegistration[] = [
    {
      id: 'v1',
      ownerId: 'u_vet',
      commercialName: 'Clínica B',
      nit: '900123456',
      corporateEmail: 'vet@ejemplo.invalid',
      address: 'Calle 1',
      city: 'Bogotá',
      businessPhone: '3000000000',
      contactName: 'Dra. Demo',
      contactEmail: 'vet@ejemplo.invalid',
      contactPhone: '3000000000',
      responsibleVetName: 'Dra. Demo',
      responsibleVetProfession: 'Médico Veterinario',
      professionalLicenseNumber: 'TP-001',
      licenseIssuingEntity: 'Consejo',
      supportingDocs: [],
      privacyPolicyAccepted: true,
      privacyPolicyVersion: '1.0',
      approvalStatus: 'aprobado',
      reviewedByUid: 'admin_1',
      reviewNotes: 'Verificado',
    },
  ];

  const summary = computePilotMetricsSummary({
    participants,
    events,
    feedbackItems,
    legalDocuments,
    legalAcceptances,
    vetRegistrations,
  });

  assert.equal(summary.totalParticipants, 2);
  assert.equal(summary.activeParticipantsCount, 1);
  assert.equal(summary.activationRatePercent, 50);
  assert.equal(summary.vetApprovedCount, 1);
  assert.equal(summary.uniqueActiveUsersFromEvents, 1);
  assert.equal(summary.multiDayRetainedUsers, 1);
  assert.equal(summary.day1RetentionPercent, 100);
  assert.equal(summary.day7RetentionPercent, 100);
  assert.equal(summary.openFeedbackCount, 1);
  assert.equal(summary.criticalOrHighOpenFeedbackCount, 1);
  assert.equal(summary.publishedLegalDocsCount, 1);
  assert.equal(summary.legalAcceptancesCount, 1);
  assert.equal(
    summary.moduleUtilization.find((m) => m.moduleId === 'zoovio_pet')?.eventCount,
    1
  );
  // Health remains an internal capability, not a sixth/seventh official module.
  assert.equal(summary.moduleUtilization.some((m) => m.moduleId === 'zoovio_health'), false);
});
