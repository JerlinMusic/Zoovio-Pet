import type { Timestamp } from 'firebase/firestore';

export type PortalMode = 'owner' | 'vet' | 'store';
export type ChatRole = 'owner' | 'vet';

export type PetSpecies = 'Perro' | 'Gato' | 'Conejo' | 'Otro';
export type PetSex = 'Hembra' | 'Macho' | 'No especificado';

export type RecordCategory =
  | 'vacuna'
  | 'desparasitacion'
  | 'alergia'
  | 'medicamento'
  | 'tratamiento'
  | 'consulta'
  | 'diagnostico'
  | 'examen'
  | 'resultado'
  | 'cirugia'
  | 'hospitalizacion'
  | 'control'
  | 'procedimiento';

export type RecordStatus = 'vigente' | 'pendiente' | 'completado' | 'critico';

export type DocumentType =
  | 'carne_vacunas'
  | 'formula'
  | 'laboratorio'
  | 'resumen_atencion'
  | 'otro';

export type DocumentAvailability =
  | 'disponible'
  | 'pendiente_solicitar'
  | 'pendiente_recibir';

export type PacketStatus = 'activo' | 'revisado' | 'archivado';

export type AppointmentStatus =
  | 'solicitada'
  | 'confirmada'
  | 'reprogramada'
  | 'cancelada'
  | 'completada';

export type PassportAccessLevel = 'publico_limitado' | 'cuidador' | 'veterinario';

export type AuditActionType =
  | 'crear_mascota'
  | 'actualizar_perfil'
  | 'actualizar_pasaporte'
  | 'crear_enlace_qr'
  | 'revocar_enlace_qr'
  | 'exportar_resumen'
  | 'registro_clinico'
  | 'verificar_registro'
  | 'agregar_adenda'
  | 'otorgar_acceso_clinica'
  | 'revocar_acceso_clinica'
  | 'solicitar_acceso_clinica'
  | 'responder_solicitud_acceso'
  | 'transferir_expediente'
  | 'registrar_adherencia_tutor'
  | 'exportar_interoperabilidad'
  | 'solicitar_correccion_id'
  | 'solicitud_correccion_id'
  | 'gestionar_colaborador'
  | 'reportar_mascota_extraviada'
  | 'reportar_extraviada'
  | 'cerrar_extraviada'
  | 'registrar_bienestar_propietario'
  | 'actualizar_privacidad'
  | 'finalizar_consulta_vet'
  | 'registrar_triaje_vet'
  | 'emitir_prescripcion_vet'
  | 'registrar_orden_lab_vet'
  | 'registrar_estudio_imagen_vet'
  | 'admision_hospitalizacion_vet'
  | 'administrar_kardex_vet'
  | 'alta_hospitalizacion_vet'
  | 'registrar_cirugia_vet'
  | 'guardar_odontograma_vet'
  | 'emitir_consentimiento_vet'
  | 'emitir_certificado_vet'
  | 'gestionar_equipo_vet'
  | 'exportar_reporte_vet'
  | 'crear_paciente_provisional_vet'
  | 'vincular_paciente_provisional_vet'
  | 'rectificar_prescripcion_vet';

export type CanonicalVerificationStatus =
  | 'registro_clinico_verificado'
  | 'aportado_propietario'
  | 'documento_importado'
  | 'ocr_pendiente_revision'
  | 'pendiente_confirmacion'
  | 'corregido_adenda'
  | 'ejemplo_prueba';

export type VerificationStatus =
  | CanonicalVerificationStatus
  // Legacy aliases kept for read-compatibility with existing data & tests
  | 'emitido_profesional'
  | 'importado_documento'
  | 'pendiente_validacion';

export type ClinicalSourceType =
  | 'clinic_emr'
  | 'owner_entry'
  | 'document_upload'
  | 'petbot_ocr'
  | 'clinical_addendum'
  | 'system_seed';

export type AllergyConfirmationStatus =
  | 'confirmada'
  | 'sospecha'
  | 'aportada_propietario'
  | 'desconocida'
  | 'sin_alergias_conocidas';

export type AllergySeverity = 'leve' | 'moderada' | 'severa' | 'no_especificada';

export type HealthGrantScope = 'read' | 'clinical_write';

export type HealthAccessCategory =
  | 'resumen_sanitario'
  | 'consultas'
  | 'vacunas'
  | 'alergias_antecedentes'
  | 'tratamientos_medicamentos'
  | 'examenes_laboratorio'
  | 'procedimientos_hospitalizaciones'
  | 'peso_biometria'
  | 'documentos';

export interface StructuredAllergy {
  id: string;
  substance: string;
  allergyType: 'alimentaria' | 'farmacologica' | 'ambiental' | 'contacto' | 'otra';
  reaction: string;
  severity: AllergySeverity;
  recordedByRole: 'vet' | 'owner';
  recordedDate: string;
  professionalName: string;
  clinicName: string;
  confirmationStatus: AllergyConfirmationStatus;
  observations: string;
  verificationStatus: CanonicalVerificationStatus;
  documentRefs?: string[];
}

export interface StructuredDisease {
  id: string;
  name: string;
  category: 'diagnostico' | 'cronica' | 'antecedente';
  certainty: 'confirmado' | 'presuntivo';
  diagnosisDate: string;
  clinicalStatus: 'activa' | 'controlada' | 'resuelta' | 'en_estudio';
  followUpPlan: string;
  professionalName: string;
  clinicName: string;
  verificationStatus: CanonicalVerificationStatus;
  documentRefs?: string[];
}

export interface StructuredProcedure {
  id: string;
  procedureType: 'cirugia' | 'procedimiento' | 'odontologia' | 'curacion' | 'otro';
  title: string;
  date: string;
  reason: string;
  professionalName: string;
  facilityName: string;
  outcome: string;
  clinicalNotes: string;
  followUpDate: string;
  linkedConsultId?: string;
  linkedTreatmentId?: string;
  documentRefs?: string[];
  verificationStatus: CanonicalVerificationStatus;
}

export interface StructuredHospitalization {
  id: string;
  admissionDate: string;
  dischargeDate: string;
  reason: string;
  diagnosis: string;
  facilityName: string;
  professionalName: string;
  clinicalEvolutions: string[];
  linkedTreatmentSummary: string;
  dischargeRecommendations: string;
  postDischargeFollowUpDate: string;
  status: 'hospitalizado' | 'alta_clinica' | 'seguimiento';
  documentRefs?: string[];
  verificationStatus: CanonicalVerificationStatus;
}

export interface StructuredMedicationMeta {
  activeIngredient?: string;
  presentation?: string;
  concentration?: string;
  route?: string;
}

export interface ExternalPetIdentifier {
  systemName: string;
  code: string;
  issuedByClinicId?: string;
  verifiedAtIso?: string;
}

export interface PetUniversalIdentity {
  zoovioId: string;
  passportCode: string;
  microchip: string;
  historicalIds: string[];
  externalIds: ExternalPetIdentifier[];
}

export interface RecordProvenance {
  recordId: string;
  petId: string;
  clinicId: string;
  professionalId: string;
  creatorUid: string;
  sourceType: ClinicalSourceType;
  createdAtIso: string;
  eventDate: string;
  verificationStatus: CanonicalVerificationStatus;
  verifiedByUid?: string;
  verifiedAtIso?: string;
  documentRefs: string[];
  updatedAtIso?: string;
}

export interface ClinicalAddendum {
  id: string;
  petId: string;
  recordId: string;
  ownerId: string;
  clinicId: string;
  clinicOwnerId: string;
  clinicName: string;
  professionalName: string;
  authorUid: string;
  correctionReason: string;
  previousSnapshot: {
    title: string;
    date: string;
    category: RecordCategory;
    severityOrDose: string;
    nextDueDate: string;
    status: RecordStatus;
    notes: string;
  };
  newSnapshot: {
    title: string;
    date: string;
    category: RecordCategory;
    severityOrDose: string;
    nextDueDate: string;
    status: RecordStatus;
    notes: string;
  };
  parentVersionId: string;
  createdAtIso: string;
  createdAt?: Timestamp;
}

export interface HealthAccessGrant {
  id: string; // deterministic: `${petId}_${granteeClinicOwnerUid}`
  petId: string;
  petName: string;
  ownerId: string;
  ownerName: string;
  granteeClinicId: string;
  granteeClinicName: string;
  granteeClinicOwnerUid: string;
  scope: HealthGrantScope;
  allowedCategories: HealthAccessCategory[];
  status: 'active' | 'revoked';
  purpose: string;
  expiresAtIso: string;
  expiresAt?: Timestamp;
  revokedAtIso?: string;
  revokedReason?: string;
  createdAtIso?: string;
  updatedAtIso?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface HealthAccessRequest {
  id: string;
  petId: string;
  petName: string;
  ownerId: string;
  requesterClinicId: string;
  requesterClinicName: string;
  requesterClinicOwnerUid: string;
  requestedScope: HealthGrantScope;
  requestedCategories: HealthAccessCategory[];
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  resolvedAtIso?: string;
  createdAtIso?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface HealthAuditEvent {
  id: string;
  petId: string;
  ownerId: string;
  actorUid: string;
  actorName: string;
  actorRole: 'owner' | 'vet' | 'admin' | 'system';
  action: AuditActionType;
  targetType: 'record' | 'document' | 'grant' | 'request' | 'export' | 'adherence' | 'pet' | 'vet_op' | 'plan';
  targetId: string;
  summary: string; // minimized description without clinical diagnosis/PII leakage
  createdAtIso: string;
  createdAt?: Timestamp;
}

export interface OwnerMedicationAdherenceLog {
  id: string;
  planId: string;
  ownerId: string;
  petId: string;
  doseDate: string;
  slotIndex: number;
  scheduledTime: string;
  takenByOwnerReport: boolean;
  adherenceStatus?: 'tomada' | 'omitida';
  administeredAtIso: string;
  notes: string;
  recordedByRole: 'owner';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type AccountType = 'owner' | 'vet' | 'store';

export type VetApprovalStatus =
  | 'none'
  | 'pendiente_revision'
  | 'aprobado'
  | 'rechazado'
  | 'observado';

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  preferredPortal: PortalMode;
  accountType?: AccountType;
  vetApprovalStatus?: VetApprovalStatus;
  privacyPolicyAccepted?: boolean;
  privacyPolicyVersion?: string;
  authProvider?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  phone: string;
  updatedAt: Timestamp;
}

export interface VetSupportingDoc {
  fileName: string;
  mimeType: string;
  fileDataUrl: string;
}

export interface VetRegistration {
  id: string;
  ownerId: string;
  commercialName: string;
  nit: string;
  corporateEmail: string;
  address: string;
  city: string;
  businessPhone: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  responsibleVetName: string;
  responsibleVetProfession: string;
  professionalLicenseNumber: string;
  licenseIssuingEntity: string;
  supportingDocs: VetSupportingDoc[];
  privacyPolicyAccepted: boolean;
  privacyPolicyVersion: string;
  approvalStatus: Exclude<VetApprovalStatus, 'none'>;
  reviewedByUid: string;
  reviewNotes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ConsultPrepChecklist {
  medsReviewed: boolean;
  vaccinesAndDocsReady: boolean;
  symptomsDocumented: boolean;
  questionsPrepared: boolean;
}

export interface ConsultPrepDraft {
  reason: string;
  symptoms: string;
  onsetDate: string;
  frequency: string;
  evolution: string;
  questions: string;
  checklist: ConsultPrepChecklist;
}

export interface Clinic {
  id: string;
  ownerId: string;
  name: string;
  specialty: string;
  address: string;
  city: string;
  hours: string;
  clinicContact: string;
  vetName: string;
  avatarUrl: string;
  isActive: boolean;
  verified?: boolean;
  catalogConfigured?: boolean;
  phone?: string;
  lat?: number;
  lng?: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type PetSizeCategory = 'toy' | 'pequeno' | 'mediano' | 'grande' | 'gigante' | '';
export type PetBirthPrecision = 'exacta' | 'aproximada' | 'exact' | 'estimated';
export type PetProfileStatus = 'activo' | 'extraviada' | 'inactivo' | 'fallecido';

export interface Pet {
  id: string;
  ownerId: string;
  name: string;
  species: PetSpecies;
  breed: string;
  birthDate: string;
  weightKg: number;
  sex: 'Hembra' | 'Macho';
  microchip: string;
  neutered: boolean;
  photoUrl: string;
  emergencyContact: string;
  notes: string;
  size?: PetSizeCategory;
  color?: string;
  birthDatePrecision?: PetBirthPrecision;
  habitualClinicId?: string;
  habitualClinicName?: string;
  profileStatus?: PetProfileStatus;
  zoovioId?: string;
  historicalIds?: string[];
  externalIds?: ExternalPetIdentifier[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface MedicalRecord {
  id: string;
  petId: string;
  ownerId: string;
  category: RecordCategory;
  title: string;
  date: string;
  clinicOrVet: string;
  severityOrDose: string;
  nextDueDate: string;
  status: RecordStatus;
  notes: string;
  clinicId?: string;
  clinicOwnerId?: string;
  professionalId?: string;
  creatorUid?: string;
  sourceType?: ClinicalSourceType;
  verificationStatus?: VerificationStatus;
  verifiedByUid?: string;
  verifiedAtIso?: string;
  documentRefs?: string[];
  structuredType?: 'allergy' | 'disease' | 'procedure' | 'hospitalization' | 'vaccine' | 'exam' | 'medication' | 'vitals' | 'odontogram' | 'triage' | 'surgery' | 'certificate' | 'consent' | 'general';
  structuredPayloadJson?: string;
  addendaCount?: number;
  latestAddendumId?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PetDocument {
  id: string;
  petId: string;
  ownerId: string;
  title: string;
  docType: DocumentType;
  availability: DocumentAvailability;
  date: string;
  clinicSource: string;
  fileName: string;
  mimeType: string;
  fileDataUrl: string;
  notes: string;
  clinicId?: string;
  clinicOwnerId?: string;
  creatorUid?: string;
  sourceType?: ClinicalSourceType;
  verificationStatus?: VerificationStatus;
  verifiedByUid?: string;
  verifiedAtIso?: string;
  documentVersion?: number;
  supersedesDocumentId?: string;
  linkedRecordId?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface QrPublicVisibility {
  showPhoto: boolean;
  showPhysicalTraits: boolean;
  showEmergencyContact: boolean;
  showAllergies: boolean;
  showHabitualClinic: boolean;
  showLostBanner: boolean;
}

export interface PetPassport {
  petId: string;
  ownerId: string;
  passportCode: string;
  physicalTraits: string;
  allergies: string[];
  noKnownAllergies: boolean;
  chronicConditions: string[];
  permanentMedications: string[];
  habitualClinicName: string;
  habitualClinicPhone: string;
  emergencyContactName: string;
  emergencyContactRelation: string;
  emergencyContactPhone: string;
  authorizedContactNote: string;
  ownerDisplayName: string;
  publicVisibility?: QrPublicVisibility;
  lastModifiedByUid: string;
  lastModifiedByName: string;
  updatedAtIso?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface QrAccessToken {
  id: string;
  tokenId: string;
  petId: string;
  ownerId: string;
  passportCode: string;
  accessLevel: PassportAccessLevel;
  recipientLabel: string;
  revoked: boolean;
  expiresAtIso: string;
  expiresAt?: Timestamp;
  petName: string;
  petSpecies: string;
  petBreed: string;
  petSex: string;
  petBirthDate: string;
  petWeightLabel: string;
  petPhotoUrl: string;
  physicalTraits: string;
  microchip: string;
  habitualClinic: string;
  emergencyContactLine: string;
  allergiesSummary: string[];
  chronicSummary: string[];
  medicationsSummary: string[];
  vaccinesSummary: string[];
  recentClinicalSummary: string[];
  publicVisibility?: QrPublicVisibility;
  scanCount?: number;
  lastScannedAtIso?: string;
  createdByName: string;
  createdAtIso?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PassportAuditLog {
  id: string;
  ownerId: string;
  petId: string;
  actorUid: string;
  actorName: string;
  action: AuditActionType;
  targetLabel: string;
  details: string;
  createdAtIso?: string;
  createdAt?: Timestamp;
}

export interface SharedPacket {
  id: string;
  ownerId: string;
  petId: string;
  petName: string;
  petSpecies: string;
  petBreed: string;
  petWeightKg: number;
  petPhotoUrl: string;
  clinicId: string;
  clinicName: string;
  clinicOwnerId: string;
  reason: string;
  summaryNotes: string;
  allergiesSnapshot: string[];
  medicationsSnapshot: string[];
  vaccinesSnapshot: string[];
  attachedDocumentTitles: string[];
  status: PacketStatus;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface SharedPacketAttachment {
  id: string;
  packetId: string;
  ownerId: string;
  clinicOwnerId: string;
  title: string;
  docType: DocumentType;
  fileName: string;
  mimeType: string;
  fileDataUrl: string;
  createdAt: Timestamp;
}

export interface Appointment {
  id: string;
  ownerId: string;
  ownerName: string;
  petId: string;
  petName: string;
  petSpecies: string;
  clinicId: string;
  clinicName: string;
  clinicOwnerId: string;
  packetId: string;
  reason: string;
  requestedDate: string;
  requestedTime: string;
  status: AppointmentStatus;
  clinicNotes: string;
  ownerNotes: string;
  branchId?: string;
  assignedProfessionalId?: string;
  assignedProfessionalName?: string;
  specialty?: string;
  timezone?: string;
  durationMinutes?: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ChatThread {
  id: string;
  ownerId: string;
  ownerName: string;
  petId: string;
  petName: string;
  clinicId: string;
  clinicName: string;
  clinicOwnerId: string;
  lastMessage: string;
  lastSenderRole: ChatRole;
  /** Contextual conversation stored in the existing chatThreads collection. */
  threadType?: 'adoption';
  adoptionListingId?: string;
  adoptionRecipientUid?: string;
  adoptionRecipientType?: 'owner' | 'clinic';
  archivedByOwner?: boolean;
  archivedByVet?: boolean;
  unreadOwnerCount?: number;
  unreadVetCount?: number;
  lastMessageAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type ChatAttachmentType = 'archivo' | 'nota_voz';

export type ChatMessageType =
  | 'texto'
  | 'confirmacion_salud'
  | 'aviso_cita'
  | 'seguimiento'
  | 'archivo_adjunto'
  | 'nota_voz';
export type ChatHealthStatus = '' | 'estable' | 'en_observacion' | 'requiere_atencion';

export interface ChatMessage {
  id: string;
  threadId: string;
  ownerId: string;
  clinicOwnerId: string;
  senderId: string;
  senderName: string;
  senderRole: ChatRole;
  messageType?: ChatMessageType;
  healthStatus?: ChatHealthStatus;
  text: string;
  attachmentPacketId: string;
  attachmentTitle: string;
  createdAt?: Timestamp;
}

export interface ChatAttachment {
  id: string;
  threadId: string;
  messageId: string;
  ownerId: string;
  clinicOwnerId: string;
  senderId: string;
  attachmentType?: ChatAttachmentType;
  durationSeconds?: number;
  transcription?: string;
  fileName: string;
  mimeType: string;
  fileDataUrl: string;
  createdAt?: Timestamp;
}

export type ServiceCategory =
  | 'consulta'
  | 'vacunacion'
  | 'desparasitacion'
  | 'peluqueria'
  | 'control'
  | 'laboratorio'
  | 'otro';

export interface ClinicService {
  id: string;
  clinicId: string;
  ownerId: string;
  category: ServiceCategory;
  name: string;
  description: string;
  durationMinutes: number;
  priceCop: number;
  isActive: boolean;
  isDefaultFallback?: boolean;
  isArchived?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type TreatmentReminderCategory =
  | 'vacuna'
  | 'medicamento'
  | 'control'
  | 'desparasitacion'
  | 'cita';

export type MedicationPlanStatus = 'activo' | 'completado' | 'pausado';

export interface MedicationPlan {
  id: string;
  ownerId: string;
  clinicOwnerId?: string;
  clinicId?: string;
  branchId?: string;
  petId: string;
  petName: string;
  medicationName: string;
  dosage: string;
  timesPerDay: number;
  dailyTimes: string[];
  startDate: string;
  durationDays: number;
  instructions: string;
  prescribedBy: string;
  status: MedicationPlanStatus;
  rectifiesPlanId?: string;
  medicationMeta?: StructuredMedicationMeta;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface InteroperabilityBundleV1 {
  schemaVersion: 'zoovio.health/1.0';
  bundleId: string;
  generatedAtIso: string;
  scopeSummary: {
    includedCategories: HealthAccessCategory[];
    grantedToClinicName?: string;
    accessScope?: HealthGrantScope | 'owner_full';
    expiresAtIso?: string;
  };
  patient: {
    zoovioId: string;
    passportCode: string;
    microchip: string;
    historicalIds: string[];
    externalIds: ExternalPetIdentifier[];
    name: string;
    species: PetSpecies;
    breed: string;
    sex: string;
    birthDate: string;
    neutered: boolean;
    latestWeightKg: number | null;
    weightUnit: 'kg';
  };
  sanitarySummary?: {
    allergiesStatus: AllergyConfirmationStatus;
    allergiesCount: number;
    activeConditionsCount: number;
    activeTreatmentsCount: number;
    vaccinesCount: number;
    upcomingAlertsCount: number;
  };
  events: Array<{
    recordId: string;
    category: string;
    title: string;
    eventDateIso: string;
    clinicName: string;
    professionalName: string;
    verificationStatus: CanonicalVerificationStatus;
    sourceType: ClinicalSourceType;
    status: string;
    doseOrMeasurement: string;
    nextDueDateIso: string;
    notes: string;
    documentRefs: string[];
  }>;
  medications: Array<{
    planId: string;
    name: string;
    activeIngredient: string;
    presentation: string;
    concentration: string;
    dosage: string;
    frequencyPerDay: number;
    route: string;
    startDateIso: string;
    durationDays: number;
    prescribedBy: string;
    status: MedicationPlanStatus;
  }>;
  documents: Array<{
    documentId: string;
    title: string;
    docType: DocumentType;
    dateIso: string;
    clinicSource: string;
    availability: DocumentAvailability;
    verificationStatus: CanonicalVerificationStatus;
    fileName: string;
    mimeType: string;
  }>;
  integrityNotice: string;
}

export interface MedicationDoseLog {
  id: string;
  planId: string;
  ownerId: string;
  clinicOwnerId?: string;
  petId: string;
  doseDate: string;
  slotIndex: number;
  scheduledTime: string;
  taken: boolean;
  administeredAtIso: string;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type PushChannel = 'fcm' | 'web_notification';
export type PushPermissionStatus = 'granted' | 'denied' | 'default' | 'unsupported';
export type PushAlertType =
  | 'cita_proxima'
  | 'examen_confirmado'
  | 'vacuna_proxima'
  | 'medicamento_dosis'
  | 'prueba';
export type ExamConfirmationStatus = 'confirmado' | 'guardado_en_historial';

export interface PushSubscriptionRecord {
  id: string;
  uid: string;
  fcmToken: string;
  channel: PushChannel;
  enabled: boolean;
  notifyUpcomingAppointments: boolean;
  appointmentLeadMinutes: 15 | 60 | 120 | 1440;
  notifyConfirmedExams: boolean;
  notifyUpcomingVaccines?: boolean;
  vaccineLeadDays?: 3 | 7 | 14 | 30;
  notifyMedicationDoses?: boolean;
  medicationLeadMinutes?: 0 | 5 | 10 | 15 | 30;
  deviceLabel: string;
  permissionStatus: PushPermissionStatus;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PushAlert {
  id: string;
  uid: string;
  alertKey: string;
  alertType: PushAlertType;
  title: string;
  body: string;
  petId: string;
  petName: string;
  referenceId: string;
  deliveryChannel: PushChannel | 'in_app';
  read: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ExamConfirmation {
  id: string;
  ownerId: string;
  petId: string;
  petName: string;
  clinicId: string;
  clinicName: string;
  clinicOwnerId: string;
  appointmentId: string;
  examTitle: string;
  examDate: string;
  summary: string;
  status: ExamConfirmationStatus;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export const FIELD_LIMITS = {
  DISPLAY_NAME_MAX: 80,
  PET_NAME_MAX: 60,
  BREED_MAX: 80,
  NOTES_MAX: 500,
  RECORD_TITLE_MAX: 120,
  RECORD_NOTES_MAX: 800,
  DOC_TITLE_MAX: 120,
  DOC_DATA_URL_MAX: 700000,
  PET_PHOTO_URL_MAX: 250000,
  CLINIC_NAME_MAX: 100,
  REASON_MAX: 200,
  SUMMARY_MAX: 1000,
  CHAT_TEXT_MAX: 1000,
  CHAT_TRANSCRIPTION_MAX: 2000,
  APPT_NOTES_MAX: 600,
  EXAM_TITLE_MAX: 120,
  EXAM_SUMMARY_MAX: 600,
  ALERT_TITLE_MAX: 140,
  ALERT_BODY_MAX: 400,
  FCM_TOKEN_MAX: 500,
  PHYSICAL_TRAITS_MAX: 240,
  PASSPORT_CODE_MAX: 40,
  AUDIT_DETAILS_MAX: 300,
  SERVICE_NAME_MAX: 100,
  SERVICE_DESC_MAX: 300,
  MED_NAME_MAX: 120,
  MED_DOSAGE_MAX: 100,
  MED_INSTRUCTIONS_MAX: 400,
} as const;

export type OwnerPetEntryType =
  | 'nutrition_plan'
  | 'nutrition_log'
  | 'owner_weight'
  | 'wellness_log'
  | 'deworming_owner'
  | 'personal_reminder'
  | 'insurance_policy'
  | 'id_correction_request'
  | 'owner_document';

export interface OwnerPetEntry {
  id: string;
  ownerId: string;
  petId: string;
  entryType: OwnerPetEntryType;
  entryDate: string;
  title: string;
  notes?: string;
  payloadJson: string;
  sourceOrigin: 'aporte_propietario';
  storagePath?: string;
  fileName?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  createdAtIso: string;
  updatedAtIso: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type PetCollaboratorRole =
  | 'propietario_principal'
  | 'copropietario'
  | 'cuidador'
  | 'consulta';

export interface PetCollaboratorPermissions {
  viewHealthSummary: boolean;
  logWellnessAndMeals: boolean;
  manageAppointments: boolean;
  shareQrEmergency: boolean;
}

export type PetCollaboratorStatus = 'pendiente' | 'activo' | 'revocado' | 'rechazado';

export interface PetCollaborator {
  id: string;
  petId: string;
  petName: string;
  ownerId: string;
  ownerName: string;
  collaboratorEmail: string;
  collaboratorUid?: string;
  collaboratorName: string;
  role: Exclude<PetCollaboratorRole, 'propietario_principal'>;
  status: PetCollaboratorStatus;
  permissions: PetCollaboratorPermissions;
  expiresAtIso: string;
  createdAtIso: string;
  updatedAtIso: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type LostPetReportStatus = 'activo' | 'encontrado';

export interface LostPetReport {
  id: string;
  petId: string;
  ownerId: string;
  petName: string;
  species: PetSpecies;
  breed: string;
  photoUrl: string;
  physicalTraits: string;
  lostDate: string;
  lastSeenZone: string;
  contactPhone: string;
  rewardNote: string;
  status: LostPetReportStatus;
  createdAtIso: string;
  updatedAtIso: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface LostPetSighting {
  id: string;
  reportId: string;
  reporterName: string;
  reporterContact: string;
  zone: string;
  notes: string;
  observedAtIso: string;
  createdAt?: Timestamp;
}

export interface OwnerPrivacySettings {
  ownerId: string;
  language: 'es' | 'en';
  unitSystem: 'metric' | 'imperial';
  themePreference: 'system' | 'light' | 'dark';
  allowClinicalTimelineShareDefault: boolean;
  allowLostAlertOnQr: boolean;
  allowUsageAnalytics: boolean;
  updatedAtIso: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const ASSETS = {
  HERO_CARE: '/src/assets/images/petpass_hero_care_1795021389375.jpg',
  LUNA_AVATAR: '/src/assets/images/pet_avatar_luna_1795021389041.jpg',
  MILO_AVATAR: '/src/assets/images/pet_avatar_milo_1795021390133.jpg',
  VET_AVATAR: '/src/assets/images/clinic_vet_portrait_1795021390937.jpg',
} as const;

// ==========================================================
// Zoovio Vet Canonical Domain Types (§6.1 - §6.28)
// ==========================================================
export type VetRoleId =
  | 'admin_establecimiento'
  | 'director_medico'
  | 'medico_veterinario'
  | 'especialista'
  | 'auxiliar'
  | 'recepcion'
  | 'auxiliar_administrativo'
  | 'laboratorio'
  | 'consulta_profesional';

export type VetStaffStatus = 'activo' | 'suspendido' | 'revocado';

export interface VetClinicBranch {
  /** Optional ISO 3166-1 alpha-2 country code; older branches may omit it. */
  countryCode?: string;
  id: string;
  clinicId: string;
  clinicOwnerId: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  hours: string;
  timezone: string;
  isMain: boolean;
  isActive: boolean;
  createdAtIso: string;
}

export interface VetStaffMember {
  id: string;
  clinicId: string;
  clinicOwnerId: string;
  memberUid: string;
  fullName: string;
  email: string;
  role: VetRoleId;
  specialty: string;
  professionalLicense: string;
  branchIds: string[];
  status: VetStaffStatus;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ProvisionalPatientRecord {
  id: string; // e.g., prov_...
  clinicId: string;
  clinicOwnerId: string;
  branchId?: string;
  name: string;
  species: PetSpecies;
  breed: string;
  sex: 'Hembra' | 'Macho' | 'No especificado';
  approxAgeLabel: string;
  weightKg?: number;
  microchip: string;
  ownerContactName: string;
  ownerContactPhone: string;
  consentNote: string;
  linkedPetId?: string;
  status: 'provisional' | 'vinculado_con_consentimiento';
  createdAtIso: string;
  updatedAtIso: string;
}

export type ConsultationState = 'borrador' | 'en_revision' | 'finalizado';

export interface VitalSignField {
  value: string;
  unit: string;
  notPerformed: boolean;
}

export interface StructuredVitalsPayload {
  species: PetSpecies;
  heartRateBpm: VitalSignField;
  respiratoryRateRpm: VitalSignField;
  temperatureC: VitalSignField;
  capillaryRefillSec: VitalSignField;
  mucousMembranes: VitalSignField;
  hydrationStatus: VitalSignField;
  bloodPressureMmHg: VitalSignField;
  weightKg: VitalSignField;
  bodyConditionScore: VitalSignField;
  painScore: VitalSignField;
  recordedAtIso: string;
  recordedByName: string;
}

export interface SpeciesVitalsRange {
  species: PetSpecies;
  heartRateMin: number;
  heartRateMax: number;
  respRateMin: number;
  respRateMax: number;
  tempMinC: number;
  tempMaxC: number;
  crtMaxSec: number;
}

export type TriagePriorityLevel = 'critico_I' | 'urgente_II' | 'estandar_III' | 'electivo_IV';

export interface TriageReassessment {
  id: string;
  atIso: string;
  priority: TriagePriorityLevel;
  notes: string;
  actorName: string;
}

export interface VeterinaryTriageEntry {
  id: string;
  clinicId: string;
  clinicOwnerId: string;
  branchId?: string;
  petId: string;
  petName: string;
  species: PetSpecies;
  arrivalAtIso: string;
  chiefComplaint: string;
  priority: TriagePriorityLevel;
  temperatureC: string;
  heartRateBpm: string;
  respiratoryRateRpm: string;
  painFlag: boolean;
  status: 'en_espera' | 'en_atencion' | 'atendido' | 'derivado';
  assignedProfessionalName: string;
  reassessments: TriageReassessment[];
}

export interface ScheduleBlockEntry {
  id: string;
  clinicId: string;
  clinicOwnerId: string;
  branchId: string;
  professionalId: string;
  professionalName: string;
  date: string;
  startTime: string;
  endTime: string;
  reason: string;
  blockType: 'bloqueo' | 'vacaciones' | 'urgencias';
}

export interface AgendaWaitlistEntry {
  id: string;
  clinicId: string;
  clinicOwnerId: string;
  branchId: string;
  petId: string;
  petName: string;
  ownerName: string;
  preferredDate: string;
  preferredTime: string;
  specialty: string;
  priority: 'normal' | 'prioritaria';
  status: 'en_espera' | 'asignada' | 'descartada';
  notes: string;
  createdAtIso: string;
}

export type LabPanelCategory =
  | 'hematologia'
  | 'bioquimica'
  | 'uroanalisis'
  | 'coprologia'
  | 'microbiologia'
  | 'otro';

export interface LabAnalyteValue {
  analyte: string;
  value: string;
  unit: string;
  referenceRange: string;
  flag: 'normal' | 'bajo' | 'alto' | 'critico';
}

export interface VeterinaryLabOrder {
  id: string;
  clinicId: string;
  clinicOwnerId: string;
  branchId?: string;
  petId: string;
  petName: string;
  species: PetSpecies;
  panel: LabPanelCategory;
  orderTitle: string;
  requestedDate: string;
  specimenCollectedAtIso: string;
  status: 'solicitado' | 'muestra_tomada' | 'en_proceso' | 'completado';
  requestedByName: string;
  results: LabAnalyteValue[];
  clinicalInterpretation: string;
  attachmentFileName?: string;
  attachmentDataUrl?: string;
  clinicalFileId?: string;
  storagePath?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  checksum?: string;
  linkedRecordId?: string;
}

export type ImagingModality = 'radiografia' | 'ecografia' | 'tomografia' | 'resonancia' | 'fotografia_clinica';

export interface VeterinaryImagingStudy {
  id: string;
  clinicId: string;
  clinicOwnerId: string;
  branchId?: string;
  petId: string;
  petName: string;
  modality: ImagingModality;
  anatomicalRegion: string;
  studyDate: string;
  findingsReport: string;
  impression: string;
  radiologistName: string;
  dicomStudyUid?: string;
  dicomSeriesCount?: number;
  clinicalFileId?: string;
  storagePath?: string;
  fileName?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  checksum?: string;
  fileDataUrl?: string;
  linkedRecordId?: string;
}

export interface KardexOrder {
  id: string;
  medicationOrCare: string;
  doseAndRoute: string;
  frequencyLabel: string;
  scheduledSlots: string[];
  active: boolean;
}

export interface KardexAdministrationLog {
  id: string;
  hospitalizationId: string;
  orderId: string;
  doseDate: string;
  scheduledSlot: string;
  shift: 'manana' | 'tarde' | 'noche';
  administeredAtIso: string;
  administeredByUid: string;
  administeredByName: string;
  notes: string;
}

export interface HospitalizationCase {
  id: string;
  clinicId: string;
  clinicOwnerId: string;
  branchId: string;
  petId: string;
  petName: string;
  species: PetSpecies;
  admissionDate: string;
  admissionTime: string;
  wardOrCage: string;
  reason: string;
  workingDiagnosis: string;
  fluidTherapyPlan: string;
  attendingVetName: string;
  status: 'hospitalizado' | 'observacion' | 'alta_clinica';
  orders: KardexOrder[];
  administrations: KardexAdministrationLog[];
  dischargeDate?: string;
  dischargeSummary?: string;
  homeCareRecommendations?: string;
  linkedRecordId?: string;
}

export interface SurgicalRecord {
  id: string;
  clinicId: string;
  clinicOwnerId: string;
  branchId?: string;
  petId: string;
  petName: string;
  species: PetSpecies;
  procedureName: string;
  surgeryDate: string;
  surgeonName: string;
  anesthetistName: string;
  assistantName: string;
  asaClass: 'I' | 'II' | 'III' | 'IV' | 'V';
  preOpChecklist: {
    fastingConfirmed: boolean;
    preAnestheticLabsReviewed: boolean;
    informedConsentSigned: boolean;
    ivAccessReady: boolean;
  };
  anesthesiaProtocol: string;
  intraOpFindings: string;
  complications: string;
  postOpPainScore: string;
  woundCarePlan: string;
  homeRecoveryInstructions: string;
  followUpDate: string;
  status: 'programada' | 'en_curso' | 'finalizada';
  linkedRecordId?: string;
}

export type DentalToothStatus =
  | 'sano'
  | 'ausente'
  | 'fractura'
  | 'lesion'
  | 'enfermedad_periodontal'
  | 'extraccion'
  | 'tratamiento_realizado';

export interface DentalToothEntry {
  code: string;
  label: string;
  quadrant: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  arch: 'maxilar' | 'mandibular';
  status: DentalToothStatus;
  notes: string;
  photoRef?: string;
}

export interface OdontogramRecord {
  id: string;
  clinicId: string;
  clinicOwnerId: string;
  petId: string;
  petName: string;
  species: 'Perro' | 'Gato';
  dentition: 'permanente' | 'decidua';
  examDate: string;
  professionalName: string;
  generalFindings: string;
  teeth: Record<string, DentalToothEntry>;
  linkedRecordId?: string;
  createdAtIso: string;
}

export type ConsentTemplateType =
  | 'consulta_general'
  | 'tratamiento_medico'
  | 'hospitalizacion'
  | 'cirugia'
  | 'anestesia'
  | 'teleorientacion'
  | 'uso_y_transferencia_datos';

export interface InformedConsentRecord {
  id: string;
  clinicId: string;
  clinicOwnerId: string;
  petId: string;
  petName: string;
  ownerName: string;
  templateType: ConsentTemplateType;
  templateVersion: string;
  title: string;
  bodyText: string;
  acceptedByTutorName: string;
  acceptedAtIso: string;
  verificationFingerprint: string;
  issuedByName: string;
  status: 'pendiente' | 'aceptado_digitalmente';
}

export type CertificateTemplateType =
  | 'salud_general'
  | 'aptitud_viaje_nacional'
  | 'certificado_vacunacion'
  | 'certificado_atencion';

export interface VeterinaryCertificateRecord {
  id: string;
  clinicId: string;
  clinicOwnerId: string;
  petId: string;
  petName: string;
  species: PetSpecies;
  ownerName: string;
  certificateType: CertificateTemplateType;
  title: string;
  issueDate: string;
  validUntilDate: string;
  clinicalSummary: string;
  verificationCode: string;
  issuedByName: string;
  professionalLicense: string;
}

export type ClinicVetOpType =
  | 'branch'
  | 'staff'
  | 'schedule_block'
  | 'waitlist'
  | 'triage'
  | 'lab_order'
  | 'imaging_study'
  | 'hospitalization'
  | 'kardex_admin'
  | 'surgery'
  | 'odontogram'
  | 'consent'
  | 'certificate'
  | 'provisional_patient'
  | 'clinical_config'
  | 'clinical_addendum';

export interface ClinicVetOp {
  id: string;
  clinicOwnerId: string;
  clinicId: string;
  branchId?: string;
  petId?: string;
  ownerId?: string;
  parentOpId?: string;
  opType: ClinicVetOpType;
  opDate: string;
  title: string;
  status: string;
  actorUid: string;
  actorName: string;
  payloadJson: string;
  createdAtIso: string;
  updatedAtIso: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ClinicMembership {
  id: string; // deterministic: `${clinicId}_${memberUid}`
  clinicId: string;
  clinicOwnerId: string;
  clinicName?: string;
  memberUid: string;
  memberEmail: string;
  fullName: string;
  role: VetRoleId;
  specialty: string;
  professionalLicense: string;
  branchIds: string[];
  status: VetStaffStatus;
  inviteId?: string;
  invitedByUid?: string;
  createdAtIso: string;
  updatedAtIso: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type ClinicInviteStatus = 'pendiente' | 'aceptada' | 'rechazada' | 'revocada';

export interface ClinicInvite {
  id: string;
  clinicId: string;
  clinicOwnerId: string;
  clinicName: string;
  invitedEmail: string;
  fullName: string;
  role: VetRoleId;
  specialty: string;
  professionalLicense: string;
  branchIds: string[];
  status: ClinicInviteStatus;
  invitedByUid: string;
  invitedByName: string;
  acceptedByUid?: string;
  createdAtIso: string;
  updatedAtIso: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ClinicBinding {
  memberUid: string; // doc ID == memberUid
  clinicId: string;
  clinicOwnerId: string;
  membershipId: string;
  updatedAtIso: string;
  updatedAt?: Timestamp;
}

export interface VetSlotLock {
  id: string;
  clinicId: string;
  clinicOwnerId: string;
  branchId: string;
  professionalId: string;
  date: string;
  time: string;
  appointmentId: string;
  lockedByUid: string;
  lockedAtIso: string;
  createdAt?: Timestamp;
}

export interface VetIdempotencyLock {
  id: string;
  clinicId: string;
  clinicOwnerId: string;
  operationType:
    | 'kardex_admin'
    | 'hospitalization_discharge'
    | 'consultation_finalize'
    | 'consent_issue'
    | 'certificate_issue'
    | 'provisional_link';
  targetId: string;
  createdByUid: string;
  createdAtIso: string;
  createdAt?: Timestamp;
}

export interface ProvisionalDuplicateCandidate {
  petId: string;
  petName: string;
  zoovioId: string;
  microchip: string;
  ownerId: string;
  species: PetSpecies;
  breed: string;
  matchReason: string;
  score: number;
}

export type ClinicalFileAccessScope =
  | 'clinic_and_authorized_owner'
  | 'clinic_only'
  | 'owner_vault';

export type ClinicalFileValidationStatus =
  | 'validated'
  | 'quarantined'
  | 'rejected';

export type ClinicalFileLifecycleStatus =
  | 'active'
  | 'deleted'
  | 'quarantined'
  | 'migrated_legacy';

export interface ClinicalFileMetadata {
  fileId: string;
  clinicId: string;
  clinicOwnerId: string;
  branchId: string;
  petId: string;
  ownerId?: string;
  uploadedBy: string;
  uploadedByName?: string;
  storagePath: string;
  originalFileName: string;
  contentType: string;
  sizeBytes: number;
  checksum: string;
  createdAt: string;
  updatedAtIso?: string;
  accessScope: ClinicalFileAccessScope;
  validationStatus: ClinicalFileValidationStatus;
  lifecycleStatus: ClinicalFileLifecycleStatus;
  linkedOpId?: string;
  linkedOpType?: ClinicVetOpType | 'owner_document' | 'pet_document';
  originProvisionalId?: string;
  migratedFromLegacyPath?: string;
  quarantineReason?: string;
  deletedBy?: string;
  deletedAtIso?: string;
}

export interface ClinicalFileQuarantineRecord {
  quarantineId: string;
  clinicId: string;
  clinicOwnerId: string;
  branchId: string;
  petId: string;
  uploadedBy: string;
  originalFileName: string;
  declaredMimeType: string;
  detectedMimeType?: string;
  sizeBytes: number;
  checksum: string;
  quarantineStoragePath?: string;
  reasonCode: string;
  reasonMessage: string;
  createdAt: string;
}

export type ClinicalFileAuditAction =
  | 'upload'
  | 'upload_rejected'
  | 'quarantine'
  | 'download_url_issued'
  | 'download_streamed'
  | 'list'
  | 'delete'
  | 'relink_provisional'
  | 'migrate_legacy';

export interface ClinicalFileAuditRecord {
  auditId: string;
  fileId: string;
  clinicId: string;
  clinicOwnerId: string;
  branchId: string;
  petId: string;
  actorUid: string;
  actorRole: string;
  action: ClinicalFileAuditAction;
  outcome: 'allowed' | 'denied' | 'quarantined';
  details: string;
  checksum?: string;
  createdAt: string;
}

export interface LegacyFileMigrationReport {
  dryRun: boolean;
  scannedDocs: number;
  migratedCount: number;
  skippedAlreadyMigrated: number;
  skippedEmptyOrInlineMissing: number;
  quarantinedCount: number;
  failedCount: number;
  items: Array<{
    sourceCollection: 'pets_documents' | 'clinicVetOps';
    sourcePath: string;
    petId: string;
    fileId?: string;
    storagePath?: string;
    status: 'migrated' | 'would_migrate' | 'skipped_existing' | 'skipped_no_binary' | 'quarantined' | 'failed';
    reason?: string;
  }>;
}

export interface ProvisionalLinkVerificationOptions {
  identityConfirmed: boolean;
  confirmationNote: string;
  allowSpeciesOverride?: boolean;
}

// ====================
// Pilot Preparation: Demo, Onboarding, Help, Feedback, Cohort, Metrics & Versioned Legal Docs
// ====================

export type PilotDemoRole = 'owner' | 'vet';

export type PilotParticipantRole = 'owner' | 'vet_independent' | 'store';

export type PilotParticipantStatus = 'invitado' | 'activo' | 'pausado' | 'revocado';

export interface PilotParticipant {
  id: string;
  email: string;
  displayName: string;
  clinicName?: string;
  participantType: PilotParticipantRole;
  status: PilotParticipantStatus;
  inviteCode: string;
  cohortTag: string;
  uid?: string;
  notes?: string;
  invitedByUid: string;
  onboardingCompleted?: boolean;
  tourCompleted?: boolean;
  createdAtIso: string;
  updatedAtIso: string;
  activatedAtIso?: string;
  lastActiveAtIso?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type PilotFeedbackCategory =
  | 'error'
  | 'usabilidad'
  | 'sugerencia'
  | 'contenido'
  | 'rendimiento';

export type PilotFeedbackSeverity = 'baja' | 'media' | 'alta' | 'critica';

export type PilotFeedbackStatus = 'nuevo' | 'en_revision' | 'resuelto' | 'descartado';

export interface PilotFeedbackItem {
  id: string;
  authorUid: string;
  authorEmail?: string;
  authorName: string;
  portalMode: 'owner' | 'vet' | 'admin';
  moduleId: string;
  category: PilotFeedbackCategory;
  severity: PilotFeedbackSeverity;
  status: PilotFeedbackStatus;
  title: string;
  description: string;
  stepsToReproduce?: string;
  appRouteLabel?: string;
  adminNotes?: string;
  resolvedByUid?: string;
  isDemoOnly?: boolean;
  createdAtIso: string;
  updatedAtIso: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type PilotAnalyticsEventType =
  | 'session_start'
  | 'module_visit'
  | 'onboarding_step'
  | 'onboarding_complete'
  | 'tour_complete'
  | 'help_open'
  | 'feedback_submit'
  | 'legal_accept'
  | 'core_action';

export interface PilotAnalyticsEvent {
  id: string;
  uid: string;
  roleContext: 'owner' | 'vet' | 'admin';
  moduleId: string;
  eventType: PilotAnalyticsEventType;
  actionName?: string;
  dayKey: string;
  createdAtIso: string;
  createdAt?: Timestamp;
}

export type LegalDocumentType =
  | 'terminos_uso'
  | 'politica_privacidad'
  | 'consentimiento_piloto';

export type LegalDocumentStatus =
  | 'borrador'
  | 'en_revision'
  | 'aprobado'
  | 'publicado'
  | 'archivado';

export interface LegalDocumentVersion {
  id: string;
  docType: LegalDocumentType;
  version: string;
  title: string;
  summary: string;
  bodyMarkdown: string;
  status: LegalDocumentStatus;
  requiresReacceptance: boolean;
  authorUid: string;
  reviewerUid?: string;
  reviewerName?: string;
  reviewNotes?: string;
  reviewedAtIso?: string;
  publishedByUid?: string;
  publishedAtIso?: string;
  createdAtIso: string;
  updatedAtIso: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface LegalAcceptanceRecord {
  id: string;
  uid: string;
  docId: string;
  docType: LegalDocumentType;
  version: string;
  roleContext: 'owner' | 'vet' | 'admin';
  acceptedAtIso: string;
  createdAt?: Timestamp;
}

export interface PilotOnboardingState {
  uid: string;
  roleContext: 'owner' | 'vet';
  completedSteps: string[];
  setupCompleted: boolean;
  tourCompleted: boolean;
  tourStep: number;
  clinicNameHint?: string;
  preferredReminderLead?: string;
  emergencyContactHint?: string;
  updatedAtIso: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}




