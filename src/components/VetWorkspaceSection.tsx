import { VetPetBotTools } from './zoovioVet/VetPetBotTools';
import { InvoicesPanel } from './invoices/InvoicesPanel';
import { LostPetNetworkSection } from './zoovioPet/LostPetNetworkSection';
import { AdoptionNetworkSection } from './AdoptionNetworkSection';
import { queueWorkspaceReveal } from '../lib/workspaceViewport';
import { createPortal } from 'react-dom';
import { OwnerFloatingChat } from './OwnerFloatingChat';
import { WorkspaceLoading } from './shell/WorkspaceLoading';
import { CircleCheck, Clock3, TriangleAlert } from 'lucide-react';
import { resolveJourneyContext } from '../lib/unifiedJourney';
import { resolveMasterySelection, type MasterySelection } from '../lib/experienceMastery';
import { UniversalSearchModal } from './shell/UniversalSearchModal';
import { countTotalUnreadForThreads, loadChatReadState } from '../lib/chatFilters';
import type { DirectChatDrafts } from './DirectChatSection';
import { buildVetSearchSections } from '../lib/workspaceSearchSections';
import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  MessageSquare,
  Clock,
  ShieldAlert,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import { doc, runTransaction, serverTimestamp, writeBatch } from 'firebase/firestore';
import { appointmentClinicalRecordId, assertAppointmentClosure } from '../lib/seamlessContinuity';
import { db } from '../lib/firebase';
import { clinicalDraftScopeBlock, createClinicalSaveGate, sameClinicalDraftScope, type ClinicalDraftScope } from '../lib/clinicalSaveAssurance';
import { sanitizeDocId } from '../lib/files';
import { validateClinicalWritePermission } from '../lib/clinicalPermissions';
import { seedPilotWorkspace } from '../lib/pilotSeed';
import { RECORD_CATEGORY_OPTIONS, type TimelineEvent } from '../lib/timeline';
import { isClinicVerifiedStatus } from '../lib/zoovioHealth';
import {
  inferVaccineProtocolId,
  suggestNextVaccineDose,
  type VaccineDoseRegimen,
  type VaccineProtocolId,
} from '../lib/vaccineSchedule';
import { resolveClinicCatalog, type UnifiedTreatmentEvent } from '../lib/careHub';
import {
  secondarySiblingTabs,
  ZOOVIO_VET_ALL_SECTIONS,
  ZOOVIO_VET_NAV_GROUPS,
  ZOOVIO_VET_SECONDARY_PARENT,
  type ZoovioVetNavGroupId,
  type ZoovioVetSectionId,
} from '../lib/workspaceNavigation';
import {
  evaluateVetAccess,
  VET_ROLES,
  type InstitutionalMembershipResolution,
} from '../lib/zoovioVetPermissions';
import { ClinicalPermissionAlert } from './ClinicalPermissionAlert';
import { VaccineSuggestionPanel } from './VaccineSuggestionPanel';
import type { WeightChartPoint } from './PetWeightChart';
import type { ProcessedFileResult } from '../lib/files';
import type { ClinicalEventDraft } from './PetTimelinePanel';
import type {
  AccountType,
  AgendaWaitlistEntry,
  Appointment,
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
  ClinicalAddendum,
  HealthAccessCategory,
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
  ProvisionalPatientRecord,
  RecordCategory,
  ScheduleBlockEntry,
  ServiceCategory,
  SharedPacket,
  StructuredMedicationMeta,
  SurgicalRecord,
  VetApprovalStatus,
  VetClinicBranch,
  VetRegistration,
  VetRoleId,
  VetStaffMember,
  VetStaffStatus,
  VeterinaryCertificateRecord,
  VeterinaryImagingStudy,
  VeterinaryLabOrder,
  VeterinaryTriageEntry,
} from '../types/zoovioPet';
import type {
  VetAuditEmitInput,
  VetClinicPatientSummary,
  VetClinicalAccessHelpers,
  VetOpUpsertInput,
  VetWorkspaceSharedProps,
} from './zoovioVet/vetWorkspaceTypes';

const recordGrantCategories: Record<RecordCategory, HealthAccessCategory> = {
  consulta: 'consultas', control: 'consultas', vacuna: 'vacunas', desparasitacion: 'vacunas',
  alergia: 'alergias_antecedentes', diagnostico: 'alergias_antecedentes',
  medicamento: 'tratamientos_medicamentos', tratamiento: 'tratamientos_medicamentos',
  examen: 'examenes_laboratorio', resultado: 'examenes_laboratorio', cirugia: 'procedimientos_hospitalizaciones',
  procedimiento: 'procedimientos_hospitalizaciones', hospitalizacion: 'procedimientos_hospitalizaciones',
};

const VetClinicalDashboard = lazy(() =>
  import('./zoovioVet/VetClinicalDashboard').then((m) => ({ default: m.VetClinicalDashboard }))
);
const VetPatientsDirectorySection = lazy(() =>
  import('./zoovioVet/VetPatientsDirectorySection').then((m) => ({
    default: m.VetPatientsDirectorySection,
  }))
);
const VetScheduleSection = lazy(() =>
  import('./zoovioVet/VetScheduleSection').then((m) => ({ default: m.VetScheduleSection }))
);
const VetConsultationsTriageHistorySection = lazy(() =>
  import('./zoovioVet/VetConsultationsTriageHistorySection').then((m) => ({
    default: m.VetConsultationsTriageHistorySection,
  }))
);
const VetPrescriptionsSection = lazy(() =>
  import('./zoovioVet/VetPrescriptionsSection').then((m) => ({
    default: m.VetPrescriptionsSection,
  }))
);
const VetDiagnosticsLabImagingSection = lazy(() =>
  import('./zoovioVet/VetDiagnosticsLabImagingSection').then((m) => ({
    default: m.VetDiagnosticsLabImagingSection,
  }))
);
const VetHospitalizationKardexSection = lazy(() =>
  import('./zoovioVet/VetHospitalizationKardexSection').then((m) => ({
    default: m.VetHospitalizationKardexSection,
  }))
);
const VetSurgeriesSection = lazy(() =>
  import('./zoovioVet/VetSurgeriesSection').then((m) => ({ default: m.VetSurgeriesSection }))
);
const VetOdontogramInteractive = lazy(() =>
  import('./zoovioVet/VetOdontogramInteractive').then((m) => ({
    default: m.VetOdontogramInteractive,
  }))
);
const VetConsentsCertificatesSection = lazy(() =>
  import('./zoovioVet/VetConsentsCertificatesSection').then((m) => ({
    default: m.VetConsentsCertificatesSection,
  }))
);
const VetMessagesSection = lazy(() =>
  import('./zoovioVet/VetCoordinationSection').then(m => ({ default: m.VetMessagesSection })),
);
const VetCoordinationSection = lazy(() =>
  import('./zoovioVet/VetCoordinationSection').then((m) => ({
    default: m.VetCoordinationSection,
  }))
);
const VetStaffBranchesReportsSection = lazy(() =>
  import('./zoovioVet/VetStaffBranchesReportsSection').then((m) => ({
    default: m.VetStaffBranchesReportsSection,
  }))
);

function parseOpPayload<T>(op: ClinicVetOp): T | null {
  try {
    return JSON.parse(op.payloadJson) as T;
  } catch {
    return null;
  }
}

export interface VetWorkspaceSectionProps {
  demo?: boolean;
  signedIn: boolean;
  verifiedAccount?: boolean;
  isOnline?: boolean;
  isSyncingOutbox?: boolean;
  pendingCountByThread?: Record<string, number>;
  onTriggerSync?: () => void;
  canActivateClinic?: boolean;
  vetApprovalStatus?: VetApprovalStatus;
  vetRegistration?: VetRegistration | null;
  userAccountType?: AccountType | null;
  isAdminUser?: boolean;
  onOpenVetOnboarding?: () => void;
  onSwitchToOwner?: () => void;
  onSignOut?: () => void | Promise<void>;
  userUid: string;
  userName: string;
  clinics: Clinic[];
  clinicServices: ClinicService[];
  appointments: Appointment[];
  packets: SharedPacket[];
  chatThreads: ChatThread[];
  activeThreadMessages: ChatMessage[];
  activeThreadAttachments: ChatAttachment[];
  messagesByThread?: Record<string, ChatMessage[]>;
  readStateStorageKey?: string;
  getIdToken?: () => Promise<string | undefined>;
  onTranscribeAttachment?: (threadId: string, attachment: ChatAttachment) => Promise<string>;
  selectedThreadId: string;
  onSelectThread: (threadId: string) => void;
  ownedPetIds: string[];
  onRefreshSeedFeedback: (msg: string) => void;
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
  onConfirmAppointment: (appt: Appointment) => Promise<void>;
  onRescheduleAppointment: (
    appt: Appointment,
    newDate: string,
    newTime: string,
    note: string
  ) => Promise<void>;
  onCancelAppointment: (appt: Appointment, note: string) => Promise<void>;
  onCompleteAppointment: (appt: Appointment, note: string) => Promise<void>;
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
  onContactAdoptionByChat?: (listing: import('../lib/adoptionNetwork').AdoptionListing) => Promise<{ ok: boolean; error?: string }>;
  ownedPets?: Pet[];
  weightPointsByPet?: Record<string, WeightChartPoint[]>;
  timelineEventsByPet?: Record<string, TimelineEvent[]>;
  clinicTheme?: 'light' | 'dark';
  medicationPlans?: MedicationPlan[];
  doseLogs?: MedicationDoseLog[];
  ownerAdherenceLogs?: OwnerMedicationAdherenceLog[];
  treatmentEvents?: UnifiedTreatmentEvent[];
  savingManualWeight?: boolean;
  onAddManualWeightCheckpoint?: (input: {
    petId: string;
    date: string;
    weightKg: number;
    notes?: string;
  }) => Promise<void>;
  onLogTimelineEvent?: (petId: string, draft: ClinicalEventDraft) => Promise<void>;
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
    medicationMeta?: StructuredMedicationMeta;
  }) => Promise<void>;
  onUpdateMedicationPlanStatus?: (
    plan: MedicationPlan,
    status: MedicationPlanStatus
  ) => Promise<void>;
  onToggleDoseTaken?: (params: {
    plan: MedicationPlan;
    doseDate: string;
    slotIndex: number;
    scheduledTime: string;
    taken: boolean;
  }) => Promise<void>;
  onOpenVetDocumentDialog?: (
    petId: string,
    category?: 'Vacuna' | 'Examen' | 'Fórmula' | 'Historia clínica',
    sourceDocId?: string
  ) => void;
  onMarkPacketReviewed?: (packet: SharedPacket) => Promise<void>;
  grantedPets?: Pet[];
  grantsByPetId?: Record<string, HealthAccessGrant>;
  accessRequests?: HealthAccessRequest[];
  passportsByPetId?: Record<string, PetPassport>;
  addendaByRecordId?: Record<string, ClinicalAddendum[]>;
  healthAuditLogs?: HealthAuditEvent[];
  clinicVetOps?: ClinicVetOp[];
  activeSection?: ZoovioVetSectionId;
  onSelectSection?: (section: ZoovioVetSectionId) => void;
  chatOpenRequestNonce?: number;
  onChatOpenRequestHandled?: () => void;
  petBotToolsHost?: HTMLDivElement | null;
  onPetBotToolsNavigate?: () => void;
  vetChatDock?: HTMLElement | null;
  vetChatOpen?: boolean;
  onOpenVetChat?: () => void;
  onMinimizeVetChat?: () => void;
  onSaveVetOp?: (input: VetOpUpsertInput) => Promise<ClinicVetOp | null>;
  onDeleteVetOp?: (opId: string) => Promise<void>;
  onEmitAudit?: (input: VetAuditEmitInput) => Promise<void>;
  onRecordKardexAdmin?: VetWorkspaceSharedProps['onRecordKardexAdmin'];
  onCreateAccessRequest?: (params: {
    petId: string;
    petName: string;
    ownerId: string;
    clinic: Clinic;
    reason: string;
  }) => Promise<void>;
  onOpenAddendumModal?: (ev: TimelineEvent) => void;
  onVerifyPendingRecord?: (ev: TimelineEvent) => Promise<void>;
  institutionalMembership?: InstitutionalMembershipResolution | null;
  clinicMemberships?: ClinicMembership[];
  clinicInvites?: ClinicInvite[];
  onInviteStaff?: (draft: {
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
    patch: { role?: VetRoleId; branchIds?: string[]; status?: VetStaffStatus }
  ) => Promise<void>;
  onRectifyMedicationPlan?: VetWorkspaceSharedProps['onRectifyMedicationPlan'];
  onLinkProvisionalPatient?: VetWorkspaceSharedProps['onLinkProvisionalPatient'];
  knownPetsForDuplicates?: Pet[];
}

interface VetClinicalDialogTarget {
  petId: string;
  petName: string;
  ownerId: string;
  petSpecies?: string;
  clinicName: string;
  appointment?: Appointment;
  existingRecordId?: string;
  draftRecordId: string;
  scope: ClinicalDraftScope;
}

export function VetWorkspaceSection({
  signedIn,
  verifiedAccount = true,
  isOnline = true,
  isSyncingOutbox = false,
  pendingCountByThread = {},
  onTriggerSync,
  canActivateClinic = false,
  vetApprovalStatus = 'none',
  vetRegistration = null,
  userAccountType = null,
  isAdminUser = false,
  onOpenVetOnboarding,
  onSwitchToOwner,
  onSignOut,
  userUid,
  userName,
  clinics,
  clinicServices,
  appointments,
  packets,
  chatThreads,
  activeThreadMessages,
  activeThreadAttachments,
  messagesByThread,
  demo = false,
  readStateStorageKey,
  getIdToken,
  onTranscribeAttachment,
  selectedThreadId,
  onSelectThread,
  ownedPetIds,
  onRefreshSeedFeedback,
  onCreateService,
  onToggleServiceActive,
  onEditService,
  onDeleteService,
  onConfirmAppointment,
  onRescheduleAppointment,
  onCancelAppointment,
  onCompleteAppointment,
  onSendDirectChatMessage,
  onToggleArchiveChatThread,
  onMarkChatThreadRead,
  onContactAdoptionByChat,
  ownedPets = [],
  weightPointsByPet = {},
  timelineEventsByPet = {},
  clinicTheme = 'light',
  medicationPlans = [],
  doseLogs = [],
  ownerAdherenceLogs = [],
  onAddManualWeightCheckpoint,
  onLogTimelineEvent,
  onCreateMedicationPlan,
  onUpdateMedicationPlanStatus,
  onToggleDoseTaken,
  onOpenVetDocumentDialog,
  onMarkPacketReviewed,
  grantedPets = [],
  grantsByPetId = {},
  accessRequests = [],
  passportsByPetId = {},
  addendaByRecordId = {},
  healthAuditLogs = [],
  clinicVetOps = [],
  activeSection,
  onSelectSection,
  chatOpenRequestNonce,
  onChatOpenRequestHandled,
  petBotToolsHost,
  onPetBotToolsNavigate,
  vetChatDock,
  vetChatOpen = false,
  onOpenVetChat,
  onMinimizeVetChat,
  onSaveVetOp,
  onDeleteVetOp,
  onEmitAudit,
  onRecordKardexAdmin,
  onCreateAccessRequest,
  onOpenAddendumModal,
  onVerifyPendingRecord,
  institutionalMembership = null,
  clinicMemberships = [],
  clinicInvites = [],
  onInviteStaff,
  onRespondInvite,
  onUpdateStaffMembership,
  onRectifyMedicationPlan,
  onLinkProvisionalPatient,
  knownPetsForDuplicates = [],
}: VetWorkspaceSectionProps) {
  const activeClinicRaw = clinics.find((c) => c.ownerId === userUid) || clinics[0] || null;
  const isClinicActiveFlag = activeClinicRaw ? activeClinicRaw.isActive !== false : true;
  const isVetApprovedForWrite = Boolean(
    isClinicActiveFlag && (canActivateClinic || isAdminUser)
  );
  const clinicalPermission = validateClinicalWritePermission({
    signedIn,
    portalMode: 'vet',
    isVetApproved: isVetApprovedForWrite,
    scope: 'clinical',
  });

  const [consultationFocus,setConsultationFocus] = useState(false);
  const [clinicalSearchOpen,setClinicalSearchOpen] = useState(false);
  useEffect(()=>{const open=()=>setClinicalSearchOpen(true);window.addEventListener('zoovio-vet-search',open);return()=>window.removeEventListener('zoovio-vet-search',open)},[]);
  const [internalSection, setInternalSection] = useState<ZoovioVetSectionId>('dashboard');
  const currentSection = activeSection || internalSection;
  const [chatDrafts, setChatDrafts] = useState<DirectChatDrafts>({});
  const chatSendingRef = useRef(false);
  const sharedChatComposer = { drafts: chatDrafts, setDrafts: setChatDrafts, sendingRef: chatSendingRef };
  // Keep drafts in memory only, and release them if the account or institution changes.
  const chatScope = JSON.stringify([userUid, activeClinicRaw?.ownerId]);
  useEffect(() => { setChatDrafts({}); }, [chatScope]);
  const unreadChatCount = countTotalUnreadForThreads({
    threads: chatThreads, viewerRole: 'vet', currentUserUid: userUid, messagesByThread, includeArchived: true,
    readStateMap: demo ? {} : loadChatReadState(readStateStorageKey || 'vet'),
  });
  const [consultAppointmentSelection, setConsultAppointmentSelection] = useState<MasterySelection | null>(null);
  const navigateSection = (secId: string) => {
    if (secId === 'mensajes' && vetChatOpen) onMinimizeVetChat?.();
    // Selecting the current destination is not a new consultation.
    if (secId === currentSection) return;
    const valid = secId as ZoovioVetSectionId;
    if (onSelectSection) onSelectSection(valid);
    else setInternalSection(valid);
  };

  const [focusCatalog, setFocusCatalog] = useState(false);
  const openCatalogFromSearch = () => {
    navigateSection('equipo_sedes');
    setFocusCatalog(true);
  };
  useEffect(() => {
    if (currentSection !== 'equipo_sedes') setFocusCatalog(false);
  }, [currentSection]);

  const activeGroupId: ZoovioVetNavGroupId = useMemo(() => {
    const meta = ZOOVIO_VET_ALL_SECTIONS.find((i) => i.id === currentSection);
    return meta?.groupId ?? 'hoy';
  }, [currentSection]);

  const activeGroup = useMemo(
    () => ZOOVIO_VET_NAV_GROUPS.find((g) => g.id === activeGroupId) || ZOOVIO_VET_NAV_GROUPS[0],
    [activeGroupId]
  );

  const [ownerDemoRole, setOwnerDemoRole] = useState<VetRoleId>('admin_establecimiento');
  const isRoleLockedToMembership = Boolean(institutionalMembership?.membership);
  const activeRole: VetRoleId = isRoleLockedToMembership
    ? institutionalMembership!.authoritativeRole
    : institutionalMembership
    ? institutionalMembership.isClinicOwner
      ? ownerDemoRole
      : institutionalMembership.authoritativeRole
    : ownerDemoRole;
  const [activeBranchId, setActiveBranchId] = useState<string>('');
  const [selectedPatientPetId, setSelectedPatientPetId] = useState('');
  const [seeding, setSeeding] = useState(false);
  const [vetFeedback, setVetFeedback] = useState({ message: '', confirmed: false });
  const vetMessage = vetFeedback.message;
  const setVetMessage = (message: string, confirmed = false) => setVetFeedback({ message, confirmed });

  // Quick clinical record modal for authorized patient
  const recordDialogRef = useRef<HTMLDialogElement | null>(null);
  const [clinicalTarget, setClinicalTarget] = useState<VetClinicalDialogTarget | null>(null);
  const [recCategory, setRecCategory] = useState<RecordCategory>('consulta');
  const [recTitle, setRecTitle] = useState('');
  const [recDate, setRecDate] = useState(new Date().toISOString().slice(0, 10));
  const [recWeightKg, setRecWeightKg] = useState('');
  const [recDose, setRecDose] = useState('');
  const [recNextDue, setRecNextDue] = useState('');
  const [recNotes, setRecNotes] = useState('');
  const [savingRec, setSavingRec] = useState(false);
  const [clinicalSaveMessage, setClinicalSaveMessage] = useState('');
  const clinicalSaveGate = useRef(createClinicalSaveGate());
  const [vacProtocolId, setVacProtocolId] = useState<VaccineProtocolId>('rabia');
  const [vacRegimen, setVacRegimen] = useState<VaccineDoseRegimen>('estandar');
  const [vacManualDate, setVacManualDate] = useState(false);

  const todayIso = new Date().toISOString().slice(0, 10);

  const activeClinic = useMemo(
    () => clinics.find((c) => c.ownerId === userUid) || clinics[0] || null,
    [clinics, userUid]
  );

  // Decode clinicVetOps into structured collections
  const {
    branches,
    staffMembers,
    scheduleBlocks,
    waitlistEntries,
    triageEntries,
    labOrders,
    imagingStudies,
    hospitalizations,
    surgeries,
    odontograms,
    consents,
    certificates,
    provisionalPatients,
  } = useMemo(() => {
    const out = {
      branches: [] as VetClinicBranch[],
      staffMembers: [] as VetStaffMember[],
      scheduleBlocks: [] as ScheduleBlockEntry[],
      waitlistEntries: [] as AgendaWaitlistEntry[],
      triageEntries: [] as VeterinaryTriageEntry[],
      labOrders: [] as VeterinaryLabOrder[],
      imagingStudies: [] as VeterinaryImagingStudy[],
      hospitalizations: [] as HospitalizationCase[],
      surgeries: [] as SurgicalRecord[],
      odontograms: [] as OdontogramRecord[],
      consents: [] as InformedConsentRecord[],
      certificates: [] as VeterinaryCertificateRecord[],
      provisionalPatients: [] as ProvisionalPatientRecord[],
    };
    for (const op of clinicVetOps) {
      const parsed = parseOpPayload<Record<string, unknown>>(op);
      if (!parsed) continue;
      switch (op.opType) {
        case 'branch':
          out.branches.push(parsed as unknown as VetClinicBranch);
          break;
        case 'staff':
          out.staffMembers.push(parsed as unknown as VetStaffMember);
          break;
        case 'schedule_block':
          out.scheduleBlocks.push(parsed as unknown as ScheduleBlockEntry);
          break;
        case 'waitlist':
          out.waitlistEntries.push(parsed as unknown as AgendaWaitlistEntry);
          break;
        case 'triage':
          out.triageEntries.push(parsed as unknown as VeterinaryTriageEntry);
          break;
        case 'lab_order':
          out.labOrders.push(parsed as unknown as VeterinaryLabOrder);
          break;
        case 'imaging_study':
          out.imagingStudies.push(parsed as unknown as VeterinaryImagingStudy);
          break;
        case 'hospitalization':
          out.hospitalizations.push(parsed as unknown as HospitalizationCase);
          break;
        case 'surgery':
          out.surgeries.push(parsed as unknown as SurgicalRecord);
          break;
        case 'odontogram':
          out.odontograms.push(parsed as unknown as OdontogramRecord);
          break;
        case 'consent':
          out.consents.push(parsed as unknown as InformedConsentRecord);
          break;
        case 'certificate':
          out.certificates.push(parsed as unknown as VeterinaryCertificateRecord);
          break;
        case 'provisional_patient':
          out.provisionalPatients.push(parsed as unknown as ProvisionalPatientRecord);
          break;
      }
    }
    return out;
  }, [clinicVetOps]);

  const clinicPatients = useMemo<VetClinicPatientSummary[]>(() => {
    const map = new Map<string, VetClinicPatientSummary>();
    for (const pet of ownedPets) {
      const passport = passportsByPetId[pet.id];
      map.set(pet.id, {
        petId: pet.id,
        petName: pet.name,
        species: pet.species,
        breed: pet.breed || '',
        ownerId: pet.ownerId,
        ownerName: passport?.ownerDisplayName || userName || 'Propietario',
        zoovioId: passport?.passportCode,
        microchip: pet.microchip,
        weightKg: pet.weightKg,
        allergies: passport?.allergies || [],
        sourceLabel: 'Paciente vinculado',
        isOwnedPet: true,
        hasActiveGrant: true,
      });
    }
    for (const gPet of grantedPets) {
      const grant = grantsByPetId[gPet.id];
      const passport = passportsByPetId[gPet.id];
      const existing = map.get(gPet.id);
      if (!existing) {
        map.set(gPet.id, {
          petId: gPet.id,
          petName: gPet.name,
          species: gPet.species,
          breed: gPet.breed || '',
          ownerId: gPet.ownerId,
          ownerName: grant?.ownerName || 'Tutor autorizado',
          zoovioId: passport?.passportCode,
          microchip: gPet.microchip,
          weightKg: gPet.weightKg,
          allergies: passport?.allergies || [],
          sourceLabel: 'Autorización Zoovio Health',
          isOwnedPet: ownedPetIds.includes(gPet.id),
          hasActiveGrant: Boolean(grant),
          grant,
        });
      } else {
        existing.hasActiveGrant = Boolean(grant) || existing.hasActiveGrant;
        existing.grant = grant || existing.grant;
      }
    }
    for (const appt of appointments) {
      const grant = grantsByPetId[appt.petId];
      if (!map.has(appt.petId)) {
        map.set(appt.petId, {
          petId: appt.petId,
          petName: appt.petName,
          species: (appt.petSpecies as PetSpecies) || 'Perro',
          breed: '',
          ownerId: appt.ownerId,
          ownerName: appt.ownerName,
          sourceLabel: 'Cita agendada',
          isOwnedPet: ownedPetIds.includes(appt.petId),
          hasActiveGrant: Boolean(grant),
          grant,
        });
      }
    }
    for (const pkt of packets) {
      const grant = grantsByPetId[pkt.petId];
      if (!map.has(pkt.petId)) {
        map.set(pkt.petId, {
          petId: pkt.petId,
          petName: pkt.petName,
          species: (pkt.petSpecies as PetSpecies) || 'Perro',
          breed: pkt.petBreed || '',
          ownerId: pkt.ownerId,
          ownerName: 'Propietario',
          weightKg: pkt.petWeightKg,
          allergies: pkt.allergiesSnapshot || [],
          sourceLabel: 'Ficha compartida',
          isOwnedPet: ownedPetIds.includes(pkt.petId),
          hasActiveGrant: Boolean(grant),
          grant,
        });
      }
    }
    for (const prov of provisionalPatients) {
      if (!map.has(prov.id)) {
        map.set(prov.id, {
          petId: prov.id,
          petName: prov.name,
          species: prov.species,
          breed: prov.breed || '',
          ownerId: prov.clinicOwnerId,
          ownerName: prov.ownerContactName || 'Tutor sin cuenta ZV-PET',
          microchip: prov.microchip,
          weightKg: prov.weightKg,
          allergies: [],
          sourceLabel: 'Provisional (solo esta clínica)',
          isOwnedPet: false,
          isProvisional: true,
          hasActiveGrant: true,
          provisionalRecord: prov,
        });
      }
    }
    return Array.from(map.values());
  }, [
    ownedPets,
    grantedPets,
    grantsByPetId,
    passportsByPetId,
    appointments,
    packets,
    provisionalPatients,
    ownedPetIds,
    userName,
  ]);

  const activePatient = useMemo(() => {
    if (clinicPatients.length === 0) return null;
    // Never silently substitute a different patient after an explicit selection is unavailable.
    return selectedPatientPetId
      ? clinicPatients.find((p) => p.petId === selectedPatientPetId) || null
      : clinicPatients[0];
  }, [clinicPatients, selectedPatientPetId]);

  // Pin the first displayed patient; a changing directory must never silently replace them.
  useEffect(() => {
    if (!selectedPatientPetId && activePatient) setSelectedPatientPetId(activePatient.petId);
  }, [selectedPatientPetId, activePatient]);
  const selectPatient = (petId: string) => {
    if (petId !== activePatient?.petId) setConsultAppointmentSelection(null);
    setSelectedPatientPetId(petId);
  };

  // Keep patient-specific forms isolated even if a branch, clinic or operator changes.
  const clinicalFormContext = JSON.stringify([userUid, activeClinic?.id || '', activeBranchId, activePatient?.petId || '']);
  const navigatePatientSection = (section: ZoovioVetSectionId) => {
    if (activePatient) setSelectedPatientPetId(activePatient.petId);
    navigateSection(section);
  };

  const displayedServices = useMemo(() => {
    if (!activeClinic) return [];
    return resolveClinicCatalog(activeClinic, clinicServices, true);
  }, [activeClinic, clinicServices]);

  const accessHelpers = useMemo<VetClinicalAccessHelpers>(() => {
    const effectiveApproval: VetApprovalStatus =
      isAdminUser || canActivateClinic ? 'aprobado' : vetApprovalStatus;
    const clinicActive = activeClinic ? activeClinic.isActive !== false : true;
    const membershipActive = institutionalMembership
      ? institutionalMembership.canOperateInClinic || isAdminUser
      : true;
    return {
      activeRole,
      activeBranchId,
      allowedBranchIds: institutionalMembership?.isClinicOwner || isAdminUser
        ? undefined
        : institutionalMembership?.allowedBranchIds,
      activeOperatorName:
        institutionalMembership?.membership?.fullName ||
        activeClinic?.vetName ||
        userName ||
        VET_ROLES[activeRole]?.shortLabel ||
        'Veterinario',
      canPerform: (action, patient, opts) =>
        evaluateVetAccess({
          signedIn,
          verifiedAccount,
          portalMode: 'vet',
          approvalStatus: effectiveApproval,
          clinicActive,
          staffStatus: institutionalMembership
            ? institutionalMembership.canOperateInClinic || isAdminUser
              ? institutionalMembership.membership?.status || 'activo'
              : institutionalMembership.staffStatus
            : 'activo',
          allowedBranchIds: institutionalMembership?.allowedBranchIds,
          role: activeRole,
          activeBranchId: activeBranchId || undefined,
          action,
          isOwnedPet: patient ? patient.isOwnedPet : true,
          isProvisionalPatient: patient ? Boolean(patient.isProvisional) : false,
          requiresPatientGrant: Boolean(patient && !patient.isOwnedPet && !patient.isProvisional),
          requiresClinicalWrite: opts?.requiresClinicalWrite,
          grant: patient?.grant || null,
          requiredCategory: opts?.requiredCategory,
        }),
    };
  }, [
    activeRole,
    activeBranchId,
    activeClinic,
    institutionalMembership,
    userName,
    signedIn,
    verifiedAccount,
    isAdminUser,
    canActivateClinic,
    clinics.length,
    vetApprovalStatus,
  ]);

  const appointmentScope = JSON.stringify([clinicalFormContext, activeRole]);
  const explicitlySelectedAppointment = resolveMasterySelection(consultAppointmentSelection, appointmentScope);
  const linkedJourney = resolveJourneyContext({
    appointmentId: explicitlySelectedAppointment,
    petId: activePatient?.petId || '', ownerId: activePatient?.ownerId || '',
    clinicId: activeClinic?.id || '', clinicOwnerId: activeClinic?.ownerId || '',
    branchId: activeBranchId,
    allowedBranchIds: ['admin_establecimiento', 'director_medico'].includes(activeRole) ? undefined : institutionalMembership?.allowedBranchIds,
    canRead: Boolean(activePatient && accessHelpers.canPerform('access_patient_emr', activePatient, { requiredCategory: 'consultas' }).allowed),
    appointments, packets,
  });
  const selectedConsultAppointmentId = linkedJourney?.appointment.id || '';
  // Invalidation is permanent: a closed, revoked or out-of-scope appointment must be reopened explicitly.
  useEffect(() => {
    if (consultAppointmentSelection && !selectedConsultAppointmentId) setConsultAppointmentSelection(null);
  }, [consultAppointmentSelection, selectedConsultAppointmentId]);

  const handleSeedPilot = async () => {
    if (!signedIn || !userUid) return;
    setSeeding(true);
    setVetMessage('');
    try {
      await seedPilotWorkspace(userUid, userName || 'Clínica Veterinaria');
      onRefreshSeedFeedback(
        'Entorno veterinario inicial cargado con servicios, citas, fichas y pacientes.'
      );
      setVetMessage('Datos iniciales de la clínica cargados en tu cuenta.');
    } catch {
      setVetMessage('No se pudieron cargar los datos iniciales.');
    } finally {
      setSeeding(false);
    }
  };

  const currentClinicalDraftScope = { uid: userUid, clinicId: activeClinic?.id || '', branchId: activeBranchId };
  const currentClinicalDraftScopeRef = useRef(currentClinicalDraftScope);
  currentClinicalDraftScopeRef.current = currentClinicalDraftScope;
  useEffect(() => {
    if (!clinicalTarget || sameClinicalDraftScope(clinicalTarget.scope, currentClinicalDraftScopeRef.current)) return;
    // A different account, clinic or branch must never see the previous draft.
    recordDialogRef.current?.close();
    setClinicalTarget(null);
    setRecTitle(''); setRecNotes(''); setRecWeightKg(''); setRecDose(''); setRecNextDue('');
    setClinicalSaveMessage('');
  }, [clinicalTarget, userUid, activeClinic?.id, activeBranchId]);
  const openClinicalLogDialog = (appt: Appointment) => {
    if (clinicalSaveGate.current.busy()) return;
    setClinicalSaveMessage('');
    setClinicalTarget({
      scope: currentClinicalDraftScope,
      draftRecordId: appt.id,
      petId: appt.petId,
      petName: appt.petName,
      ownerId: appt.ownerId,
      petSpecies: appt.petSpecies,
      clinicName: appt.clinicName,
      appointment: appt,
    });
    const looksLikeVaccine = /vacun/i.test(appt.reason);
    const speciesHint: PetSpecies | undefined =
      appt.petSpecies === 'Gato' || appt.petSpecies === 'Perro' || appt.petSpecies === 'Conejo'
        ? appt.petSpecies
        : undefined;
    const initDate = appt.requestedDate || todayIso;
    const inferredProto = inferVaccineProtocolId(appt.reason, speciesHint);
    setRecCategory(looksLikeVaccine ? 'vacuna' : 'consulta');
    setVacProtocolId(inferredProto);
    setVacRegimen('estandar');
    setVacManualDate(false);
    setRecTitle(looksLikeVaccine ? appt.reason : `Atención: ${appt.reason}`);
    setRecDate(initDate);
    setRecWeightKg('');
    setRecDose('');
    setRecNextDue(
      looksLikeVaccine
        ? suggestNextVaccineDose({
            protocolId: inferredProto,
            applicationDate: initDate,
            regimen: 'estandar',
          }).suggestedDate
        : ''
    );
    setRecNotes(appt.clinicNotes || '');
    recordDialogRef.current?.showModal();
  };

  const openPatientClinicalDialog = (
    patient: VetClinicPatientSummary,
    defaultCategory: RecordCategory = 'consulta',
    prefillPoint?: WeightChartPoint
  ) => {
    if (prefillPoint && !prefillPoint.isBaseline && prefillPoint.entryId) {
      const matchedEv = (timelineEventsByPet[patient.petId] || []).find(
        (ev) => ev.sourceType === 'record' && ev.sourceId === prefillPoint.entryId
      );
      if (matchedEv && isClinicVerifiedStatus(matchedEv.verificationStatus) && onOpenAddendumModal) {
        onOpenAddendumModal(matchedEv);
        return;
      }
    }
    if (clinicalSaveGate.current.busy()) return;
    setClinicalSaveMessage('');
    setClinicalTarget({
      scope: currentClinicalDraftScope,
      draftRecordId: sanitizeDocId('rec'),
      petId: patient.petId,
      petName: patient.petName,
      ownerId: patient.ownerId,
      petSpecies: patient.species,
      clinicName: activeClinic?.name || userName || 'Clínica Veterinaria',
      existingRecordId:
        prefillPoint && !prefillPoint.isBaseline && prefillPoint.entryId
          ? prefillPoint.entryId
          : undefined,
    });
    setRecCategory(defaultCategory);
    setVacProtocolId('rabia');
    setVacRegimen('estandar');
    setVacManualDate(false);
    setRecTitle(
      prefillPoint
        ? prefillPoint.label
        : defaultCategory === 'control'
        ? `Control clínico · ${patient.petName}`
        : ''
    );
    setRecDate(
      prefillPoint && /^\d{4}-\d{2}-\d{2}$/.test(prefillPoint.date) ? prefillPoint.date : todayIso
    );
    setRecWeightKg(
      prefillPoint && typeof prefillPoint.weightKg === 'number'
        ? String(prefillPoint.weightKg)
        : ''
    );
    setRecDose('');
    setRecNextDue(prefillPoint?.followUp || '');
    setRecNotes(prefillPoint?.notes || '');
    recordDialogRef.current?.showModal();
  };

  const targetPatient = clinicPatients.find((patient) => patient.petId === clinicalTarget?.petId);
  const quickRecordAccess = clinicalTarget && !targetPatient
    ? { allowed: false, title: 'Expediente no disponible', message: 'Selecciona un paciente autorizado.' }
    : accessHelpers.canPerform('edit_consultation_draft', targetPatient, {
        requiresClinicalWrite: true,
        requiredCategory: recordGrantCategories[recCategory],
      });
  const sourceAppointment = clinicalTarget?.appointment;
  const liveSourceAppointment = sourceAppointment ? appointments.find(a=>a.id===sourceAppointment.id) : undefined;
  const closedSource = sourceAppointment && (['completada','cancelada'].includes(sourceAppointment.status) ||
    (liveSourceAppointment && ['completada','cancelada'].includes(liveSourceAppointment.status)));
  const recordPermission = closedSource
    ? {allowed:false,title:'Cita cerrada',message:'Esta cita ya está cerrada. Consulta el historial; cualquier corrección clínica requiere adenda.'}
    : clinicalPermission.allowed ? quickRecordAccess : clinicalPermission;

  const clinicalSaveBlock = clinicalTarget ? clinicalDraftScopeBlock(clinicalTarget.scope, currentClinicalDraftScope, isOnline) : '';

  const handleSubmitVetClinicalRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recordPermission.allowed) {
      setVetMessage(recordPermission.message);
      return;
    }
    if (!clinicalTarget || !recTitle.trim() || clinicalSaveGate.current.busy()) return;
    const block = clinicalDraftScopeBlock(clinicalTarget.scope, currentClinicalDraftScope, isOnline && (typeof navigator === 'undefined' || navigator.onLine));
    if (block) { setClinicalSaveMessage(block); return; }
    const parsedWeight = recWeightKg.trim()
      ? Number(recWeightKg.trim().replace(',', '.'))
      : NaN;
    const validWeightKg =
      Number.isFinite(parsedWeight) && parsedWeight >= 0.01 && parsedWeight <= 250
        ? Math.round(parsedWeight * 100) / 100
        : null;
    if (recWeightKg.trim() && validWeightKg === null) {
      setVetMessage('Ingresa un peso válido entre 0.01 y 250 kg.');
      return;
    }

    if (clinicalTarget.existingRecordId) {
      const existingEv = (timelineEventsByPet[clinicalTarget.petId] || []).find(
        (ev) => ev.sourceType === 'record' && ev.sourceId === clinicalTarget.existingRecordId
      );
      if (existingEv && isClinicVerifiedStatus(existingEv.verificationStatus)) {
        setVetMessage(
          'Registro clínico verificado inmutable: emite una adenda clínica en lugar de sobrescribirlo.'
        );
        return;
      }
    }

    if (!clinicalSaveGate.current.acquire()) return;
    setSavingRec(true);
    setClinicalSaveMessage('');
    setVetMessage('');
    try {
      const recId = clinicalTarget.appointment ? appointmentClinicalRecordId(clinicalTarget.appointment.id) : clinicalTarget.existingRecordId || clinicalTarget.draftRecordId;
      const clinicLabel = `${clinicalTarget.clinicName}${
        activeClinic?.vetName ? ` · ${activeClinic.vetName}` : ''
      }`.slice(0, 100);
      const doseOrWeight = (
        recDose.trim() || (validWeightKg !== null ? `${validWeightKg} kg` : '')
      ).slice(0, 100);
      const cleanNotes = recNotes.trim();
      const stampedNotes = cleanNotes.startsWith('[Emitido por veterinaria]')
        ? cleanNotes.slice(0, 800)
        : `[Emitido por veterinaria] ${cleanNotes}`.slice(0, 800);
      const nowIso = new Date().toISOString();

      const recPayload = {
        petId: clinicalTarget.petId,
        ownerId: clinicalTarget.ownerId,
        category: recCategory,
        title: recTitle.trim().slice(0, 120),
        date: recDate,
        clinicOrVet: clinicLabel,
        severityOrDose: doseOrWeight,
        nextDueDate: recNextDue.trim().slice(0, 20),
        status: recNextDue ? 'vigente' : 'completado',
        notes: stampedNotes,
        clinicId: activeClinic?.id || '',
        clinicOwnerId: activeClinic?.ownerId || userUid,
        professionalId: activeClinic?.vetName || userName || '',
        creatorUid: userUid,
        sourceType: 'clinic_emr' as const,
        verificationStatus: 'registro_clinico_verificado' as const,
        verifiedByUid: userUid,
        verifiedAtIso: nowIso,
      };

      const recordRef=doc(db,'pets',clinicalTarget.petId,'records',recId);
      const ownedWeightUpdate=validWeightKg!==null && ownedPetIds.includes(clinicalTarget.petId)
        ? {weightKg:validWeightKg,...(ownedPets.find(p=>p.id===clinicalTarget.petId)?.notes==='__sin_peso_registrado__'?{notes:''}:{}),updatedAt:serverTimestamp()}
        : null;
      if (clinicalTarget.appointment) {
        const appointment=clinicalTarget.appointment;
        const appointmentRef=doc(db,'appointments',appointment.id);
        // Validate the live appointment before creating any record. Firestore retries the
        // transaction if another client changes the appointment concurrently.
        await runTransaction(db,async transaction=>{
          const snapshot=await transaction.get(appointmentRef);
          const current=snapshot.exists()?{...snapshot.data(),id:snapshot.id} as Appointment:undefined;
          assertAppointmentClosure(appointment,current,{
            clinicId:activeClinic?.id||'',clinicOwnerId:activeClinic?.ownerId||'',
            branchId:activeBranchId,
            allowedBranchIds:['admin_establecimiento','director_medico'].includes(activeRole)?undefined:institutionalMembership?.allowedBranchIds,
          });
          transaction.set(recordRef,{
            ...recPayload,structuredType:'general',
            structuredPayloadJson:JSON.stringify({sourceAppointmentId:appointment.id}),
            createdAt:serverTimestamp(),updatedAt:serverTimestamp(),
          });
          if(ownedWeightUpdate) transaction.update(doc(db,'pets',clinicalTarget.petId),ownedWeightUpdate);
          transaction.update(appointmentRef,{
            status:'completada',
            clinicNotes:(recNotes.trim()||'Consulta registrada en historial clínico').slice(0,600),
            updatedAt:serverTimestamp(),
          });
        });
      } else {
        // Same draft ID for a manual retry; record and optional weight commit together.
        const batch = writeBatch(db);
        if (clinicalTarget.existingRecordId) {
          batch.update(recordRef,{...recPayload,updatedAt:serverTimestamp()});
        } else {
          batch.set(recordRef,{...recPayload,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
        }
        if(ownedWeightUpdate) batch.update(doc(db,'pets',clinicalTarget.petId),ownedWeightUpdate);
        await batch.commit();
      }

      if (!sameClinicalDraftScope(clinicalTarget.scope, currentClinicalDraftScopeRef.current)) return;
      recordDialogRef.current?.close();
      setVetMessage(
        `Evento clínico "${recTitle.trim()}" guardado en el historial de salud de ${clinicalTarget.petName}.`, true
      );
    } catch (err) {
      if (!sameClinicalDraftScope(clinicalTarget.scope, currentClinicalDraftScopeRef.current)) return;
      const message=err instanceof Error?err.message:'';
      if (/^(La cita|Identificador de cita)/.test(message)) setClinicalSaveMessage(message);
      else {
        setClinicalSaveMessage('No se pudo confirmar el guardado. Tus notas permanecen en este formulario; verifica el historial antes de reintentar.');
        console.warn('Clinical record save not confirmed.');
      }
    } finally {
      clinicalSaveGate.current.release();
      setSavingRec(false);
    }
  };

  if (signedIn && !canActivateClinic && !isAdminUser) {
    const isOwnerWithoutClinicReg =
      userAccountType === 'owner' && !vetRegistration && vetApprovalStatus === 'none';

    return (
      <section className="card vet-pending-screen" aria-labelledby="vetGateTitle">
        <div className="vet-gate-banner" role="status">
          {vetApprovalStatus === 'pendiente_revision' ? (
            <>
              <Clock size={22} aria-hidden="true" />
              <div className="vet-gate-copy">
                <h2 id="vetGateTitle">
                  Establecimiento en revisión administrativa
                  {vetRegistration?.commercialName ? ` · ${vetRegistration.commercialName}` : ''}
                </h2>
                <p>
                  Recibimos tu solicitud veterinaria (NIT {vetRegistration?.nit || 'en verificación'}).
                  Las herramientas clínicas, agenda, catálogo de servicios y chat con tutores se
                  habilitarán automáticamente una vez el equipo administrador apruebe el
                  establecimiento.
                </p>
              </div>
            </>
          ) : vetApprovalStatus === 'observado' ? (
            <>
              <ShieldAlert size={22} aria-hidden="true" />
              <div className="vet-gate-copy">
                <h2 id="vetGateTitle">Solicitud veterinaria con observaciones</h2>
                <p>
                  {vetRegistration?.reviewNotes ||
                    'El equipo administrador solicitó ajustar o completar documentos de soporte antes de aprobar tu establecimiento.'}
                </p>
              </div>
            </>
          ) : vetApprovalStatus === 'rechazado' ? (
            <>
              <ShieldAlert size={22} aria-hidden="true" />
              <div className="vet-gate-copy">
                <h2 id="vetGateTitle">Solicitud veterinaria no aprobada</h2>
                <p>
                  {vetRegistration?.reviewNotes ||
                    'La solicitud no superó la validación documental administrativa.'}
                </p>
              </div>
            </>
          ) : isOwnerWithoutClinicReg ? (
            <>
              <ShieldAlert size={22} aria-hidden="true" />
              <div className="vet-gate-copy">
                <h2 id="vetGateTitle">Tu cuenta está registrada como propietario de mascota</h2>
                <p>
                  Esta cuenta no tiene un establecimiento veterinario aprobado asociado. Puedes
                  ingresar a tu panel de propietario o iniciar la solicitud por etapas para
                  incorporar una clínica veterinaria.
                </p>
              </div>
            </>
          ) : (
            <>
              <ShieldAlert size={22} aria-hidden="true" />
              <div className="vet-gate-copy">
                <h2 id="vetGateTitle">Acceso veterinario sujeto a validación administrativa</h2>
                <p>
                  El registro como empresa o establecimiento veterinario requiere completar el
                  proceso por etapas y contar con aprobación administrativa antes de habilitar
                  funciones profesionales.
                </p>
              </div>
            </>
          )}
        </div>

        <div className="controls">
          {onOpenVetOnboarding && vetApprovalStatus !== 'rechazado' ? (
            <button type="button" className="pp-btn" onClick={onOpenVetOnboarding}>
              <Building2 size={16} aria-hidden="true" />
              {vetRegistration
                ? 'Ver o actualizar solicitud veterinaria'
                : 'Registrar establecimiento veterinario'}
            </button>
          ) : null}

          {onSwitchToOwner && (userAccountType === 'owner' || vetApprovalStatus === 'aprobado') ? (
            <button type="button" className="pp-btn alt" onClick={onSwitchToOwner}>
              Ir a mi panel de propietario
            </button>
          ) : null}

          {onSignOut ? (
            <button type="button" className="pp-btn alt" onClick={() => void onSignOut()}>
              Cerrar sesión
            </button>
          ) : null}
        </div>
      </section>
    );
  }

  const sharedProps: VetWorkspaceSharedProps = {
    demo,
    signedIn,
    isOnline,
    userUid,
    userName,
    activeClinic,
    clinics,
    clinicTheme,
    patients: clinicPatients,
    activePatient,
    onSelectPatient: selectPatient,
    selectedConsultAppointmentId,
    onOpenAppointmentConsultation: (appointment) => {
      if (!clinicPatients.some(p=>p.petId===appointment.petId)) {setVetMessage('Paciente no disponible. Revisa el directorio.');navigateSection('pacientes');return;}
      selectPatient(appointment.petId);
      const targetScope = JSON.stringify([JSON.stringify([userUid, activeClinic?.id || '', activeBranchId, appointment.petId]), activeRole]);
      setConsultAppointmentSelection({ id: appointment.id, scope: targetScope });
      navigateSection('consultas');
    },
    accessHelpers,
    branches,
    staffMembers,
    scheduleBlocks,
    waitlistEntries,
    triageEntries,
    labOrders,
    imagingStudies,
    hospitalizations,
    surgeries,
    odontograms,
    consents,
    certificates,
    provisionalPatients,
    appointments,
    packets,
    clinicServices: displayedServices,
    medicationPlans,
    doseLogs,
    ownerAdherenceLogs,
    weightPointsByPet,
    timelineEventsByPet,
    addendaByRecordId,
    accessRequests,
    passportsByPetId,
    healthAuditLogs,
    clinicVetOps,
    onSaveVetOp: onSaveVetOp || (async () => null),
    onDeleteVetOp,
    onEmitAudit,
    onStatusFeedback: (msg) => setVetMessage(msg),
    onNavigateSection: navigateSection,
    onLogTimelineEvent,
    onAddManualWeightCheckpoint,
    onVerifyPendingRecord,
    onOpenAddendumModal,
    onOpenVetDocumentDialog,
    onCreateMedicationPlan,
    onUpdateMedicationPlanStatus,
    onToggleDoseTaken,
    onConfirmAppointment,
    onRescheduleAppointment,
    onCancelAppointment,
    onCompleteAppointment,
    onMarkPacketReviewed,
    onCreateAccessRequest,
    onCreateService,
    onToggleServiceActive,
    onEditService,
    onDeleteService,
    onRecordKardexAdmin,
    institutionalMembership: institutionalMembership || undefined,
    clinicMemberships,
    clinicInvites,
    onInviteStaff,
    onRespondInvite,
    onUpdateStaffMembership,
    onRectifyMedicationPlan,
    onLinkProvisionalPatient,
    knownPetsForDuplicates,
    getIdToken,
    isSyncingOutbox,
    pendingCountByThread,
    onTriggerSync,
    chatThreads,
    activeThreadMessages,
    activeThreadAttachments,
    messagesByThread,
    readStateStorageKey,
    onTranscribeAttachment,
    selectedThreadId,
    onSelectThread,
    onSendDirectChatMessage,
    onToggleArchiveChatThread,
    onMarkChatThreadRead,
    openClinicalLogDialog,
    openPatientClinicalDialog,
    allMedicalRecords: Object.entries(timelineEventsByPet).flatMap(([pId, evts]) =>
      evts.map((ev) => ({
        id: ev.sourceId || ev.id,
        petId: pId,
        date: ev.date,
        category: (ev.category as RecordCategory) || 'consulta',
        title: ev.title,
        verificationStatus: ev.verificationStatus,
      }))
    ),
  };

  const openFromPetBot = (section: ZoovioVetSectionId, patientId?: string) => {
    if (patientId) {
      const target = clinicPatients.find(patient => patient.petId === patientId);
      if (!target) return;
      const allowed = section === 'laboratorio'
        ? accessHelpers.canPerform('manage_lab_orders', target, { requiredCategory: 'examenes_laboratorio', requiresClinicalWrite: true }).allowed
        : section === 'consultas'
        ? accessHelpers.canPerform('edit_consultation_draft', target, { requiredCategory: 'consultas', requiresClinicalWrite: true }).allowed
        : accessHelpers.canPerform('access_patient_emr', target).allowed;
      if (!allowed || !activeClinic) return;
      selectPatient(target.petId);
    } else if (section !== 'agenda' || !accessHelpers.canPerform('manage_schedule').allowed) {
      return;
    }
    navigateSection(section);
    onPetBotToolsNavigate?.();
    queueWorkspaceReveal(() => document.querySelector<HTMLElement>(`[data-vet-target="${section}"]`), true);
  };

  const loadingVariant = currentSection === 'agenda' || currentSection === 'dashboard' ? 'agenda'
    : currentSection === 'historia' ? 'history'
    : currentSection === 'laboratorio' || currentSection === 'imagenologia' || currentSection === 'consentimientos' ? 'documents'
    : 'default';
  const loadingLabel = loadingVariant === 'agenda' ? 'Cargando agenda clínica…'
    : loadingVariant === 'history' ? 'Cargando historial del paciente…'
    : loadingVariant === 'documents' ? 'Cargando documentos clínicos…'
    : 'Cargando módulo clínico de Zoovio Vet…';

  // Servicios solo los que la clínica ofrece, cuando su catálogo está
  // configurado y la categoría existe en los datos (laboratorio, vacunación).
  const catalogConfigured = Boolean(activeClinic?.catalogConfigured) ||
    clinicServices.some((service) => service.clinicId === activeClinic?.id);
  const offeredCategories = new Set(
    displayedServices.filter((service) => service.isActive).map((service) => service.category),
  );
  const isOfferedVetSection = (id: ZoovioVetSectionId) => {
    if (!catalogConfigured || id === currentSection) return true;
    if (id === 'laboratorio') return offeredCategories.has('laboratorio');
    if (id === 'vacunacion') return offeredCategories.has('vacunacion') || offeredCategories.has('desparasitacion');
    return true;
  };
  const secondaryTabs = secondarySiblingTabs(
    currentSection,
    ZOOVIO_VET_SECONDARY_PARENT,
    ZOOVIO_VET_ALL_SECTIONS,
  ).filter((item) => isOfferedVetSection(item.id));

  const renderActiveSection = () => {
    switch (currentSection) {
      case 'dashboard':
        return <VetClinicalDashboard {...sharedProps} />;
      case 'pacientes':
        return <VetPatientsDirectorySection {...sharedProps} />;
      case 'agenda':
        return <VetScheduleSection key={JSON.stringify([userUid, activeClinic?.id, activeBranchId, activeRole])} {...sharedProps} />;
      case 'triaje':
      case 'consultas':
      case 'historia':
      case 'diagnosticos':
      case 'vacunacion':
        return <VetConsultationsTriageHistorySection key={clinicalFormContext} {...sharedProps} mode={currentSection} />;
      case 'prescripciones':
        return <VetPrescriptionsSection key={clinicalFormContext} {...sharedProps} />;
      case 'laboratorio':
      case 'imagenologia':
        return <VetDiagnosticsLabImagingSection key={clinicalFormContext} {...sharedProps} mode={currentSection} />;
      case 'hospitalizacion':
        return <VetHospitalizationKardexSection {...sharedProps} />;
      case 'cirugias':
        return <VetSurgeriesSection {...sharedProps} />;
      case 'odontograma':
        return <VetOdontogramInteractive {...sharedProps} />;
      case 'consentimientos':
        return <VetConsentsCertificatesSection {...sharedProps} />;
      case 'mensajes':
      case 'seguimientos': {
        const followupId = 'vetCoordinationFollowups';
        const chatId = 'vetCoordinationChat';
        const reveal = (id: string) => queueWorkspaceReveal(() => document.getElementById(id), true);
        const followups = (
          <div key="followups" id={followupId} tabIndex={-1} aria-label="Seguimiento y fichas de la clínica">
            <VetCoordinationSection {...sharedProps} />
          </div>
        );
        const chat = (
          <div key="chat" id={chatId} tabIndex={-1}>
            <VetMessagesSection workspace={sharedProps} openRequestNonce={chatOpenRequestNonce}
              onOpenRequestHandled={onChatOpenRequestHandled}
              sharedComposer={sharedChatComposer} interactionActive={!vetChatOpen} />
          </div>
        );
        return (
          <div className="zv-vet-stack">
            <nav className="controls" aria-label="Atajos de seguimiento y chat">
              <button type="button" className="pp-btn alt" aria-controls={followupId} onClick={() => reveal(followupId)}>
                Ir a seguimientos y fichas
              </button>
              <button type="button" className="pp-btn alt" aria-controls={chatId} onClick={() => reveal(chatId)}>
                <MessageSquare size={15} aria-hidden="true" /> Ir al chat con propietarios
              </button>
            </nav>
            {currentSection === 'seguimientos' ? [followups, chat] : [chat, followups]}
          </div>
        );
      }
      case 'facturas':
        return (
          <InvoicesPanel variant="clinic" getIdToken={getIdToken} appointments={appointments} />
        );
      case 'red_extraviadas':
        return (
          <LostPetNetworkSection
            role="vet"
            userUid={userUid}
            userName={userName}
            clinicName={activeClinic?.name || ''}
            canMarkInClinic={vetApprovalStatus === 'aprobado'}
            demo={demo}
          />
        );
      case 'adopciones':
        return (
          <AdoptionNetworkSection
            userUid={userUid}
            publisherType="clinic"
            publisherName={activeClinic?.name || userName}
            clinicId={activeClinic?.id || ''}
            clinicOwnerUid={activeClinic?.ownerId || ''}
            canPublish={Boolean(activeClinic?.id && activeClinic.isActive)}
            onContactByChat={onContactAdoptionByChat}
          />
        );
      case 'equipo_sedes':
      case 'reportes_auditoria':
        return (
          <VetStaffBranchesReportsSection
            {...sharedProps}
            mode={currentSection}
            onChangeActiveRole={isRoleLockedToMembership ? undefined : setOwnerDemoRole}
            onChangeActiveBranch={setActiveBranchId}
            focusCatalog={focusCatalog}
            onCatalogFocused={() => setFocusCatalog(false)}
          />
        );
    }
  };

  return (
    <div className={`vet-workspace-stack zws-clinical-workspace ${currentSection === 'dashboard' ? 'zsq-clinic-home' : ''} ${consultationFocus && currentSection==="consultas"?"zds-clinic-focus":""}`}>
      <UniversalSearchModal
        open={clinicalSearchOpen}
        onClose={() => setClinicalSearchOpen(false)}
        scopeKey="vet"
        ariaLabel="Buscar en Zoovio Vet"
        placeholder="Busca pacientes, ZV-PET, microchip, citas o secciones"
        results={clinicalSearchOpen ? [
          ...buildVetSearchSections(navigateSection, activeClinic ? openCatalogFromSearch : undefined),
          ...clinicPatients.map((p) => ({
            id: 'patient:' + p.petId,
            group: 'Pacientes del directorio',
            title: p.petName,
            detail: [p.species, p.breed, p.zoovioId || '', p.microchip || ''].filter(Boolean).join(' · '),
            keywords: [p.petName, p.species, p.breed || '', p.zoovioId || '', p.microchip || ''].filter(Boolean),
            action: () => { selectPatient(p.petId); navigateSection('pacientes'); },
          })),
          ...appointments
            .filter((a) => clinicPatients.some((p) => p.petId === a.petId) && (!activeBranchId || !a.branchId || a.branchId === activeBranchId))
            .map((a) => ({
              id: 'appt:' + a.id,
              group: 'Citas',
              title: a.reason,
              detail: a.petName + ' · ' + a.requestedDate,
              keywords: [a.petName, a.reason, a.requestedDate, a.status || ''].filter(Boolean),
              action: () => { selectPatient(a.petId); navigateSection('agenda'); },
            })),
        ] : []}
      />
      <section className="card vet-panel zaw-clinic-identity" aria-labelledby="vetOverviewTitle">
        <div className="bar">
          <div>
            <h2 id="vetOverviewTitle">
              <Stethoscope size={18} aria-hidden="true" />{' '}
              {activeClinic ? activeClinic.name : 'Panel Zoovio Vet'}
            </h2>
            <p className="muted completeness-meta">
              Rol verificado: <strong>{VET_ROLES[activeRole]?.shortLabel || activeRole}</strong> ·
              Sede: <strong>{branches.find((b) => b.id === activeBranchId)?.name || 'Todas'}</strong> ·
              Paciente activo:{' '}
              <strong>
                {activePatient ? `${activePatient.petName} (${activePatient.species})` : 'Sin seleccionar'}
              </strong>
            </p>
          </div>
          <div className="controls">
            {clinics.length === 0 ? (
              <button
                type="button"
                className="pp-btn alt"
                disabled={seeding}
                onClick={() => void handleSeedPilot()}
              >
                <Sparkles size={15} aria-hidden="true" />
                {seeding ? 'Cargando ejemplo...' : 'Cargar clínica de ejemplo'}
              </button>
            ) : null}
            <button type="button" className="pp-btn"
              aria-current={currentSection === 'mensajes' ? 'page' : undefined}
              aria-label={unreadChatCount > 0 ? `Mensajes (${unreadChatCount} sin leer)` : 'Mensajes'}
              onClick={() => navigateSection('mensajes')}>
              <MessageSquare size={16} aria-hidden="true" />
              Mensajes
              {unreadChatCount > 0 ? <span className="chat-unread-count-badge tabular-nums" aria-hidden="true">{unreadChatCount}</span> : null}
            </button>
            <span className="zv-vet-role-pill" title="Rol institucional asignado por membresía">
              {VET_ROLES[activeRole]?.shortLabel || activeRole}
              {activeClinic?.isActive === false ? ' · Clínica inactiva' : ''}
            </span>
          </div>
        </div>

        {/* Menú principal: 4 grupos (Hoy, Atención, Servicios, Clínica) */}
        <nav className="zv-vet-group-tabs" aria-label="Grupos clínicos de Zoovio Vet">
          {ZOOVIO_VET_NAV_GROUPS.map((group) => {
            const isGroupActive = activeGroupId === group.id;
            return (
              <button
                key={group.id}
                type="button"
                aria-current={isGroupActive ? 'true' : undefined}
                className={`zv-vet-group-tab ${isGroupActive ? 'is-active' : ''}`}
                onClick={() => navigateSection(group.items[0].id)}
              >
                {group.label}
              </button>
            );
          })}
        </nav>

        <nav className="zv-vet-subtabs" aria-label={`Secciones de ${activeGroup.label}`}>
          {activeGroup.items.filter((item) => isOfferedVetSection(item.id)).map((item) => {
            const isSubActive = currentSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isSubActive ? 'page' : undefined}
                className={`zv-vet-subtab ${isSubActive ? 'is-active' : ''}`}
                onClick={() => navigateSection(item.id)}
                title={item.description}
              >
                {item.shortLabel}
              </button>
            );
          })}
        </nav>

        {secondaryTabs.length > 0 ? (
          <nav className="zv-vet-subtabs zv-vet-secondary-tabs" aria-label="Secciones relacionadas">
            {secondaryTabs.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-current={currentSection === item.id ? 'page' : undefined}
                className={`zv-vet-subtab ${currentSection === item.id ? 'is-active' : ''}`}
                onClick={() => navigateSection(item.id)}
              >
                {item.shortLabel}
              </button>
            ))}
          </nav>
        ) : null}

        {vetMessage ? (
          <p className={vetFeedback.confirmed ? "zv-save-notice zv-save-confirmed" : "zv-vet-feedback-banner"} role="status" aria-live="polite">
            {vetFeedback.confirmed && <CircleCheck size={16} aria-hidden="true" />}
            <span>{vetMessage}</span>
          </p>
        ) : null}
      </section>

        {currentSection !== 'mensajes' ? <div className="zds-clinical-context zaw-patient-context" role="region" aria-label="Contexto del paciente">
          <div className="zaw-patient-identity"><small>Paciente en atención</small><strong>{activePatient?.petName || 'Sin seleccionar'}</strong><span>{activePatient ? [activePatient.species,activePatient.breed,activePatient.weightKg?activePatient.weightKg+' kg':'',activePatient.zoovioId||''].filter(Boolean).join(' · ') : 'Selecciona un paciente autorizado.'}</span>{linkedJourney && <small className="zmastery-linked-appointment">Cita vinculada · {linkedJourney.appointment.requestedTime}</small>}</div>
          <label className="pp-label">Cambiar paciente<select className="pp-select" value={activePatient?.petId||''} onChange={e=>selectPatient(e.target.value)} disabled={!clinicPatients.length}>{!activePatient&&<option value="">Selecciona un paciente</option>}{clinicPatients.map(p=><option key={p.petId} value={p.petId}>{p.petName} · {p.species}</option>)}</select></label>
          {activePatient?.allergies?.length && accessHelpers.canPerform("access_patient_emr",activePatient,{requiredCategory:"alergias_antecedentes"}).allowed ? <span className="zds-allergy-notice"><ShieldAlert size={17} aria-hidden="true" /> <span>Alergias registradas: <strong>{activePatient.allergies.join(', ')}</strong></span></span>:<span className="muted">{activePatient ? 'Alergias: consultar expediente' : 'Selecciona un paciente para revisar su información.'}</span>}
          <nav className="controls zws-patient-tools" aria-label="Herramientas del paciente"><button type="button" className="pp-btn alt" disabled={!activePatient} aria-current={currentSection==='historia'?'page':undefined} onClick={()=>navigatePatientSection('historia')}>Historia</button><button type="button" className="pp-btn alt" disabled={!activePatient} aria-current={currentSection==='consultas'?'page':undefined} onClick={()=>navigatePatientSection('consultas')}>Consulta</button><button type="button" className="pp-btn alt" disabled={!activePatient} aria-current={currentSection==='prescripciones'?'page':undefined} onClick={()=>navigatePatientSection('prescripciones')}>Prescripción</button><button type="button" className="pp-btn alt" disabled={!activePatient} aria-current={currentSection==='laboratorio'?'page':undefined} onClick={()=>navigatePatientSection('laboratorio')}>Exámenes</button><button type="button" className="pp-btn alt" disabled={!activePatient} aria-current={currentSection==='seguimientos'?'page':undefined} onClick={()=>navigatePatientSection('seguimientos')}>Seguimiento</button><button type="button" className="pp-btn alt zaw-focus-toggle" disabled={!activePatient} onClick={()=>{setConsultationFocus(v=>!(v&&currentSection==='consultas'));if(currentSection!=='consultas') navigatePatientSection('consultas')}} aria-pressed={consultationFocus&&currentSection==='consultas'}>{consultationFocus&&currentSection==='consultas'?'Salir de modo consulta':'Modo consulta'}</button></nav>
          {['prescripciones','laboratorio','imagenologia'].includes(currentSection) && <small className="muted">Los datos no guardados del formulario no se trasladan a otro paciente. Guarda o finaliza tu trabajo antes de cambiar de contexto.</small>}
        </div> : null}

      <div data-workspace-content data-vet-target={currentSection} tabIndex={-1}>
        <Suspense fallback={<WorkspaceLoading label={loadingLabel} variant={loadingVariant} />}>
          {renderActiveSection()}
        </Suspense>
      </div>

      {petBotToolsHost && activeClinic && createPortal(
        <VetPetBotTools key={JSON.stringify([userUid, activeClinic.id, activeBranchId, activeRole])}
          patients={clinicPatients} activePatientId={activePatient?.petId}
          clinicId={activeClinic.id} clinicName={activeClinic.name}
          access={accessHelpers}
          timeline={timelineEventsByPet} onOpen={openFromPetBot}
          onCreateClinicService={async (draft) => {
            await onCreateService({ clinic: activeClinic, ...draft });
          }} />,
        petBotToolsHost,
      )}
      {vetChatDock && onOpenVetChat && onMinimizeVetChat && createPortal(
        <OwnerFloatingChat key={chatScope} viewerRole="vet" open={vetChatOpen}
          unreadCount={unreadChatCount} onOpen={onOpenVetChat} onMinimize={onMinimizeVetChat}>
          <Suspense fallback={<WorkspaceLoading label="Cargando chat con tutores…" />}>
            <VetMessagesSection workspace={sharedProps} sharedComposer={sharedChatComposer}
              floating interactionActive={vetChatOpen} />
          </Suspense>
        </OwnerFloatingChat>,
        vetChatDock,
      )}

      {/* Quick Clinical Record Modal */}
      <dialog ref={recordDialogRef} className="pp-dialog" aria-labelledby="vetRecDialogTitle"
        onCancel={e => { if (clinicalSaveGate.current.busy()) e.preventDefault(); }}>
        <form onSubmit={handleSubmitVetClinicalRecord} className="pp-dialog-form">
          <div className="bar">
            <h3 id="vetRecDialogTitle">
              Registrar evento clínico · {clinicalTarget?.petName || 'Paciente'}
            </h3>
            <button
              type="button"
              className="pp-btn alt"
              disabled={savingRec}
              onClick={() => { if (!clinicalSaveGate.current.busy()) recordDialogRef.current?.close(); }}
            >
              Cerrar
            </button>
          </div>

          {!recordPermission.allowed ? (
            <ClinicalPermissionAlert title={recordPermission.title} message={recordPermission.message} />
          ) : null}

          {clinicalSaveBlock && <p role="status" className="muted">{clinicalSaveBlock}</p>}
          {clinicalSaveMessage && <p role="alert" className="zv-save-notice zv-save-error"><TriangleAlert size={17} aria-hidden="true" /><span>{clinicalSaveMessage}</span></p>}

          <div className="wizard-two-col">
            <label className="pp-label">
              Categoría clínica
              <select
                className="pp-select"
                value={recCategory}
                onChange={(e) => setRecCategory(e.target.value as RecordCategory)}
              >
                {RECORD_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="pp-label">
              Fecha
              <input
                className="pp-input"
                type="date"
                required
                value={recDate}
                onChange={(e) => setRecDate(e.target.value)}
              />
            </label>
          </div>

          {recCategory === 'vacuna' ? (
            <VaccineSuggestionPanel
              species={
                clinicalTarget?.petSpecies === 'Gato' ||
                clinicalTarget?.petSpecies === 'Perro' ||
                clinicalTarget?.petSpecies === 'Conejo'
                  ? clinicalTarget.petSpecies
                  : undefined
              }
              protocolId={vacProtocolId}
              regimen={vacRegimen}
              applicationDate={recDate}
              currentNextDueDate={recNextDue}
              titleValue={recTitle}
              onSelectProtocol={(nextId, nextTitle, suggestedDueDate) => {
                setVacProtocolId(nextId);
                setVacManualDate(false);
                setRecTitle(nextTitle);
                setRecNextDue(suggestedDueDate);
              }}
              onChangeRegimen={(nextReg, suggestedDueDate) => {
                setVacRegimen(nextReg);
                setVacManualDate(false);
                setRecNextDue(suggestedDueDate);
              }}
              onApplySuggestedDate={(suggestedDueDate) => {
                setVacManualDate(false);
                setRecNextDue(suggestedDueDate);
              }}
            />
          ) : null}

          <label className="pp-label">
            Título clínico *
            <input
              className="pp-input"
              required
              maxLength={120}
              value={recTitle}
              onChange={(e) => setRecTitle(e.target.value)}
            />
          </label>

          <div className="wizard-two-col">
            <label className="pp-label">
              Peso registrado (kg, opcional)
              <input
                className="pp-input tabular-nums"
                type="number"
                step="0.01"
                min="0.01"
                max="250"
                value={recWeightKg}
                onChange={(e) => setRecWeightKg(e.target.value)}
              />
            </label>
            <label className="pp-label">
              Lote / dosis
              <input
                className="pp-input"
                maxLength={100}
                value={recDose}
                onChange={(e) => setRecDose(e.target.value)}
              />
            </label>
          </div>

          <label className="pp-label">
            Próximo control / refuerzo
            <input
              className="pp-input"
              type="date"
              value={recNextDue}
              onChange={(e) => {
                setVacManualDate(true);
                setRecNextDue(e.target.value);
              }}
            />
          </label>

          <label className="pp-label">
            Hallazgos y recomendaciones veterinarias
            <textarea
              className="pp-textarea"
              maxLength={760}
              value={recNotes}
              onChange={(e) => setRecNotes(e.target.value)}
            />
          </label>

          <div className="controls dialog-actions-spaced">
            <button
              type="submit"
              className="pp-btn"
              disabled={!recordPermission.allowed || Boolean(clinicalSaveBlock) || savingRec}
              aria-busy={savingRec || undefined}
            >
              {savingRec ? <><Clock3 size={16} aria-hidden="true" /> Guardando…</> : 'Guardar en historial'}
            </button>
            <button
              type="button"
              className="pp-btn alt"
              disabled={savingRec}
              onClick={() => { if (!clinicalSaveGate.current.busy()) recordDialogRef.current?.close(); }}
            >
              Cancelar
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}


