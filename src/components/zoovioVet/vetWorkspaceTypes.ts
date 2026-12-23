import type { TimelineEvent } from '../../lib/timeline';
import type { ClinicalEventDraft } from '../PetTimelinePanel';
import type { WeightChartPoint } from '../PetWeightChart';
import type { ProcessedFileResult } from '../../lib/files';
import type {
  AgendaWaitlistEntry,
  Appointment,
  AuditActionType,
  ChatAttachment,
  ChatHealthStatus,
  ChatMessage,
  ChatMessageType,
  ChatThread,
  Clinic,
  ClinicInvite,
  ClinicMembership,
  ClinicService,
  ClinicVetOp,
  ClinicVetOpType,
  ClinicalAddendum,
  HealthAccessGrant,
  HealthAccessRequest,
  HealthAuditEvent,
  HospitalizationCase,
  InformedConsentRecord,
  MedicationDoseLog,
  MedicationPlan,
  MedicationPlanStatus,
  OdontogramRecord,
  OwnerMedicationAdherenceLog,
  Pet,
  PetPassport,
  PetSpecies,
  ProvisionalLinkVerificationOptions,
  ProvisionalPatientRecord,
  RecordCategory,
  ScheduleBlockEntry,
  ServiceCategory,
  SharedPacket,
  StructuredMedicationMeta,
  SurgicalRecord,
  VeterinaryCertificateRecord,
  VeterinaryImagingStudy,
  VeterinaryLabOrder,
  VeterinaryTriageEntry,
  VetClinicBranch,
  VetRoleId,
  VetStaffMember,
  VetStaffStatus,
} from '../../types/zoovioPet';
import type {
  InstitutionalMembershipResolution,
  VetAccessEvaluationResult,
  VetActionId,
} from '../../lib/zoovioVetPermissions';

export interface VetClinicPatientSummary {
  petId: string;
  petName: string;
  species: PetSpecies;
  breed: string;
  ownerId: string;
  ownerName: string;
  zoovioId?: string;
  microchip?: string;
  weightKg?: number;
  allergies?: string[];
  sourceLabel: string;
  isOwnedPet: boolean;
  isProvisional?: boolean;
  hasActiveGrant: boolean;
  grant?: HealthAccessGrant | null;
  provisionalRecord?: ProvisionalPatientRecord;
}

export interface VetOpUpsertInput {
  id?: string;
  opType: ClinicVetOpType;
  opDate: string;
  title: string;
  status: string;
  branchId?: string;
  petId?: string;
  ownerId?: string;
  parentOpId?: string;
  payload: unknown;
  immutable?: boolean;
  idempotencyLock?: {
    operationType:
      | 'kardex_admin'
      | 'hospitalization_discharge'
      | 'consultation_finalize'
      | 'consent_issue'
      | 'certificate_issue'
      | 'provisional_link';
    lockKey: string;
    targetId: string;
  };
}

export interface VetAuditEmitInput {
  petId: string;
  ownerId: string;
  action: AuditActionType;
  targetType: HealthAuditEvent['targetType'];
  targetId: string;
  summary: string;
}

export interface VetClinicalAccessHelpers {
  activeRole: VetRoleId;
  activeBranchId: string;
  activeOperatorName: string;
  staffStatus?: VetStaffStatus;
  allowedBranchIds?: string[];
  clinicActive?: boolean;
  isClinicOwner?: boolean;
  canPerform: (
    action: VetActionId,
    patient?: VetClinicPatientSummary | null,
    options?: { requiresClinicalWrite?: boolean; requiredCategory?: HealthAccessGrant['allowedCategories'][number] }
  ) => VetAccessEvaluationResult;
}

export interface VetWorkspaceSharedProps {
  demo?: boolean;
  signedIn: boolean;
  isOnline: boolean;
  userUid: string;
  userName: string;
  activeClinic: Clinic | null;
  clinics: Clinic[];
  clinicTheme: 'light' | 'dark';
  patients: VetClinicPatientSummary[];
  activePatient: VetClinicPatientSummary | null;
  onSelectPatient: (petId: string) => void;
  accessHelpers: VetClinicalAccessHelpers;
  institutionalMembership?: InstitutionalMembershipResolution;
  clinicMemberships?: ClinicMembership[];
  clinicInvites?: ClinicInvite[];
  onInviteStaff?: (input: {
    invitedEmail: string;
    fullName: string;
    role: VetRoleId;
    specialty?: string;
    professionalLicense?: string;
    branchIds: string[];
  }) => Promise<void>;
  onRespondInvite?: (
    invite: ClinicInvite,
    decision: 'aceptada' | 'rechazada' | 'revocada'
  ) => Promise<void>;
  onUpdateStaffMembership?: (
    membership: ClinicMembership,
    patch: { role?: VetRoleId; status?: VetStaffStatus; branchIds?: string[] }
  ) => Promise<void>;
  branches: VetClinicBranch[];
  staffMembers: VetStaffMember[];
  scheduleBlocks: ScheduleBlockEntry[];
  waitlistEntries: AgendaWaitlistEntry[];
  triageEntries: VeterinaryTriageEntry[];
  labOrders: VeterinaryLabOrder[];
  imagingStudies: VeterinaryImagingStudy[];
  hospitalizations: HospitalizationCase[];
  surgeries: SurgicalRecord[];
  odontograms: OdontogramRecord[];
  consents: InformedConsentRecord[];
  certificates: VeterinaryCertificateRecord[];
  provisionalPatients: ProvisionalPatientRecord[];
  knownPetsForDuplicates?: Array<
    Pick<Pet, 'id' | 'name' | 'species' | 'breed' | 'ownerId'> & {
      zoovioId?: string;
      microchip?: string;
    }
  >;
  onLinkProvisionalPatient?: (
    provisional: ProvisionalPatientRecord,
    targetPetId: string,
    verification?: ProvisionalLinkVerificationOptions
  ) => Promise<void>;
  appointments: Appointment[];
  selectedConsultAppointmentId?: string;
  onOpenAppointmentConsultation?: (appointment: Appointment) => void;
  packets: SharedPacket[];
  clinicServices: ClinicService[];
  medicationPlans: MedicationPlan[];
  doseLogs: MedicationDoseLog[];
  ownerAdherenceLogs: OwnerMedicationAdherenceLog[];
  weightPointsByPet: Record<string, WeightChartPoint[]>;
  timelineEventsByPet: Record<string, TimelineEvent[]>;
  addendaByRecordId: Record<string, ClinicalAddendum[]>;
  accessRequests: HealthAccessRequest[];
  passportsByPetId?: Record<string, PetPassport>;
  healthAuditLogs?: HealthAuditEvent[];
  clinicVetOps?: ClinicVetOp[];
  onSaveVetOp: (input: VetOpUpsertInput) => Promise<ClinicVetOp | null>;
  onDeleteVetOp?: (opId: string) => Promise<void>;
  onEmitAudit?: (input: VetAuditEmitInput) => Promise<void>;
  onStatusFeedback: (msg: string) => void;
  onNavigateSection: (sectionId: string) => void;
  onLogTimelineEvent?: (petId: string, draft: ClinicalEventDraft) => Promise<void>;
  onAddManualWeightCheckpoint?: (input: { petId: string; date: string; weightKg: number; notes?: string }) => Promise<void>;
  onVerifyPendingRecord?: (event: TimelineEvent) => Promise<void>;
  onOpenAddendumModal?: (event: TimelineEvent) => void;
  onOpenVetDocumentDialog?: (
    petId: string,
    category?: 'Vacuna' | 'Examen' | 'Fórmula' | 'Historia clínica',
    sourceDocId?: string
  ) => void;
  onCreateMedicationPlan?: (draft: {
    petId: string;
    petName: string;
    ownerId?: string;
    clinicOwnerId?: string;
    clinicId?: string;
    branchId?: string;
    medicationName: string;
    dosage: string;
    timesPerDay: number;
    dailyTimes: string[];
    startDate: string;
    durationDays: number;
    instructions: string;
    prescribedBy: string;
    rectifiesPlanId?: string;
    medicationMeta?: StructuredMedicationMeta;
  }) => Promise<void>;
  onRectifyMedicationPlan?: (
    oldPlan: MedicationPlan,
    newDraft: {
      medicationName: string;
      dosage: string;
      timesPerDay: number;
      dailyTimes: string[];
      startDate: string;
      durationDays: number;
      instructions: string;
      prescribedBy: string;
      medicationMeta?: StructuredMedicationMeta;
    }
  ) => Promise<void>;
  onUpdateMedicationPlanStatus?: (plan: MedicationPlan, status: MedicationPlanStatus) => Promise<void>;
  onToggleDoseTaken?: (params: {
    plan: MedicationPlan;
    doseDate: string;
    slotIndex: number;
    scheduledTime: string;
    taken: boolean;
  }) => Promise<void>;
  onConfirmAppointment: (appt: Appointment) => Promise<void>;
  onRescheduleAppointment: (appt: Appointment, newDate: string, newTime: string, note: string) => Promise<void>;
  onCancelAppointment: (appt: Appointment, note: string) => Promise<void>;
  onCompleteAppointment: (appt: Appointment, note: string) => Promise<void>;
  onMarkPacketReviewed?: (pkt: SharedPacket) => Promise<void>;
  onCreateAccessRequest?: (params: {
    petId: string;
    petName: string;
    ownerId: string;
    clinic: Clinic;
    reason: string;
  }) => Promise<void>;
  onCreateService: (draft: {
    clinic: Clinic;
    category: ServiceCategory;
    name: string;
    description: string;
    durationMinutes: number;
    priceCop: number;
  }) => Promise<void>;
  onToggleServiceActive: (service: ClinicService) => Promise<void>;
  onEditService: (service: ClinicService, changes: Pick<ClinicService, 'category' | 'name' | 'description' | 'durationMinutes' | 'priceCop'>) => Promise<void>;
  onDeleteService: (service: ClinicService) => Promise<void>;
  onRecordKardexAdmin?: (params: {
    hospCase: HospitalizationCase;
    orderId: string;
    doseDate: string;
    scheduledSlot: string;
    shift: 'manana' | 'tarde' | 'noche';
    notes: string;
  }) => Promise<void>;
  getIdToken?: () => Promise<string | undefined>;
  // Chat props
  isSyncingOutbox?: boolean;
  pendingCountByThread?: Record<string, number>;
  onTriggerSync?: () => void;
  chatThreads: ChatThread[];
  activeThreadMessages: ChatMessage[];
  activeThreadAttachments: ChatAttachment[];
  messagesByThread?: Record<string, ChatMessage[]>;
  readStateStorageKey?: string;
  onTranscribeAttachment?: (threadId: string, attachment: ChatAttachment) => Promise<string>;
  selectedThreadId: string;
  onSelectThread: (threadId: string) => void;
  onSendDirectChatMessage: (params: {
    thread: ChatThread;
    text: string;
    messageType: ChatMessageType;
    healthStatus: ChatHealthStatus;
    attachmentPacketId?: string;
    attachmentTitle?: string;
    uploadedFile?: ProcessedFileResult;
  }) => Promise<void>;
  onToggleArchiveChatThread?: (thread: ChatThread, archived: boolean) => Promise<void> | void;
  onMarkChatThreadRead?: (thread: ChatThread) => Promise<void> | void;
  openClinicalLogDialog?: (appt: Appointment) => void;
  openPatientClinicalDialog?: (
    patient: VetClinicPatientSummary,
    defaultCategory?: RecordCategory,
    weightPoint?: WeightChartPoint
  ) => void;
  allMedicalRecords?: Array<Pick<Pet, 'id'> & { petId: string; date: string; category: RecordCategory; title: string; verificationStatus?: string }>;
}

