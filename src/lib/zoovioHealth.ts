import type {
  AllergyConfirmationStatus,
  Appointment,
  CanonicalVerificationStatus,
  ClinicalAddendum,
  ClinicalSourceType,
  HealthAccessCategory,
  HealthAccessGrant,
  HealthAccessRequest,
  HealthAuditEvent,
  MedicalRecord,
  MedicationDoseLog,
  MedicationPlan,
  OwnerMedicationAdherenceLog,
  Pet,
  PetDocument,
  PetPassport,
  PetSpecies,
  PetUniversalIdentity,
  RecordProvenance,
  StructuredAllergy,
  StructuredDisease,
  StructuredHospitalization,
  StructuredProcedure,
  VerificationStatus,
} from '../types/zoovioPet';
import {
  evaluateUpcomingVaccines,
  extractNextVaccineDueDateFromNotes,
  getDaysUntilLocalDate,
  type UpcomingVaccineAlertItem,
} from './vaccineAlerts';
import { computeMedicationCompliance } from './careHub';
import { splitClinicAndProfessional } from './timeline';

export const CANONICAL_VERIFICATION_META: Record<
  CanonicalVerificationStatus,
  {
    label: string;
    shortLabel: string;
    tone: 'verified' | 'owner' | 'imported' | 'ocr' | 'pending' | 'addendum' | 'sample';
    isClinicVerified: boolean;
  }
> = {
  registro_clinico_verificado: {
    label: 'Registro clínico verificado',
    shortLabel: 'Verificado por clínica',
    tone: 'verified',
    isClinicVerified: true,
  },
  aportado_propietario: {
    label: 'Aportado por propietario',
    shortLabel: 'Aportado por tutor',
    tone: 'owner',
    isClinicVerified: false,
  },
  documento_importado: {
    label: 'Documento importado',
    shortLabel: 'Documento importado',
    tone: 'imported',
    isClinicVerified: false,
  },
  ocr_pendiente_revision: {
    label: 'OCR pendiente de revisión profesional',
    shortLabel: 'OCR por revisar',
    tone: 'ocr',
    isClinicVerified: false,
  },
  pendiente_confirmacion: {
    label: 'Pendiente de confirmación clínica',
    shortLabel: 'Pendiente confirmación',
    tone: 'pending',
    isClinicVerified: false,
  },
  corregido_adenda: {
    label: 'Corregido mediante adenda clínica',
    shortLabel: 'Corregido con adenda',
    tone: 'addendum',
    isClinicVerified: true,
  },
  ejemplo_prueba: {
    label: 'Registro de ejemplo / demostración',
    shortLabel: 'Ejemplo',
    tone: 'sample',
    isClinicVerified: false,
  },
};

export const ALL_HEALTH_ACCESS_CATEGORIES: Array<{
  key: HealthAccessCategory;
  label: string;
  description: string;
}> = [
  {
    key: 'resumen_sanitario',
    label: 'Resumen sanitario',
    description: 'Identificación, alertas activas, peso actual y estado general.',
  },
  {
    key: 'consultas',
    label: 'Consultas y controles',
    description: 'Atenciones clínicas, motivos de consulta y evoluciones.',
  },
  {
    key: 'vacunas',
    label: 'Vacunación y prevención',
    description: 'Esquema de vacunas, refuerzos, lotes y desparasitación.',
  },
  {
    key: 'alergias_antecedentes',
    label: 'Alergias y enfermedades',
    description: 'Alergias confirmadas/sospechas, diagnósticos y condiciones crónicas.',
  },
  {
    key: 'tratamientos_medicamentos',
    label: 'Tratamientos y medicamentos',
    description: 'Planes farmacológicos vigentes, dosis y cumplimiento registrado.',
  },
  {
    key: 'examenes_laboratorio',
    label: 'Exámenes y laboratorio',
    description: 'Órdenes diagnósticas, resultados e imágenes adjuntas.',
  },
  {
    key: 'procedimientos_hospitalizaciones',
    label: 'Procedimientos y hospitalizaciones',
    description: 'Cirugías, odontología, ingresos hospitalarios y epicrisis.',
  },
  {
    key: 'peso_biometria',
    label: 'Peso y biometría',
    description: 'Curva longitudinal de peso y mediciones clínicas.',
  },
  {
    key: 'documentos',
    label: 'Documentos clínicos',
    description: 'Carnés, fórmulas, certificados y archivos adjuntos.',
  },
];

export const DEFAULT_SHARED_CATEGORIES: HealthAccessCategory[] = ALL_HEALTH_ACCESS_CATEGORIES.map(
  (c) => c.key
);

export function normalizeVerificationStatus(input: {
  explicitStatus?: VerificationStatus | string;
  notes?: string;
  statusLabel?: string;
  fileName?: string;
  sample?: boolean;
  addendaCount?: number;
}): CanonicalVerificationStatus {
  if (input.sample || input.notes === '__sample__') {
    return 'ejemplo_prueba';
  }
  if (typeof input.addendaCount === 'number' && input.addendaCount > 0) {
    return 'corregido_adenda';
  }

  const explicit = (input.explicitStatus || '').trim();
  if (explicit === 'registro_clinico_verificado' || explicit === 'emitido_profesional') {
    return 'registro_clinico_verificado';
  }
  if (explicit === 'corregido_adenda') {
    return 'corregido_adenda';
  }
  if (explicit === 'ocr_pendiente_revision') {
    return 'ocr_pendiente_revision';
  }
  if (explicit === 'pendiente_confirmacion' || explicit === 'pendiente_validacion') {
    return 'pendiente_confirmacion';
  }
  if (explicit === 'documento_importado' || explicit === 'importado_documento') {
    return 'documento_importado';
  }
  if (explicit === 'aportado_propietario') {
    return 'aportado_propietario';
  }
  if (explicit === 'ejemplo_prueba') {
    return 'ejemplo_prueba';
  }

  const notes = input.notes || '';
  const statusLabel = (input.statusLabel || '').toLowerCase();

  // Never auto-promote OCR records to clinic-verified
  if (notes.includes('[Digitalizado con OCR de PetBot')) {
    return 'ocr_pendiente_revision';
  }
  if (notes.includes('[Emitido por veterinaria]') || statusLabel.includes('veterinaria')) {
    return 'registro_clinico_verificado';
  }
  if (input.fileName) {
    return 'documento_importado';
  }
  return 'aportado_propietario';
}

export function getVerificationLabel(status: VerificationStatus): string {
  const canonical = normalizeVerificationStatus({ explicitStatus: status });
  return CANONICAL_VERIFICATION_META[canonical].label;
}

export function getVerificationShortLabel(status: VerificationStatus): string {
  const canonical = normalizeVerificationStatus({ explicitStatus: status });
  return CANONICAL_VERIFICATION_META[canonical].shortLabel;
}

export function isClinicVerifiedStatus(status: VerificationStatus): boolean {
  const canonical = normalizeVerificationStatus({ explicitStatus: status });
  return CANONICAL_VERIFICATION_META[canonical].isClinicVerified;
}

export function inferSourceType(input: {
  explicitSourceType?: ClinicalSourceType;
  notes?: string;
  fileName?: string;
  sample?: boolean;
  verificationStatus?: CanonicalVerificationStatus;
}): ClinicalSourceType {
  if (input.explicitSourceType) return input.explicitSourceType;
  if (input.sample || input.notes === '__sample__') return 'system_seed';
  if (input.verificationStatus === 'corregido_adenda') return 'clinical_addendum';
  if (input.notes?.includes('[Digitalizado con OCR')) return 'petbot_ocr';
  if (input.verificationStatus === 'registro_clinico_verificado') return 'clinic_emr';
  if (input.fileName) return 'document_upload';
  return 'owner_entry';
}

export function extractRecordProvenance(rec: MedicalRecord): RecordProvenance {
  const verificationStatus = normalizeVerificationStatus({
    explicitStatus: rec.verificationStatus,
    notes: rec.notes,
    sample: rec.notes === '__sample__',
    addendaCount: rec.addendaCount,
  });
  const split = splitClinicAndProfessional(rec.clinicOrVet || '');
  return {
    recordId: rec.id,
    petId: rec.petId,
    clinicId: rec.clinicId || '',
    professionalId: rec.professionalId || split.professionalName || '',
    creatorUid: rec.creatorUid || rec.clinicOwnerId || rec.ownerId,
    sourceType: inferSourceType({
      explicitSourceType: rec.sourceType,
      notes: rec.notes,
      verificationStatus,
    }),
    createdAtIso:
      rec.createdAt && typeof rec.createdAt.toDate === 'function'
        ? rec.createdAt.toDate().toISOString()
        : `${rec.date || new Date().toISOString().slice(0, 10)}T00:00:00.000Z`,
    eventDate: rec.date,
    verificationStatus,
    verifiedByUid: rec.verifiedByUid,
    verifiedAtIso: rec.verifiedAtIso,
    documentRefs: rec.documentRefs || [],
    updatedAtIso:
      rec.updatedAt && typeof rec.updatedAt.toDate === 'function'
        ? rec.updatedAt.toDate().toISOString()
        : undefined,
  };
}

export function isHealthGrantActive(
  grant: Pick<HealthAccessGrant, 'status' | 'expiresAtIso'>,
  now = new Date()
): boolean {
  if (grant.status !== 'active') return false;
  if (!grant.expiresAtIso) return true;
  const expiryMs = Date.parse(grant.expiresAtIso);
  if (Number.isNaN(expiryMs)) return false;
  return expiryMs > now.getTime();
}

export interface UniversalIdCollision {
  field: 'microchip' | 'passportCode';
  value: string;
  conflictingPetIds: string[];
  conflictingPetNames: string[];
}

export function buildUniversalIdentity(params: {
  petId: string;
  passportCode?: string;
  microchip?: string;
  historicalIds?: string[];
  externalIds?: Pet['externalIds'];
  allPets?: Array<{ id: string; name: string; microchip?: string; passportCode?: string }>;
}): {
  identity: PetUniversalIdentity;
  collisions: UniversalIdCollision[];
} {
  const cleanMicrochip = (params.microchip || '').trim();
  const cleanPassport = (params.passportCode || '').trim();

  const identity: PetUniversalIdentity = {
    zoovioId: `ZV-PET-${params.petId}`,
    passportCode: cleanPassport || `ZV-${params.petId.slice(0, 8).toUpperCase()}`,
    microchip: cleanMicrochip,
    historicalIds: Array.from(new Set((params.historicalIds || []).filter(Boolean))),
    externalIds: params.externalIds || [],
  };

  const collisions: UniversalIdCollision[] = [];
  const others = (params.allPets || []).filter((p) => p.id !== params.petId);

  if (cleanMicrochip) {
    const matchingChip = others.filter(
      (p) => (p.microchip || '').trim().toLowerCase() === cleanMicrochip.toLowerCase()
    );
    if (matchingChip.length > 0) {
      collisions.push({
        field: 'microchip',
        value: cleanMicrochip,
        conflictingPetIds: matchingChip.map((m) => m.id),
        conflictingPetNames: matchingChip.map((m) => m.name),
      });
    }
  }

  if (cleanPassport) {
    const matchingPassport = others.filter(
      (p) => (p.passportCode || '').trim().toLowerCase() === cleanPassport.toLowerCase()
    );
    if (matchingPassport.length > 0) {
      collisions.push({
        field: 'passportCode',
        value: cleanPassport,
        conflictingPetIds: matchingPassport.map((m) => m.id),
        conflictingPetNames: matchingPassport.map((m) => m.name),
      });
    }
  }

  return { identity, collisions };
}

export interface DuplicateClinicalMatch {
  existingId: string;
  existingTitle: string;
  existingDate: string;
  reason: string;
}

export function detectDuplicateClinicalImport(
  candidate: {
    title: string;
    date: string;
    fileName?: string;
    category?: string;
  },
  existing: Array<{
    id: string;
    title: string;
    date: string;
    fileName?: string;
    typeLabel?: string;
    sample?: boolean;
  }>
): DuplicateClinicalMatch[] {
  const normTitle = candidate.title.trim().toLowerCase();
  const normFile = (candidate.fileName || '').trim().toLowerCase();
  const matches: DuplicateClinicalMatch[] = [];

  for (const item of existing) {
    if (item.sample) continue;
    const itemTitle = item.title.trim().toLowerCase();
    const itemFile = (item.fileName || '').trim().toLowerCase();

    if (normFile && itemFile && normFile === itemFile && item.date === candidate.date) {
      matches.push({
        existingId: item.id,
        existingTitle: item.title,
        existingDate: item.date,
        reason: 'Mismo nombre de archivo y misma fecha registrados.',
      });
      continue;
    }

    if (
      normTitle &&
      itemTitle &&
      item.date === candidate.date &&
      (itemTitle === normTitle || itemTitle.includes(normTitle) || normTitle.includes(itemTitle))
    ) {
      matches.push({
        existingId: item.id,
        existingTitle: item.title,
        existingDate: item.date,
        reason: 'Título clínico coincidente en la misma fecha.',
      });
    }
  }

  return matches;
}

function safeParseJson<T>(raw?: string): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export interface LongitudinalVaccineItem {
  id: string;
  sourceType: 'record' | 'document';
  title: string;
  targetAgent: string;
  applicationDate: string;
  nextDueDate: string;
  manufacturer: string;
  lotNumber: string;
  clinicName: string;
  professionalName: string;
  verificationStatus: CanonicalVerificationStatus;
  verificationLabel: string;
  hasDocument: boolean;
  fileName: string;
  fileDataUrl: string;
  status: string;
  daysUntilDue: number | null;
}

export interface LongitudinalMedicationItem {
  id: string;
  source: 'plan' | 'passport' | 'record';
  name: string;
  activeIngredient: string;
  presentation: string;
  concentration: string;
  dosage: string;
  frequencyLabel: string;
  route: string;
  durationLabel: string;
  prescribedBy: string;
  status: string;
  verificationStatus: CanonicalVerificationStatus;
  compliancePercent: number | null;
  ownerLoggedTodayCount: number;
  vetLoggedTodayCount: number;
}

export interface LongitudinalDocumentItem {
  id: string;
  title: string;
  docType: PetDocument['docType'];
  availability: PetDocument['availability'];
  date: string;
  clinicSource: string;
  fileName: string;
  mimeType: string;
  fileDataUrl: string;
  notes: string;
  verificationStatus: CanonicalVerificationStatus;
  verificationLabel: string;
  version: number;
  supersedesDocumentId?: string;
  linkedRecordId?: string;
}

export interface SanitarySummaryCore {
  petId: string;
  petName: string;
  species: PetSpecies;
  breed: string;
  sex: string;
  birthDate: string;
  latestWeightKg: number | null;
  weightDeltaKg: number | null;
  microchip: string;
  passportCode: string;
  zoovioId: string;
  allergiesStatus: AllergyConfirmationStatus;
  allergiesHeadline: string;
  activeConditionsCount: number;
  activeTreatmentsCount: number;
  vaccinesCount: number;
  verifiedVaccinesCount: number;
  lastConsultationDate: string;
  lastConsultationTitle: string;
  pendingExamOrControlCount: number;
  upcomingVaccineAlertsCount: number;
  overdueVaccineCount: number;
  authorizedClinicsCount: number;
  lastUpdatedIso: string;
}

export interface ZoovioHealthProfile {
  universalIdentity: PetUniversalIdentity;
  idCollisions: UniversalIdCollision[];
  sanitarySummary: SanitarySummaryCore;
  allergiesState: {
    status: AllergyConfirmationStatus;
    isUnknown: boolean;
    statusLabel: string;
    items: StructuredAllergy[];
  };
  diseases: StructuredDisease[];
  vaccines: LongitudinalVaccineItem[];
  vaccineAlerts: UpcomingVaccineAlertItem[];
  dewormings: MedicalRecord[];
  medications: LongitudinalMedicationItem[];
  consultations: MedicalRecord[];
  examsAndLabs: Array<{
    id: string;
    sourceType: 'record' | 'document';
    title: string;
    date: string;
    clinicName: string;
    professionalName: string;
    status: string;
    notes: string;
    verificationStatus: CanonicalVerificationStatus;
    verificationLabel: string;
    fileName?: string;
    fileDataUrl?: string;
  }>;
  procedures: StructuredProcedure[];
  hospitalizations: StructuredHospitalization[];
  documents: LongitudinalDocumentItem[];
  weightPoints: Array<{ date: string; weightKg: number; label: string; source: string }>;
  clinicsInvolved: Array<{ clinicName: string; professionals: string[]; recordCount: number }>;
  addendaByRecordId: Record<string, ClinicalAddendum[]>;
  accessControl: {
    activeGrants: HealthAccessGrant[];
    inactiveGrants: HealthAccessGrant[];
    pendingRequests: HealthAccessRequest[];
    requestHistory: HealthAccessRequest[];
  };
  auditTrail: HealthAuditEvent[];
}

export function buildLongitudinalHealthProfile(params: {
  pet: {
    id: string;
    ownerId?: string;
    name: string;
    species: PetSpecies;
    breed?: string;
    sex?: string;
    birthDate?: string;
    weightKg?: number;
    microchip?: string;
    neutered?: boolean;
    notes?: string;
    historicalIds?: string[];
    externalIds?: Pet['externalIds'];
  };
  passport?: Partial<PetPassport> | null;
  records: MedicalRecord[];
  documents: PetDocument[];
  medicationPlans: MedicationPlan[];
  doseLogs: MedicationDoseLog[];
  ownerAdherenceLogs?: OwnerMedicationAdherenceLog[];
  addenda?: ClinicalAddendum[];
  appointments?: Appointment[];
  grants?: HealthAccessGrant[];
  accessRequests?: HealthAccessRequest[];
  auditEvents?: HealthAuditEvent[];
  allPetsForCollisionCheck?: Array<{ id: string; name: string; microchip?: string; passportCode?: string }>;
  now?: Date;
}): ZoovioHealthProfile {
  const now = params.now || new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const realRecords = params.records.filter((r) => r.notes !== '__sample__');
  const realDocs = params.documents.filter((d) => d.notes !== '__sample__');

  // 1. Addenda indexed by recordId
  const addendaByRecordId: Record<string, ClinicalAddendum[]> = {};
  for (const add of params.addenda || []) {
    if (add.petId !== params.pet.id) continue;
    if (!addendaByRecordId[add.recordId]) addendaByRecordId[add.recordId] = [];
    addendaByRecordId[add.recordId].push(add);
  }
  for (const recId of Object.keys(addendaByRecordId)) {
    addendaByRecordId[recId].sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  }

  // 2. Universal ID & Anti-collision check
  const { identity: universalIdentity, collisions: idCollisions } = buildUniversalIdentity({
    petId: params.pet.id,
    passportCode: params.passport?.passportCode,
    microchip: params.pet.microchip,
    historicalIds: params.pet.historicalIds,
    externalIds: params.pet.externalIds,
    allPets: params.allPetsForCollisionCheck,
  });

  // 3. Allergies (CRITICAL: empty list NEVER equals confirmed "no allergies")
  const allergyItems: StructuredAllergy[] = [];
  const seenAllergyLabels = new Set<string>();

  for (const rec of realRecords) {
    if (rec.category !== 'alergia') continue;
    const extra = safeParseJson<Partial<StructuredAllergy>>(rec.structuredPayloadJson);
    const verificationStatus = normalizeVerificationStatus({
      explicitStatus: rec.verificationStatus,
      notes: rec.notes,
      addendaCount: addendaByRecordId[rec.id]?.length ?? rec.addendaCount,
    });
    const isVet = isClinicVerifiedStatus(verificationStatus);
    const split = splitClinicAndProfessional(rec.clinicOrVet || '');
    const substance = extra?.substance || rec.title;
    seenAllergyLabels.add(substance.trim().toLowerCase());

    allergyItems.push({
      id: rec.id,
      substance,
      allergyType: extra?.allergyType || 'otra',
      reaction: extra?.reaction || rec.notes.replace('[Emitido por veterinaria]', '').trim() || 'Reacción reportada',
      severity: extra?.severity || (isVet ? 'moderada' : 'no_especificada'),
      recordedByRole: isVet ? 'vet' : 'owner',
      recordedDate: rec.date,
      professionalName: extra?.professionalName || split.professionalName,
      clinicName: extra?.clinicName || split.clinicName,
      confirmationStatus:
        extra?.confirmationStatus || (isVet ? 'confirmada' : 'aportada_propietario'),
      observations: extra?.observations || rec.severityOrDose || '',
      verificationStatus,
      documentRefs: rec.documentRefs || [],
    });
  }

  for (const idxAllergy of (params.passport?.allergies || []).map((a, i) => ({
    label: a.trim(),
    index: i,
  }))) {
    if (!idxAllergy.label) continue;
    if (seenAllergyLabels.has(idxAllergy.label.toLowerCase())) continue;
    allergyItems.push({
      id: `pass_allergy_${idxAllergy.index}`,
      substance: idxAllergy.label,
      allergyType: 'otra',
      reaction: 'Registrada en pasaporte clínico',
      severity: 'no_especificada',
      recordedByRole: 'owner',
      recordedDate: params.passport?.updatedAtIso?.slice(0, 10) || todayIso,
      professionalName: '',
      clinicName: params.passport?.habitualClinicName || '',
      confirmationStatus: 'aportada_propietario',
      observations: 'Declaración en pasaporte sanitario; requiere validación médica si aplica.',
      verificationStatus: 'aportado_propietario',
    });
  }

  let allergiesStatus: AllergyConfirmationStatus = 'desconocida';
  let allergiesHeadline = 'Estado alérgico no registrado / desconocido';
  if (allergyItems.length > 0) {
    const hasConfirmed = allergyItems.some((a) => a.confirmationStatus === 'confirmada');
    const hasSuspect = allergyItems.some((a) => a.confirmationStatus === 'sospecha');
    allergiesStatus = hasConfirmed
      ? 'confirmada'
      : hasSuspect
      ? 'sospecha'
      : 'aportada_propietario';
    allergiesHeadline = `${allergyItems.length} ${
      allergyItems.length === 1 ? 'alergia registrada' : 'alergias registradas'
    }`;
  } else if (params.passport?.noKnownAllergies === true) {
    allergiesStatus = 'sin_alergias_conocidas';
    allergiesHeadline = 'Sin alergias conocidas (declarado)';
  }

  // 4. Structured Diseases & Chronic Conditions
  const diseases: StructuredDisease[] = [];
  const seenDiseases = new Set<string>();
  for (const rec of realRecords) {
    if (rec.category !== 'diagnostico') continue;
    const extra = safeParseJson<Partial<StructuredDisease>>(rec.structuredPayloadJson);
    const verificationStatus = normalizeVerificationStatus({
      explicitStatus: rec.verificationStatus,
      notes: rec.notes,
      addendaCount: addendaByRecordId[rec.id]?.length ?? rec.addendaCount,
    });
    const isVet = isClinicVerifiedStatus(verificationStatus);
    const split = splitClinicAndProfessional(rec.clinicOrVet || '');
    const name = extra?.name || rec.title;
    seenDiseases.add(name.trim().toLowerCase());
    diseases.push({
      id: rec.id,
      name,
      category: extra?.category || 'diagnostico',
      certainty: extra?.certainty || (isVet ? 'confirmado' : 'presuntivo'),
      diagnosisDate: rec.date,
      clinicalStatus:
        extra?.clinicalStatus ||
        (rec.status === 'completado' ? 'resuelta' : rec.status === 'critico' ? 'activa' : 'controlada'),
      followUpPlan:
        extra?.followUpPlan ||
        (rec.nextDueDate ? `Próximo seguimiento: ${rec.nextDueDate}` : rec.notes.replace('[Emitido por veterinaria]', '').trim()),
      professionalName: split.professionalName,
      clinicName: split.clinicName,
      verificationStatus,
      documentRefs: rec.documentRefs,
    });
  }
  for (const cond of params.passport?.chronicConditions || []) {
    const clean = cond.trim();
    if (!clean || seenDiseases.has(clean.toLowerCase())) continue;
    diseases.push({
      id: `pass_cond_${clean.toLowerCase().replace(/\s+/g, '_')}`,
      name: clean,
      category: 'cronica',
      certainty: 'presuntivo',
      diagnosisDate: params.passport?.updatedAtIso?.slice(0, 10) || '',
      clinicalStatus: 'controlada',
      followUpPlan: 'Condición crónica declarada en pasaporte sanitario.',
      professionalName: '',
      clinicName: params.passport?.habitualClinicName || '',
      verificationStatus: 'aportado_propietario',
    });
  }

  // 5. Vaccines unified across records + carne_vacunas documents
  const vaccines: LongitudinalVaccineItem[] = [];
  for (const rec of realRecords) {
    if (rec.category !== 'vacuna') continue;
    const extra = safeParseJson<{ targetAgent?: string; manufacturer?: string; lotNumber?: string }>(
      rec.structuredPayloadJson
    );
    const verificationStatus = normalizeVerificationStatus({
      explicitStatus: rec.verificationStatus,
      notes: rec.notes,
      addendaCount: addendaByRecordId[rec.id]?.length ?? rec.addendaCount,
    });
    const split = splitClinicAndProfessional(rec.clinicOrVet || '');
    const daysUntilDue = rec.nextDueDate ? getDaysUntilLocalDate(rec.nextDueDate, now) : null;
    vaccines.push({
      id: rec.id,
      sourceType: 'record',
      title: rec.title,
      targetAgent: extra?.targetAgent || rec.title,
      applicationDate: rec.date,
      nextDueDate: rec.nextDueDate || '',
      manufacturer: extra?.manufacturer || '',
      lotNumber: extra?.lotNumber || rec.severityOrDose || '',
      clinicName: split.clinicName,
      professionalName: split.professionalName,
      verificationStatus,
      verificationLabel: CANONICAL_VERIFICATION_META[verificationStatus].label,
      hasDocument: Boolean(rec.documentRefs && rec.documentRefs.length > 0),
      fileName: '',
      fileDataUrl: '',
      status: rec.status,
      daysUntilDue,
    });
  }
  for (const docItem of realDocs) {
    if (docItem.docType !== 'carne_vacunas') continue;
    const verificationStatus = normalizeVerificationStatus({
      explicitStatus: docItem.verificationStatus,
      notes: docItem.notes,
      fileName: docItem.fileName,
    });
    const split = splitClinicAndProfessional(docItem.clinicSource || '');
    const nextDue = extractNextVaccineDueDateFromNotes(docItem.notes);
    const daysUntilDue = nextDue ? getDaysUntilLocalDate(nextDue, now) : null;
    vaccines.push({
      id: docItem.id,
      sourceType: 'document',
      title: docItem.title,
      targetAgent: docItem.title,
      applicationDate: docItem.date,
      nextDueDate: nextDue,
      manufacturer: '',
      lotNumber: '',
      clinicName: split.clinicName,
      professionalName: split.professionalName,
      verificationStatus,
      verificationLabel: CANONICAL_VERIFICATION_META[verificationStatus].label,
      hasDocument: Boolean(docItem.fileDataUrl || docItem.fileName),
      fileName: docItem.fileName,
      fileDataUrl: docItem.fileDataUrl,
      status: docItem.availability === 'disponible' ? 'vigente' : 'pendiente',
      daysUntilDue,
    });
  }
  vaccines.sort((a, b) => b.applicationDate.localeCompare(a.applicationDate));

  const vaccineAlerts = evaluateUpcomingVaccines(
    [
      {
        id: params.pet.id,
        ownerId: params.pet.ownerId || '',
        name: params.pet.name,
        species: params.pet.species,
        breed: params.pet.breed || '',
        birthDate: params.pet.birthDate || '',
        weightKg: params.pet.weightKg || 0,
        sex: (params.pet.sex === 'Macho' ? 'Macho' : 'Hembra'),
        microchip: params.pet.microchip || '',
        neutered: Boolean(params.pet.neutered),
        photoUrl: '',
        emergencyContact: '',
        notes: params.pet.notes || '',
      } as Pet,
    ],
    { [params.pet.id]: realRecords },
    30,
    now,
    { [params.pet.id]: realDocs }
  );

  // 6. Dewormings
  const dewormings = realRecords
    .filter((r) => r.category === 'desparasitacion')
    .sort((a, b) => b.date.localeCompare(a.date));

  // 7. Medications (unified MedicationPlans + permanent meds + medicamento records + owner adherence)
  const petPlans = params.medicationPlans.filter((p) => p.petId === params.pet.id);
  const medications: LongitudinalMedicationItem[] = [];
  for (const plan of petPlans) {
    const planVetLogs = params.doseLogs.filter((l) => l.planId === plan.id);
    const planOwnerLogs = (params.ownerAdherenceLogs || []).filter(
      (l) => l.planId === plan.id && l.takenByOwnerReport
    );
    const compliance = computeMedicationCompliance(plan, planVetLogs);
    const ownerToday = planOwnerLogs.filter((l) => l.doseDate === todayIso).length;
    const vetToday = planVetLogs.filter((l) => l.doseDate === todayIso && l.taken).length;
    medications.push({
      id: plan.id,
      source: 'plan',
      name: plan.medicationName,
      activeIngredient: plan.medicationMeta?.activeIngredient || '',
      presentation: plan.medicationMeta?.presentation || '',
      concentration: plan.medicationMeta?.concentration || '',
      dosage: plan.dosage,
      frequencyLabel:
        plan.dailyTimes.length > 0
          ? `${plan.timesPerDay}/día (${plan.dailyTimes.join(', ')})`
          : `${plan.timesPerDay}/día`,
      route: plan.medicationMeta?.route || 'Oral / según indicación',
      durationLabel: `${plan.durationDays} días (desde ${plan.startDate})`,
      prescribedBy: plan.prescribedBy || 'Clínica veterinaria',
      status: plan.status,
      verificationStatus: 'registro_clinico_verificado',
      compliancePercent: compliance.adherencePct,
      ownerLoggedTodayCount: ownerToday,
      vetLoggedTodayCount: vetToday,
    });
  }
  for (const perm of params.passport?.permanentMedications || []) {
    const clean = perm.trim();
    if (!clean) continue;
    if (medications.some((m) => m.name.toLowerCase() === clean.toLowerCase())) continue;
    medications.push({
      id: `pass_med_${clean.toLowerCase().replace(/\s+/g, '_')}`,
      source: 'passport',
      name: clean,
      activeIngredient: '',
      presentation: '',
      concentration: '',
      dosage: 'Uso permanente',
      frequencyLabel: 'Según indicación médica',
      route: 'No especificada',
      durationLabel: 'Continuo',
      prescribedBy: params.passport?.habitualClinicName || 'Pasaporte clínico',
      status: 'activo',
      verificationStatus: 'aportado_propietario',
      compliancePercent: null,
      ownerLoggedTodayCount: 0,
      vetLoggedTodayCount: 0,
    });
  }
  for (const rec of realRecords) {
    if (rec.category !== 'medicamento' && rec.category !== 'tratamiento') continue;
    if (medications.some((m) => m.name.toLowerCase() === rec.title.toLowerCase())) continue;
    const verificationStatus = normalizeVerificationStatus({
      explicitStatus: rec.verificationStatus,
      notes: rec.notes,
      addendaCount: addendaByRecordId[rec.id]?.length ?? rec.addendaCount,
    });
    medications.push({
      id: rec.id,
      source: 'record',
      name: rec.title,
      activeIngredient: '',
      presentation: '',
      concentration: '',
      dosage: rec.severityOrDose || 'Según fórmula',
      frequencyLabel: rec.nextDueDate ? `Control: ${rec.nextDueDate}` : 'Puntual',
      route: 'No especificada',
      durationLabel: rec.date,
      prescribedBy: rec.clinicOrVet || 'Registro histórico',
      status: rec.status === 'completado' ? 'completado' : 'activo',
      verificationStatus,
      compliancePercent: null,
      ownerLoggedTodayCount: 0,
      vetLoggedTodayCount: 0,
    });
  }

  // 8. Consultations
  const consultations = realRecords
    .filter((r) => r.category === 'consulta' || r.category === 'control')
    .sort((a, b) => b.date.localeCompare(a.date));

  // 9. Exams & Laboratory
  const examsAndLabs: ZoovioHealthProfile['examsAndLabs'] = [];
  for (const rec of realRecords) {
    if (rec.category !== 'examen' && rec.category !== 'resultado') continue;
    const verificationStatus = normalizeVerificationStatus({
      explicitStatus: rec.verificationStatus,
      notes: rec.notes,
      addendaCount: addendaByRecordId[rec.id]?.length ?? rec.addendaCount,
    });
    const split = splitClinicAndProfessional(rec.clinicOrVet || '');
    examsAndLabs.push({
      id: rec.id,
      sourceType: 'record',
      title: rec.title,
      date: rec.date,
      clinicName: split.clinicName,
      professionalName: split.professionalName,
      status: rec.status,
      notes: rec.notes.replace('[Emitido por veterinaria]', '').trim(),
      verificationStatus,
      verificationLabel: CANONICAL_VERIFICATION_META[verificationStatus].label,
    });
  }
  for (const docItem of realDocs) {
    if (docItem.docType !== 'laboratorio') continue;
    const verificationStatus = normalizeVerificationStatus({
      explicitStatus: docItem.verificationStatus,
      notes: docItem.notes,
      fileName: docItem.fileName,
    });
    const split = splitClinicAndProfessional(docItem.clinicSource || '');
    examsAndLabs.push({
      id: docItem.id,
      sourceType: 'document',
      title: docItem.title,
      date: docItem.date,
      clinicName: split.clinicName,
      professionalName: split.professionalName,
      status: docItem.availability,
      notes: docItem.notes,
      verificationStatus,
      verificationLabel: CANONICAL_VERIFICATION_META[verificationStatus].label,
      fileName: docItem.fileName,
      fileDataUrl: docItem.fileDataUrl,
    });
  }
  examsAndLabs.sort((a, b) => b.date.localeCompare(a.date));

  // 10. Procedures & Surgeries
  const procedures: StructuredProcedure[] = realRecords
    .filter((r) => r.category === 'cirugia' || r.category === 'procedimiento')
    .map((rec) => {
      const extra = safeParseJson<Partial<StructuredProcedure>>(rec.structuredPayloadJson);
      const verificationStatus = normalizeVerificationStatus({
        explicitStatus: rec.verificationStatus,
        notes: rec.notes,
        addendaCount: addendaByRecordId[rec.id]?.length ?? rec.addendaCount,
      });
      const split = splitClinicAndProfessional(rec.clinicOrVet || '');
      return {
        id: rec.id,
        procedureType: extra?.procedureType || (rec.category === 'cirugia' ? 'cirugia' : 'procedimiento'),
        title: rec.title,
        date: rec.date,
        reason: extra?.reason || rec.severityOrDose || 'Indicación clínica',
        professionalName: extra?.professionalName || split.professionalName,
        facilityName: extra?.facilityName || split.clinicName,
        outcome: extra?.outcome || (rec.status === 'completado' ? 'Finalizado' : rec.status),
        clinicalNotes: extra?.clinicalNotes || rec.notes.replace('[Emitido por veterinaria]', '').trim(),
        followUpDate: extra?.followUpDate || rec.nextDueDate || '',
        linkedConsultId: extra?.linkedConsultId,
        linkedTreatmentId: extra?.linkedTreatmentId,
        documentRefs: rec.documentRefs || [],
        verificationStatus,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  // 11. Hospitalizations
  const hospitalizations: StructuredHospitalization[] = realRecords
    .filter((r) => r.category === 'hospitalizacion')
    .map((rec) => {
      const extra = safeParseJson<Partial<StructuredHospitalization>>(rec.structuredPayloadJson);
      const verificationStatus = normalizeVerificationStatus({
        explicitStatus: rec.verificationStatus,
        notes: rec.notes,
        addendaCount: addendaByRecordId[rec.id]?.length ?? rec.addendaCount,
      });
      const split = splitClinicAndProfessional(rec.clinicOrVet || '');
      return {
        id: rec.id,
        admissionDate: extra?.admissionDate || rec.date,
        dischargeDate: extra?.dischargeDate || '',
        reason: extra?.reason || rec.title,
        diagnosis: extra?.diagnosis || rec.severityOrDose || '',
        facilityName: extra?.facilityName || split.clinicName,
        professionalName: extra?.professionalName || split.professionalName,
        clinicalEvolutions:
          extra?.clinicalEvolutions ||
          (rec.notes ? [rec.notes.replace('[Emitido por veterinaria]', '').trim()] : []),
        linkedTreatmentSummary: extra?.linkedTreatmentSummary || '',
        dischargeRecommendations: extra?.dischargeRecommendations || '',
        postDischargeFollowUpDate: extra?.postDischargeFollowUpDate || rec.nextDueDate || '',
        status:
          extra?.status ||
          (rec.status === 'completado' ? 'alta_clinica' : 'hospitalizado'),
        documentRefs: rec.documentRefs || [],
        verificationStatus,
      };
    })
    .sort((a, b) => b.admissionDate.localeCompare(a.admissionDate));

  // 12. Documents repository
  const documents: LongitudinalDocumentItem[] = realDocs
    .map((docItem) => {
      const verificationStatus = normalizeVerificationStatus({
        explicitStatus: docItem.verificationStatus,
        notes: docItem.notes,
        fileName: docItem.fileName,
      });
      return {
        id: docItem.id,
        title: docItem.title,
        docType: docItem.docType,
        availability: docItem.availability,
        date: docItem.date,
        clinicSource: docItem.clinicSource,
        fileName: docItem.fileName,
        mimeType: docItem.mimeType,
        fileDataUrl: docItem.fileDataUrl,
        notes: docItem.notes,
        verificationStatus,
        verificationLabel: CANONICAL_VERIFICATION_META[verificationStatus].label,
        version: docItem.documentVersion || 1,
        supersedesDocumentId: docItem.supersedesDocumentId,
        linkedRecordId: docItem.linkedRecordId,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  // 13. Weight points (extracted cleanly from pet base weight + weighted records)
  const weightPoints: Array<{ date: string; weightKg: number; label: string; source: string }> = [];
  for (const rec of realRecords) {
    const match = /(\d+(?:[.,]\d+)?)\s*kg/i.exec(`${rec.severityOrDose || ''} ${rec.notes || ''}`);
    if (match) {
      const parsed = Number(match[1].replace(',', '.'));
      if (Number.isFinite(parsed) && parsed > 0) {
        weightPoints.push({
          date: rec.date,
          weightKg: Math.round(parsed * 100) / 100,
          label: rec.title,
          source: rec.clinicOrVet || 'Registro',
        });
      }
    }
  }
  weightPoints.sort((a, b) => a.date.localeCompare(b.date));
  const latestWeightKg =
    weightPoints.length > 0
      ? weightPoints[weightPoints.length - 1].weightKg
      : typeof params.pet.weightKg === 'number' &&
        params.pet.weightKg > 0 &&
        params.pet.notes !== '__no_weight__'
      ? params.pet.weightKg
      : null;
  const weightDeltaKg =
    weightPoints.length >= 2
      ? Math.round(
          (weightPoints[weightPoints.length - 1].weightKg - weightPoints[0].weightKg) * 100
        ) / 100
      : null;

  // 14. Clinics involved consolidation
  const clinicMap = new Map<string, { professionals: Set<string>; count: number }>();
  const addClinicContribution = (rawClinic: string) => {
    const { clinicName, professionalName } = splitClinicAndProfessional(rawClinic);
    const label = clinicName || professionalName || 'Registro directo';
    if (!clinicMap.has(label)) {
      clinicMap.set(label, { professionals: new Set(), count: 0 });
    }
    const bucket = clinicMap.get(label)!;
    bucket.count += 1;
    if (professionalName) bucket.professionals.add(professionalName);
  };
  for (const r of realRecords) addClinicContribution(r.clinicOrVet || '');
  for (const d of realDocs) addClinicContribution(d.clinicSource || '');

  const clinicsInvolved = Array.from(clinicMap.entries())
    .map(([clinicName, bucket]) => ({
      clinicName,
      professionals: Array.from(bucket.professionals),
      recordCount: bucket.count,
    }))
    .sort((a, b) => b.recordCount - a.recordCount);

  // 15. Access Control & Grants
  const petGrants = (params.grants || []).filter((g) => g.petId === params.pet.id);
  const activeGrants = petGrants.filter((g) => isHealthGrantActive(g, now));
  const inactiveGrants = petGrants.filter((g) => !isHealthGrantActive(g, now));
  const petRequests = (params.accessRequests || []).filter((r) => r.petId === params.pet.id);
  const pendingRequests = petRequests.filter((r) => r.status === 'pending');
  const requestHistory = petRequests.filter((r) => r.status !== 'pending');

  const auditTrail = (params.auditEvents || [])
    .filter((evt) => evt.petId === params.pet.id)
    .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));

  const overdueVaccineCount = vaccineAlerts.filter((a) => a.daysRemaining < 0).length;
  const upcomingVaccineAlertsCount = vaccineAlerts.filter((a) => a.daysRemaining >= 0).length;
  const lastConsult = consultations[0];
  const pendingExamOrControlCount =
    examsAndLabs.filter((e) => e.status === 'pendiente' || e.status === 'pendiente_solicitar' || e.status === 'pendiente_recibir').length +
    realRecords.filter((r) => r.status === 'pendiente' && r.category !== 'vacuna').length;

  const sanitarySummary: SanitarySummaryCore = {
    petId: params.pet.id,
    petName: params.pet.name,
    species: params.pet.species,
    breed: params.pet.breed || 'No especificada',
    sex: params.pet.sex || 'No especificado',
    birthDate: params.pet.birthDate || 'Sin fecha',
    latestWeightKg,
    weightDeltaKg,
    microchip: universalIdentity.microchip,
    passportCode: universalIdentity.passportCode,
    zoovioId: universalIdentity.zoovioId,
    allergiesStatus,
    allergiesHeadline,
    activeConditionsCount: diseases.filter((d) => d.clinicalStatus !== 'resuelta').length,
    activeTreatmentsCount: medications.filter((m) => m.status === 'activo').length,
    vaccinesCount: vaccines.length,
    verifiedVaccinesCount: vaccines.filter((v) => isClinicVerifiedStatus(v.verificationStatus)).length,
    lastConsultationDate: lastConsult?.date || '',
    lastConsultationTitle: lastConsult?.title || '',
    pendingExamOrControlCount,
    upcomingVaccineAlertsCount,
    overdueVaccineCount,
    authorizedClinicsCount: activeGrants.length,
    lastUpdatedIso: params.passport?.updatedAtIso || todayIso,
  };

  return {
    universalIdentity,
    idCollisions,
    sanitarySummary,
    allergiesState: {
      status: allergiesStatus,
      isUnknown: allergiesStatus === 'desconocida',
      statusLabel: allergiesHeadline,
      items: allergyItems,
    },
    diseases,
    vaccines,
    vaccineAlerts,
    dewormings,
    medications,
    consultations,
    examsAndLabs,
    procedures,
    hospitalizations,
    documents,
    weightPoints,
    clinicsInvolved,
    addendaByRecordId,
    accessControl: {
      activeGrants,
      inactiveGrants,
      pendingRequests,
      requestHistory,
    },
    auditTrail,
  };
}
