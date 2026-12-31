import { readNavigationContext, saveNavigationContext } from './lib/experienceContinuity';
import { resolveLabOrderWrite } from './lib/labOrderWrite';
import { createLatestOperationGate } from './lib/latestOperationGate';
import { canTrackPilotUsage, type AnalyticsConsent } from './lib/controlledPilotRc3';
import { canDisplaySharedGrant, nextGrantExpiryDelay, grantReadableTypes, validGrantInput, safeLookupId, allowsBackgroundWork } from './lib/signatureExperience';
import { findCurrentHistoryEntry } from './lib/experienceMastery';
import { AvatarInitial } from './components/AvatarInitial';
import { Capacitor } from '@capacitor/core';
import { canInitializeNonOwnerData, canInitializeOwnerData, isMobileOwnerShell, isMobileOwnerTabId, resolveMobileOwnerDecision, type MobileOwnerTabId } from './lib/mobileOwnerShell';
import { MobileOwnerTabBar } from './components/MobileOwnerTabBar';
import { MobileBottomNav, buildMobileBottomNavItems } from './components/shell/MobileBottomNav';
import { PetProfileBadge } from './components/PetProfileBadge';
import { buildClinicalFollowUps, type ClinicalFollowUp } from './lib/intelligentContinuity';
import { queueWorkspaceReveal } from './lib/workspaceViewport';
import { useModuleDrawerOpen } from './hooks/useModuleDrawerOpen';
import { WorkspaceMotion } from './components/shell/WorkspaceMotion';
import { WorkspaceLoading, WorkspaceSuccess, type WorkspaceLoadingVariant } from './components/shell/WorkspaceLoading';
import { OwnerFloatingChat } from './components/OwnerFloatingChat';
import type { DirectChatDrafts } from './components/DirectChatSection';
import { buildAdoptionThreadId, type AdoptionListing } from './lib/adoptionNetwork';
import { formatClinicalDate, localDateIso, nextPatientAppointment } from './lib/zoovioDesign';
import { buildOwnerSearchSections } from './lib/workspaceSearchSections';
import type { ZoovioSearchResult } from './components/shell/UniversalSearchModal';
const UniversalSearchModal = deferOpenModal<React.ComponentProps<typeof import('./components/shell/UniversalSearchModal')['UniversalSearchModal']>>(async () => ({ default: (await import('./components/shell/UniversalSearchModal')).UniversalSearchModal }));
import React, { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Camera,
  Clock,
  CloudOff,
  FileText,
  IdCard,
  Loader2,
  LogOut,
  MailCheck,
  Moon,
  Plus,
  QrCode,
  RefreshCw,
  ScanLine,
  SlidersHorizontal,
  Stethoscope,
  Sun,
} from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type WriteBatch,
} from 'firebase/firestore';
import { ErrorBoundary } from './components/ErrorBoundary';
import { deferRecoverableOwnerFeature } from './components/RecoverableOwnerFeature';
/** Load feature code only when the corresponding authorized view renders. */
function deferWorkspace<P extends object>(loader: () => Promise<{default: React.ComponentType<P>}>, variant?: WorkspaceLoadingVariant) {
  let pending: Promise<{default: React.ComponentType<P>}> | undefined;
  const load = () => pending ??= loader().catch(error => { pending = undefined; throw error; });
  const Deferred = React.lazy(load) as React.ComponentType<P>;
  function DeferredWorkspace(props: P) {
    return <React.Suspense fallback={<WorkspaceLoading variant={variant} />}>
      {React.createElement(Deferred, props)}
    </React.Suspense>;
  }
  return Object.assign(DeferredWorkspace, { preload: () => { void load().catch(() => {}); } });
}

/** Keep closed dialogs out of the startup graph without losing an existing draft after first opening. */
function deferOpenModal<P extends {open: boolean}>(loader: () => Promise<{default: React.ComponentType<P>}>) {
  const Deferred = React.lazy(loader) as React.ComponentType<P>;
  return function DeferredModal(props: P) {
    const [hasOpened, setHasOpened] = useState(props.open);
    useEffect(() => { if (props.open) setHasOpened(true); }, [props.open]);
    if (!props.open && !hasOpened) return null;
    return <React.Suspense fallback={props.open ? <div className="zlogin-modal-loading" role="status" aria-live="polite" aria-busy="true">Cargando formulario…</div> : null}>
      {React.createElement(Deferred, props)}
    </React.Suspense>;
  };
}

import type { WeightChartPoint } from './components/PetWeightChart';

const PetBotWidget = deferWorkspace<React.ComponentProps<typeof import('./components/PetBotWidget')['PetBotWidget']>>(async () => ({ default: (await import('./components/PetBotWidget')).PetBotWidget }));
import type { ProgressivePetDraft } from './components/ProgressivePetModal';
const ProgressivePetModal = deferOpenModal<React.ComponentProps<typeof import('./components/ProgressivePetModal')['ProgressivePetModal']>>(async () => ({ default: (await import('./components/ProgressivePetModal')).ProgressivePetModal }));
import type { ClinicalEventDraft } from './components/PetTimelinePanel';
const PetTimelinePanel = deferWorkspace<React.ComponentProps<typeof import('./components/PetTimelinePanel')['PetTimelinePanel']>>(async () => ({ default: (await import('./components/PetTimelinePanel')).PetTimelinePanel }), 'history');
import type { PassportEditDraft } from './components/PetPassportSection';
const PetPassportSection = deferWorkspace<React.ComponentProps<typeof import('./components/PetPassportSection')['PetPassportSection']>>(async () => ({ default: (await import('./components/PetPassportSection')).PetPassportSection }));
function parsePassportCommaList(raw: string): string[] {
  return raw
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 20);
}
const AuthActionHandler = deferWorkspace<Record<string, never>>(async () => ({ default: (await import('./components/AuthActionHandler')).AuthActionHandler }));
const PassportPublicView = deferWorkspace<React.ComponentProps<typeof import('./components/PassportPublicView')['PassportPublicView']>>(async () => ({ default: (await import('./components/PassportPublicView')).PassportPublicView }));
const HealthSummaryModal = deferOpenModal<React.ComponentProps<typeof import('./components/HealthSummaryModal')['HealthSummaryModal']>>(async () => ({ default: (await import('./components/HealthSummaryModal')).HealthSummaryModal }));

const VetWorkspaceSection = deferWorkspace<React.ComponentProps<typeof import('./components/VetWorkspaceSection')['VetWorkspaceSection']>>(async () => ({ default: (await import('./components/VetWorkspaceSection')).VetWorkspaceSection }));

const BookingsServicesSection = deferRecoverableOwnerFeature<React.ComponentProps<typeof import('./components/BookingsServicesSection')['BookingsServicesSection']>>('Reservas y chat', async () => ({ default: (await import('./components/BookingsServicesSection')).BookingsServicesSection }));
const TreatmentsRemindersSection = deferWorkspace<React.ComponentProps<typeof import('./components/TreatmentsRemindersSection')['TreatmentsRemindersSection']>>(async () => ({ default: (await import('./components/TreatmentsRemindersSection')).TreatmentsRemindersSection }));
const DirectChatSection = deferRecoverableOwnerFeature<React.ComponentProps<typeof import('./components/DirectChatSection')['DirectChatSection']>>('Chat directo con veterinaria', async () => ({ default: (await import('./components/DirectChatSection')).DirectChatSection }));
import type { AuthModalView } from './components/AuthRegistrationModal';
const OwnerProfileModal = deferOpenModal<React.ComponentProps<typeof import('./components/OwnerProfileModal')['OwnerProfileModal']>>(async () => ({ default: (await import('./components/OwnerProfileModal')).OwnerProfileModal }));

const AuthRegistrationModal = deferOpenModal<React.ComponentProps<typeof import('./components/AuthRegistrationModal')['AuthRegistrationModal']>>(async () => ({ default: (await import('./components/AuthRegistrationModal')).AuthRegistrationModal }));
import { AuthLanding } from './components/AuthLanding';
import { PilotAdmissionGate } from './components/pilot/PilotAdmissionGate';
const PrepareConsultModal = deferOpenModal<React.ComponentProps<typeof import('./components/PrepareConsultModal')['PrepareConsultModal']>>(async () => ({ default: (await import('./components/PrepareConsultModal')).PrepareConsultModal }));
import type { ConsultPrepSendIntent } from './lib/consultPrepSendIntent';
const AdminConsoleView = React.lazy(() => import('./components/AdminConsoleView').then(m=>({default:m.AdminConsoleView})));
const ZoovioTiendasWorkspace = React.lazy(() => import('./components/zoovioTiendas/ZoovioTiendasWorkspace').then(m=>({default:m.ZoovioTiendasWorkspace})));
const StoreWorkspace = React.lazy(() => import('./components/zoovioMarket/StoreWorkspace').then(m=>({default:m.StoreWorkspace})));
const MarketLivePublicStore = React.lazy(() => import('./components/zoovioMarket/MarketLivePublicStore').then(m=>({default:m.MarketLivePublicStore})));
import type { PetBotShoppingContextPayload } from './lib/zoovioMarketAi';
const SmartExamAnalysisPanel = React.lazy(() => import('./components/zoovioVet/SmartExamAnalysisPanel').then(m=>({default:m.SmartExamAnalysisPanel})));
const ZoovioIntelligenceEnginePanel = React.lazy(() => import('./components/zoovioVet/ZoovioIntelligenceEnginePanel').then(m=>({default:m.ZoovioIntelligenceEnginePanel})));
const PredictiveAlertsPanel = React.lazy(() => import('./components/zoovioPet/PredictiveAlertsPanel').then(m=>({default:m.PredictiveAlertsPanel})));
import { QuickClinicalActions } from './components/QuickClinicalActions';
const PredictiveHistorySearch = deferWorkspace<React.ComponentProps<typeof import('./components/PredictiveHistorySearch')['PredictiveHistorySearch']>>(async () => ({ default: (await import('./components/PredictiveHistorySearch')).PredictiveHistorySearch }));
import { DocumentPreviewAction } from './components/DocumentPreviewAction';
const DocumentPreviewModal = deferOpenModal<Omit<React.ComponentProps<typeof import('./components/DocumentPreviewModal')['DocumentPreviewModal']>, 'isOpen'> & { open: boolean; isOpen?: boolean }>(async () => {
  const Mod = (await import('./components/DocumentPreviewModal')).DocumentPreviewModal;
  return { default: (props) => <Mod {...props} isOpen={props.isOpen ?? props.open} /> };
});
import { AppFooter } from './components/shell/AppFooter';
import { InstitutionalHeader } from './components/shell/InstitutionalHeader';
import { ModuleDrawer } from './components/shell/ModuleDrawer';
import { SecondarySectionTabs } from './components/shell/SecondarySectionTabs';

const PilotDemoWorkspace = deferWorkspace<React.ComponentProps<typeof import('./components/pilot/PilotDemoWorkspace')['PilotDemoWorkspace']>>(async () => ({ default: (await import('./components/pilot/PilotDemoWorkspace')).PilotDemoWorkspace }));
const PilotGuidedTour = deferOpenModal<React.ComponentProps<typeof import('./components/pilot/PilotGuidedTour')['PilotGuidedTour']>>(async () => ({ default: (await import('./components/pilot/PilotGuidedTour')).PilotGuidedTour }));
const PilotSetupWizardModal = deferOpenModal<React.ComponentProps<typeof import('./components/pilot/PilotSetupWizardModal')['PilotSetupWizardModal']>>(async () => ({ default: (await import('./components/pilot/PilotSetupWizardModal')).PilotSetupWizardModal }));
const HelpCenterModal = deferOpenModal<React.ComponentProps<typeof import('./components/pilot/HelpCenterModal')['HelpCenterModal']>>(async () => ({ default: (await import('./components/pilot/HelpCenterModal')).HelpCenterModal }));
const PilotFeedbackModal = deferOpenModal<React.ComponentProps<typeof import('./components/pilot/PilotFeedbackModal')['PilotFeedbackModal']>>(async () => ({ default: (await import('./components/pilot/PilotFeedbackModal')).PilotFeedbackModal }));
const LegalConsentPromptModal = deferOpenModal<React.ComponentProps<typeof import('./components/pilot/LegalConsentPromptModal')['LegalConsentPromptModal']>>(async () => ({ default: (await import('./components/pilot/LegalConsentPromptModal')).LegalConsentPromptModal }));
import { getPendingPublishedLegalDocsForUser, getPilotTourSteps } from './lib/pilotResources';
import {
  getAuthorizedModules,
  resolveActiveModuleId,
  resolveClinicForMedicationPlan,
  type ZoovioModuleId,
} from './modules/registry';
import type { ZoovioHealthSectionId } from './components/ZoovioHealthWorkspace';
const ZoovioHealthWorkspace = deferWorkspace<React.ComponentProps<typeof import('./components/ZoovioHealthWorkspace')['ZoovioHealthWorkspace']>>(async () => ({ default: (await import('./components/ZoovioHealthWorkspace')).ZoovioHealthWorkspace }), 'history');
import type { AddendumTargetRecord } from './components/ClinicalAddendumModal';
const ClinicalAddendumModal = deferOpenModal<React.ComponentProps<typeof import('./components/ClinicalAddendumModal')['ClinicalAddendumModal']>>(async () => ({ default: (await import('./components/ClinicalAddendumModal')).ClinicalAddendumModal }));
import type { HealthModalInitialMode } from './components/HealthTransferShareModal';
const HealthTransferShareModal = deferOpenModal<React.ComponentProps<typeof import('./components/HealthTransferShareModal')['HealthTransferShareModal']>>(async () => ({ default: (await import('./components/HealthTransferShareModal')).HealthTransferShareModal }));
import { UpcomingHealthCard } from './components/UpcomingHealthCard';

const WeightEvolutionTimelineCard = deferWorkspace<React.ComponentProps<typeof import('./components/WeightEvolutionTimelineCard')['WeightEvolutionTimelineCard']>>(async () => ({ default: (await import('./components/WeightEvolutionTimelineCard')).WeightEvolutionTimelineCard }));
import { VaccineSuggestionPanel } from './components/VaccineSuggestionPanel';
const PetPhotoUploadModal = deferOpenModal<React.ComponentProps<typeof import('./components/PetPhotoUploadModal')['PetPhotoUploadModal']>>(async () => ({ default: (await import('./components/PetPhotoUploadModal')).PetPhotoUploadModal }));
import type { PassportCodeResolveResult } from './components/QuickEmergencyQrModal';
const QuickEmergencyQrModal = deferOpenModal<React.ComponentProps<typeof import('./components/QuickEmergencyQrModal')['QuickEmergencyQrModal']>>(async () => ({ default: (await import('./components/QuickEmergencyQrModal')).QuickEmergencyQrModal }));
const OcrReviewModal = deferOpenModal<React.ComponentProps<typeof import('./components/OcrReviewModal')['OcrReviewModal']>>(async () => ({ default: (await import('./components/OcrReviewModal')).OcrReviewModal }));
import { ClinicalPermissionAlert } from './components/ClinicalPermissionAlert';
const PushAlertsModal = deferOpenModal<Omit<React.ComponentProps<typeof import('./components/PushAlertsModal')['PushAlertsModal']>, 'isOpen'> & { open: boolean; isOpen?: boolean }>(async () => {
  const Mod = (await import('./components/PushAlertsModal')).PushAlertsModal;
  return { default: (props) => <Mod {...props} isOpen={props.isOpen ?? props.open} /> };
});
import { useContextReceipts, isContextUnread, groupPushAlerts, combineAlertFeed } from './lib/smartExperience';
import { collectContextAlerts, readContextAlertsEnabled, writeContextAlertsEnabled } from './lib/contextAlerts';
import { validateClinicalWritePermission } from './lib/clinicalPermissions';
import { clinicSlotMatches, releaseRetiredClinicSlot, type ClinicSlotIdentity } from './lib/clinicSlotLifecycle';
import { isFutureBookingSlot } from './lib/bookingClock';
import { createCriticalWriteGate, isCurrentAccount, isCurrentAuthEventAccount, shouldProtectPendingWrites } from './lib/prePilotAssurance';
import { isAuthDiagnosticEnabled, readAuthDiagnostic, writeAuthDiagnostic, type AuthDiagnosticState } from './lib/authDiagnostic';
import { presentWorkspaceError } from './lib/excellenceExperience';
import {
  createInitialWorkspaceNavState,
  mapOwnerTabToDefaultSection,
  secondarySiblingTabs,
  ZOOVIO_PET_ALL_SECTIONS,
  ZOOVIO_PET_SECONDARY_PARENT,
  mapSectionToOwnerTab,
  workspaceNavigationReducer,
  type ExpedienteViewMode,
  type OwnerWorkspaceTab,
  type ZoovioPetSectionId,
  type ZoovioVetSectionId,
} from './lib/workspaceNavigation';
import {
  buildIdempotencyLockId,
  buildScheduleSlotLockId,
  detectScheduleConflict,
  findPotentialPatientDuplicates,
  validateKardexAdministration,
} from './lib/vetOperationCore';
import { canApplyScopedUpdate, retainScopedBuckets, syncRetryDelay } from './lib/rc2Assurance';
import { isPermissionDenied, removeBucket } from './lib/operationalRefinement';
import {
  planProvisionalChildOpRelinks,
  validateProvisionalLinkCandidate,
} from './lib/provisionalLinking';
import { resolveInstitutionalMembership } from './lib/zoovioVetPermissions';
import type { VetAuditEmitInput, VetOpUpsertInput } from './components/zoovioVet/vetWorkspaceTypes';
const ZoovioPetDashboard = deferWorkspace<React.ComponentProps<typeof import('./components/zoovioPet/ZoovioPetDashboard')['ZoovioPetDashboard']>>(async () => ({ default: (await import('./components/zoovioPet/ZoovioPetDashboard')).ZoovioPetDashboard }));
const PetManagementSection = deferWorkspace<React.ComponentProps<typeof import('./components/zoovioPet/PetManagementSection')['PetManagementSection']>>(async () => ({ default: (await import('./components/zoovioPet/PetManagementSection')).PetManagementSection }));
const OwnerPreventiveHealthView = deferWorkspace<React.ComponentProps<typeof import('./components/zoovioPet/OwnerPreventiveHealthView')['OwnerPreventiveHealthView']>>(async () => ({ default: (await import('./components/zoovioPet/OwnerPreventiveHealthView')).OwnerPreventiveHealthView }));

const PetWellnessWorkspace = deferWorkspace<React.ComponentProps<typeof import('./components/zoovioPet/PetWellnessWorkspace')['PetWellnessWorkspace']>>(async () => ({ default: (await import('./components/zoovioPet/PetWellnessWorkspace')).PetWellnessWorkspace }));
const CareCalendarNotificationsSection = deferWorkspace<React.ComponentProps<typeof import('./components/zoovioPet/CareCalendarNotificationsSection')['CareCalendarNotificationsSection']>>(async () => ({ default: (await import('./components/zoovioPet/CareCalendarNotificationsSection')).CareCalendarNotificationsSection }), 'agenda');
const LostPetEmergencySection = deferWorkspace<React.ComponentProps<typeof import('./components/zoovioPet/LostPetEmergencySection')['LostPetEmergencySection']>>(async () => ({ default: (await import('./components/zoovioPet/LostPetEmergencySection')).LostPetEmergencySection }));
const DocumentsInsurancePrivacySection = deferWorkspace<React.ComponentProps<typeof import('./components/zoovioPet/DocumentsInsurancePrivacySection')['DocumentsInsurancePrivacySection']>>(async () => ({ default: (await import('./components/zoovioPet/DocumentsInsurancePrivacySection')).DocumentsInsurancePrivacySection }), 'documents');
const LostPetPublicView = deferWorkspace<React.ComponentProps<typeof import('./components/LostPetPublicView')['LostPetPublicView']>>(async () => ({ default: (await import('./components/LostPetPublicView')).LostPetPublicView }));
const LostPetNetworkSection = deferWorkspace<React.ComponentProps<typeof import('./components/zoovioPet/LostPetNetworkSection')['LostPetNetworkSection']>>(async () => ({ default: (await import('./components/zoovioPet/LostPetNetworkSection')).LostPetNetworkSection }));
const AdoptionNetworkSection = deferWorkspace<React.ComponentProps<typeof import('./components/AdoptionNetworkSection')['AdoptionNetworkSection']>>(async () => ({ default: (await import('./components/AdoptionNetworkSection')).AdoptionNetworkSection }));
import {
  buildSmartOwnerNotifications,
  createDefaultOwnerPrivacySettings,
  parseEntryPayload,
  sanitizeLostPetPublicCard,
  serializeEntryPayload,
  type DewormingOwnerPayload,
  type IdCorrectionRequestPayload,
  type InsurancePolicyPayload,
  type NutritionLogPayload,
  type NutritionPlanPayload,
  type OwnerDocumentPayload,
  type OwnerWeightPayload,
  type PersonalReminderPayload,
  type VetWeightReferencePoint,
  type WellnessLogPayload,
} from './lib/zoovioPet';
import { toLostNetworkCard } from './lib/lostPetNetwork';
import {
  getBrowserPermissionStatus,
  registerMessagingServiceWorker,
  showSystemNotification,
} from './lib/fcm';
import type { MedicationLeadMinutes } from './lib/medicationReminders';
import { usePushNotifications } from './lib/usePushNotifications';
import type {
  VoiceHistoryFacilityFilter,
  VoiceHistoryFilterCategory,
} from './lib/voiceSearch';
import {
  createOfflineOperationId,
  clearCloudSnapshot,
  executeSyncOperationToFirestore,
  flushOfflineOutbox,
  getPendingChatCountByThread,
  getPendingHistoryItemIds,
  getPendingMessagesForThread,
  getPendingThreadsFromOutbox,
  isNetworkOfflineError,
  loadCloudSnapshot,
  loadSyncOutbox,
  makeOfflineTimestampStub,
  runFirestoreWriteWithOfflineFallback,
  saveCloudSnapshot,
  persistJournalOperation,
  syncJournalPrefix,
  readSyncOutbox,
  withOutboxFlushLock,
  type CloudSnapshotCache,
  type SyncOperation,
} from './lib/offlineSync';
import {
  VET_FACILITY_LABEL,
  applyVetFacilityTypeTag,
  extractVetFacilityTypeTag,
  matchesVetFacilityFilter,
  resolveVetFacilityType,
  stripVetFacilityTypeTag,
  type VetFacilityFilter,
  type VetFacilitySelection,
  type VetFacilityType,
} from './lib/vetFacilityType';
import {
  inferVaccineProtocolId,
  suggestNextVaccineDose,
  type VaccineDoseRegimen,
  type VaccineProtocolId,
} from './lib/vaccineSchedule';
import { evaluateVaccineRecordWarning } from './lib/vaccineAlerts';
import {
  calculateAgeLabel,
  deleteOwnerVaultFile,
  processUploadedFile,
  sanitizeDocId,
  type ProcessedFileResult,
} from './lib/files';
import { evaluateUpcomingVaccines, type UpcomingVaccineAlertItem } from './lib/vaccineAlerts';
import { isSafeAudioDataUrl, transcribeVoiceNoteAudio } from './lib/voiceNote';
import { countTotalUnreadForThreads, loadChatReadState, sameChatThreadReceiptHead } from './lib/chatFilters';
import {
  evaluateCompleteness,
  type CompletenessReport,
} from './lib/completeness';
import {
  TIMELINE_CATEGORY_META,
  buildPetTimelineEvents,
  splitClinicAndProfessional,
  type TimelineEvent,
} from './lib/timeline';
import type { PredictiveHistoryItem } from './lib/predictiveSearch';
import {
  buildUpcomingHealthItems,
  type UpcomingHealthItem,
} from './lib/upcomingEvents';
import {
  DEFAULT_QR_PUBLIC_VISIBILITY,
  buildPassportVerificationUrl,
  buildScopedTokenPayload,
  createDefaultPassport,
  generateSecureTokenId,
  loadLocalAuditLogs,
  loadLocalPassports,
  loadLocalQrTokens,
  saveLocalAuditLogs,
  saveLocalPassports,
  saveLocalQrTokens,
} from './lib/passport';
import {
  findActiveTokenForPassportCode,
  normalizePassportCode,
} from './lib/qrTagScanner';
import { toAuthorizedQrPassport } from './lib/qrPassportAccess';
import {
  buildUnifiedTreatmentEvents,
  getDefaultClinicServices,
  loadLocalAppointments,
  loadLocalChatAttachments,
  loadLocalClinics,
  loadLocalDoseLogs,
  loadLocalMedPlans,
  loadLocalMessages,
  loadLocalPackets,
  loadLocalServices,
  loadLocalThreads,
  saveLocalAppointments,
  saveLocalChatAttachments,
  saveLocalDoseLogs,
  saveLocalMedPlans,
  saveLocalMessages,
  saveLocalPackets,
  saveLocalServices,
  saveLocalThreads,
  type LocalChatMessage,
  type SourceRecordForCalendar,
} from './lib/careHub';
import type { ConfigurableHealthSummaryInput } from './lib/pdfExport';
import {
  buildBatchCalendarIcs,
  buildCalendarIcs,
  collectMedicalCalendarEvents,
} from './lib/icsExport';
import {
  buildConsultationPrepChatMessage,
  buildConsultationPrepSummaryNotes,
  createEmptyConsultPrepDraft,
  resolveAttendingClinicForPet,
  selectRecentConsultAntecedents,
} from './lib/consultPrep';
import { resolveAccessDecision, resolveInitialPortalMode, resolveProfileResolved } from './lib/accessControl';
import {
  EMPTY_ADMIN_PERMISSIONS,
  FULL_ADMIN_PERMISSIONS,
  normalizeAdminEmail,
  resolveEffectiveAdminSession,
  type AdminPermissions,
  type AdminTeamRole,
} from './lib/adminTeam';
import {
  CANONICAL_VERIFICATION_META,
  DEFAULT_SHARED_CATEGORIES,
  buildLongitudinalHealthProfile,
  detectDuplicateClinicalImport,
  isClinicVerifiedStatus,
  isHealthGrantActive,
  normalizeVerificationStatus,
  type DuplicateClinicalMatch,
  type ZoovioHealthProfile,
} from './lib/zoovioHealth';
import {
  buildInteroperabilityBundleV1,
  buildScopedHealthCsv,
} from './lib/interoperability';
import { attachBackupIntegrity } from './lib/backupIntegrity';
import type {
  PetBotContextPayload,
  PetBotNavigationTarget,
  PetBotOcrExtraction,
  PetBotOcrSaveDraft,
  PetBotPetContext,
  PetBotReminderDraft,
} from './lib/petbot';
import {
  auth,
  AUTH_INIT_MODE,
  consumeOAuthRedirectIntent,
  db,
  getRedirectResult,
  getCurrentAuthIdToken,
  googleProvider,
  handleFirestoreError,
  isBootstrapAdminUser,
  isVerifiedAuthUser,
  mapFirebaseAuthError,
  OperationType,
  PRIVACY_POLICY_VERSION,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithProviderSafe,
  signOutNativeOAuthSession,
  updateProfile,
} from './lib/firebase';
import {
  FIELD_LIMITS,
  type AccountType,
  type Appointment,
  type AuditActionType,
  type ChatAttachment,
  type ChatAttachmentType,
  type ChatHealthStatus,
  type ChatMessage,
  type ChatMessageType,
  type ChatThread,
  type Clinic,
  type ClinicInvite,
  type ClinicMembership,
  type ClinicService,
  type ClinicVetOp,
  type ClinicalAddendum,
  type ConsultPrepDraft,
  type DocumentAvailability,
  type DocumentType,
  type ExamConfirmation,
  type HealthAccessCategory,
  type HealthAccessGrant,
  type HealthAccessRequest,
  type HealthAuditEvent,
  type HealthGrantScope,
  type HospitalizationCase,
  type KardexAdministrationLog,
  type LostPetReport,
  type LostPetSighting,
  type MedicalRecord,
  type MedicationDoseLog,
  type MedicationPlan,
  type MedicationPlanStatus,
  type OwnerMedicationAdherenceLog,
  type OwnerPetEntry,
  type OwnerPetEntryType,
  type OwnerPrivacySettings,
  type PassportAccessLevel,
  type PassportAuditLog,
  type Pet,
  type PetBirthPrecision,
  type PetCollaborator,
  type PetCollaboratorRole,
  type PetDocument,
  type PetPassport,
  type PetProfileStatus,
  type PetSizeCategory,
  type PetSpecies,
  type ChatRole,
  type PortalMode,
  type ProvisionalLinkVerificationOptions,
  type ProvisionalPatientRecord,
  type PushPermissionStatus,
  type QrAccessToken,
  type QrPublicVisibility,
  type RecordCategory,
  type RecordStatus,
  type ScheduleBlockEntry,
  type ServiceCategory,
  type SharedPacket,
  type StructuredMedicationMeta,
  type UserProfile,
  type VetApprovalStatus,
  type VetRegistration,
  type VetRoleId,
  type VetStaffStatus,
} from './types/zoovioPet';

type DocCategoryLabel = 'Vacuna' | 'Examen' | 'Fórmula' | 'Historia clínica' | 'Otro';
type FilterCategoryLabel = '' | DocCategoryLabel | 'Consulta';

const DOC_CATEGORIES: DocCategoryLabel[] = [
  'Vacuna',
  'Examen',
  'Fórmula',
  'Historia clínica',
  'Otro',
];

const LABEL_TO_DOCTYPE: Record<DocCategoryLabel, DocumentType> = {
  Vacuna: 'carne_vacunas',
  Examen: 'laboratorio',
  Fórmula: 'formula',
  'Historia clínica': 'resumen_atencion',
  Otro: 'otro',
};

const DOCTYPE_TO_LABEL: Record<DocumentType, DocCategoryLabel> = {
  carne_vacunas: 'Vacuna',
  laboratorio: 'Examen',
  formula: 'Fórmula',
  resumen_atencion: 'Historia clínica',
  otro: 'Otro',
};

const LOCAL_STORAGE_KEY = 'petpass-demo-v1';
const THEME_STORAGE_KEY = 'petpass-theme';

type ThemeMode = 'light' | 'dark';

function loadStoredTheme(): ThemeMode {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

interface LocalEntry {
  id: string;
  kind?: 'visit';
  type: DocCategoryLabel | 'Consulta';
  title: string;
  date: string;
  clinic: string;
  weightKg?: number;
  notes?: string;
  followUp?: string;
  sample?: boolean;
  file?: { name: string; data: string };
}

interface LocalPet {
  id: string;
  name: string;
  species: PetSpecies;
  breed?: string;
  sex?: 'Hembra' | 'Macho';
  birth: string;
  weightKg?: number;
  microchip?: string;
  neutered?: boolean;
  photoUrl?: string;
  notes?: string;
  docs: LocalEntry[];
}

const DEFAULT_SEED_PETS: LocalPet[] = [
  {
    id: 'luna',
    name: 'Luna',
    species: 'Perro',
    birth: '2022-05',
    docs: [
      {
        id: 'sample',
        title: 'Vacuna antirrábica',
        type: 'Vacuna',
        date: '2026-08-12',
        clinic: 'Veterinaria de ejemplo',
        sample: true,
      },
      {
        id: 'pending',
        title: 'Examen de sangre',
        type: 'Examen',
        date: '2026-10-29',
        clinic: 'Veterinaria de ejemplo',
      },
    ],
  },
];

const MOBILE_OWNER_SHELL_ENABLED = isMobileOwnerShell(
  Capacitor,
  typeof window !== 'undefined' ? window.location.search : '',
);

function loadLocalPets(): LocalPet[] {
  if (MOBILE_OWNER_SHELL_ENABLED) return [];
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SEED_PETS);
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed as LocalPet[];
  } catch {
    // ignore storage errors
  }
  return structuredClone(DEFAULT_SEED_PETS);
}

function saveLocalPets(next: LocalPet[]) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

const ZOOVIO_HEALTH_GRANTS_KEY = 'zoovio-health-grants-v1';
const ZOOVIO_HEALTH_REQUESTS_KEY = 'zoovio-health-requests-v1';
const ZOOVIO_HEALTH_AUDIT_KEY = 'zoovio-health-audit-v1';
const ZOOVIO_CLINICAL_ADDENDA_KEY = 'zoovio-clinical-addenda-v1';
const ZOOVIO_OWNER_ADHERENCE_KEY = 'zoovio-owner-adherence-v1';
const ZOOVIO_OWNER_ENTRIES_KEY = 'zoovio-owner-entries-v1';
const ZOOVIO_COLLABORATORS_KEY = 'zoovio-collaborators-v1';
const ZOOVIO_LOST_REPORTS_KEY = 'zoovio-lost-reports-v1';
const ZOOVIO_LOST_SIGHTINGS_KEY = 'zoovio-lost-sightings-v1';
const ZOOVIO_PRIVACY_SETTINGS_KEY = 'zoovio-privacy-settings-v1';
const ZOOVIO_VET_OPS_KEY = 'zoovio_vet_ops_v1';

function loadStoredJsonArray<T>(key: string): T[] {
  if (MOBILE_OWNER_SHELL_ENABLED) return [];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function saveStoredJsonArray<T>(key: string, items: T[]) {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

interface UnifiedEntry {
  key: string;
  source: 'document' | 'record' | 'local';
  id: string;
  petId: string;
  petName: string;
  title: string;
  typeLabel: DocCategoryLabel | 'Consulta';
  date: string;
  clinic: string;
  statusLabel: string;
  weightKg?: number;
  notes?: string;
  followUp?: string;
  sample?: boolean;
  hasFile?: boolean;
  fileName?: string;
  fileDataUrl?: string;
  pendingSync?: boolean;
  facilityType?: VetFacilityType | 'sin_especificar';
  rawDoc?: PetDocument;
  rawRecord?: MedicalRecord;
  rawLocal?: LocalEntry;
}

const NO_WEIGHT_MARKER = '__no_weight__';
const NEXT_VACCINE_PREFIX = '__next_vaccine__:';

function extractNextVaccineFromNotes(notes?: string): string | undefined {
  if (!notes || !notes.startsWith(NEXT_VACCINE_PREFIX)) return undefined;
  const datePart = notes.slice(NEXT_VACCINE_PREFIX.length).trim();
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(datePart);
  return match ? match[1] : undefined;
}

interface PetVaccineAlertSummary {
  petId: string;
  petName: string;
  reasons: string[];
}

function getTodayUtcMs(): number {
  const now = new Date();
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
}

function parseIsoDayUtcMs(dateStr?: string): number | null {
  if (!dateStr) return null;
  const m = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function formatVaccineDueReason(title: string, dueDateStr: string, todayUtcMs: number): string | null {
  const dueUtcMs = parseIsoDayUtcMs(dueDateStr);
  if (dueUtcMs === null) return null;
  const diffDays = Math.round((dueUtcMs - todayUtcMs) / 86_400_000);
  if (diffDays > 30) return null;
  if (diffDays < 0) return `${title}: vacuna vencida (${formatClinicalDate(dueDateStr)})`;
  if (diffDays === 0) return `${title}: vence hoy (${formatClinicalDate(dueDateStr)})`;
  if (diffDays === 1) return `${title}: vence mañana (${formatClinicalDate(dueDateStr)})`;
  return `${title}: vence en ${diffDays} días (${formatClinicalDate(dueDateStr)})`;
}

function parseOptionalWeightKg(raw: string): { value: number | null; valid: boolean } {
  const trimmed = raw.trim().replace(',', '.');
  if (!trimmed) return { value: null, valid: true };
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num <= 0 || num > 250) {
    return { value: null, valid: false };
  }
  return { value: Math.round(num * 100) / 100, valid: true };
}

function formatWeightKg(weight?: number | null): string {
  if (typeof weight !== 'number' || !Number.isFinite(weight) || weight <= 0) return '';
  return `${Number(weight.toFixed(2))} kg`;
}

function extractWeightFromText(text?: string): number | undefined {
  if (!text) return undefined;
  const match = text.trim().match(/^(\d+(?:[.,]\d+)?)\s*kg$/i);
  if (!match) return undefined;
  const num = Number(match[1].replace(',', '.'));
  return Number.isFinite(num) && num > 0 && num <= 250 ? Math.round(num * 100) / 100 : undefined;
}

function displaySpecies(species: PetSpecies): string {
  return species === 'Otro' ? 'Otra' : species;
}

function displayBirth(birthDate: string): string {
  return !birthDate || birthDate === 'Sin fecha' ? '' : birthDate;
}

function triggerDownload(url: string, filename: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
}

function downloadTextFile(contents: string, filename: string) {
  const url = URL.createObjectURL(new Blob([contents], { type: 'text/plain;charset=utf-8' }));
  triggerDownload(url, filename);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyPlainTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback to textarea copy below
  }

  try {
    const helper = document.createElement('textarea');
    helper.value = text;
    helper.setAttribute('readonly', '');
    helper.style.position = 'fixed';
    helper.style.opacity = '0';
    helper.style.pointerEvents = 'none';
    document.body.appendChild(helper);
    helper.focus();
    helper.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(helper);
    return ok;
  } catch {
    return false;
  }
}

function ZoovioPetApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [criticalWrites] = useState(createCriticalWriteGate);
  const [signingIn, setSigningIn] = useState(false);
  const [authMessage, setAuthMessage] = useState('');
  const [authDiagnostic, setAuthDiagnostic] = useState<AuthDiagnosticState>(() => readAuthDiagnostic());
  const updateAuthDiagnostic = useCallback((patch: Partial<AuthDiagnosticState>) => {
    setAuthDiagnostic((prev) => writeAuthDiagnostic({ ...prev, init: AUTH_INIT_MODE, ...patch }));
  }, []);
  const selectedLoginProfileRef = useRef<AccountType>('owner');
  const explicitSignOutRef = useRef(false);
  const lastAuthUidRef = useRef<string | null>(null);
  // The Auth event UID is authoritative while auth.currentUser catches up.
  // A null event UID (logout) or a different UID (account switch) always rejects stale work.
  const isCurrentAccountSession = (expectedUid: string | null | undefined) =>
    MOBILE_OWNER_SHELL_ENABLED
      ? isCurrentAuthEventAccount(expectedUid, lastAuthUidRef.current, auth.currentUser?.uid)
      : isCurrentAccount(expectedUid, auth.currentUser?.uid);
  const pendingSmsDisplayNameRef = useRef<string>('');
  const routedUidRef = useRef<string | null>(null);
  const [verificationCheckVersion, setVerificationCheckVersion] = useState(0);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [refreshingVerification, setRefreshingVerification] = useState(false);
  const [cloudUserProfile, setCloudUserProfile] = useState<UserProfile | null>(null);
  const [cloudVetRegistration, setCloudVetRegistration] = useState<VetRegistration | null>(null);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [adminRole, setAdminRole] = useState<AdminTeamRole>('approvals');
  const [adminPermissions, setAdminPermissions] = useState<AdminPermissions>(EMPTY_ADMIN_PERMISSIONS);
  const [mobileRoleCheckFailed, setMobileRoleCheckFailed] = useState(false);
  const [userDocLoaded, setUserDocLoaded] = useState(false);
  const [vetRegDocLoaded, setVetRegDocLoaded] = useState(false);
  const [clinicsLoaded, setClinicsLoaded] = useState(false);
  const [adminChecked, setAdminChecked] = useState(false);

  // Local fallback store (only hydrated inside authenticated sessions if needed)
  const [localPets, setLocalPets] = useState<LocalPet[]>(() => loadLocalPets());
  const [activeLocalPetId, setActiveLocalPetId] = useState<string>(() => localPets[0]?.id || 'luna');

  // Cloud Firestore state (active when authenticated with Google)
  const [cloudPets, setCloudPets] = useState<Pet[]>([]);
  const [cloudPetsLoaded, setCloudPetsLoaded] = useState(false);
  // Continuidad: restaura la mascota activa tras recargar; se revalida contra
  // las mascotas autorizadas cargadas (si ya no existe, cae a la primera).
  const [activeCloudPetId, setActiveCloudPetId] = useState<string>(() => readNavigationContext()?.petId || '');
  useEffect(() => {
    if (activeCloudPetId) saveNavigationContext({ petId: activeCloudPetId });
  }, [activeCloudPetId]);
  const [cloudDataByPet, setCloudDataByPet] = useState<
    Record<string, { docs: PetDocument[]; records: MedicalRecord[] }>
  >({});

  const [theme, setTheme] = useState<ThemeMode>(() => loadStoredTheme());
  const [portalMode, setPortalMode] = useState<PortalMode>('owner');
  // Entrada demo solo por parámetro explícito no enlazado (?demo=owner|vet),
  // datos aislados; la ventana de acceso no muestra demostración ni piloto.
  const [demoRole, setDemoRole] = useState<'owner' | 'vet' | null>(() => {
    const demo = new URLSearchParams(window.location.search).get('demo');
    return demo === 'owner' || demo === 'vet' ? demo : null;
  });
  const [pilotTourOpen, setPilotTourOpen] = useState(false);
  const [pilotTourStepIndex, setPilotTourStepIndex] = useState(0);
  const [pilotSetupOpen, setPilotSetupOpen] = useState(false);
  const [pilotHelpOpen, setPilotHelpOpen] = useState(false);
  const [pilotFeedbackOpen, setPilotFeedbackOpen] = useState(false);
  const [ownerProfileOpen, setOwnerProfileOpen] = useState(false);
  const [savingOwnerProfile, setSavingOwnerProfile] = useState(false);
  const [legalPromptDismissed, setLegalPromptDismissed] = useState(false);
  const [cloudPilotOnboarding, setCloudPilotOnboarding] = useState<{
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
  } | null>(null);
  const [cloudPublishedLegalDocs, setCloudPublishedLegalDocs] = useState<
    Array<{
      id: string;
      docType: 'terminos_uso' | 'politica_privacidad' | 'consentimiento_piloto';
      version: string;
      title: string;
      summary: string;
      bodyMarkdown: string;
      status: 'borrador' | 'en_revision' | 'aprobado' | 'publicado' | 'archivado';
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
    }>
  >([]);
  const [cloudUserLegalAcceptances, setCloudUserLegalAcceptances] = useState<
    Array<{
      id: string;
      uid: string;
      docId: string;
      docType: 'terminos_uso' | 'politica_privacidad' | 'consentimiento_piloto';
      version: string;
      roleContext: 'owner' | 'vet' | 'admin';
      acceptedAtIso: string;
    }>
  >([]);
  const [cloudUserFeedback, setCloudUserFeedback] = useState<
    Array<{
      id: string;
      authorUid: string;
      authorName: string;
      portalMode: 'owner' | 'vet' | 'admin';
      moduleId: string;
      category: 'error' | 'usabilidad' | 'sugerencia' | 'contenido' | 'rendimiento';
      severity: 'baja' | 'media' | 'alta' | 'critica';
      status: 'nuevo' | 'en_revision' | 'resuelto' | 'descartado';
      title: string;
      description: string;
      stepsToReproduce?: string;
      createdAtIso: string;
      updatedAtIso: string;
    }>
  >([]);
  const sessionTrackedUidRef = useRef<string | null>(null);
  const lastTrackedModuleRef = useRef<string | null>(null);
  const [universalSearchOpen, setUniversalSearchOpen] = useState(false);
  const { mobileOpen: moduleDrawerOpen, setMobileOpen: setModuleDrawerOpen, docked: moduleDrawerDocked, expanded: moduleDrawerExpanded } = useModuleDrawerOpen();
  const [moduleDrawerCompact, setModuleDrawerCompact] = useState(() => {
    try { return typeof window !== 'undefined' && window.localStorage.getItem('zoovio.navigation.compact') === 'true'; }
    catch { return false; }
  });
  const moduleDrawerCompactRef = useRef(moduleDrawerCompact);
  moduleDrawerCompactRef.current = moduleDrawerCompact;
  useEffect(() => {
    try { window.localStorage.setItem('zoovio.navigation.compact', String(moduleDrawerCompact)); }
    catch { /* optional navigation preference */ }
  }, [moduleDrawerCompact]);
  const [adminConsoleOpen, setAdminConsoleOpen] = useState(false);
  const [adminConsoleSection, setAdminConsoleSection] = useState<'clinics' | 'owners' | 'participants' | 'metrics' | 'legal' | 'market' | 'team'>('clinics');
  const [tiendasOpen, setTiendasOpen] = useState(false);
  const [marketShoppingContext, setMarketShoppingContext] = useState<PetBotShoppingContextPayload | null>(null);
  const [ownerIntentModule, setOwnerIntentModule] = useState<'zoovio_pet' | 'zoovio_health' | null>(
    null
  );
  const [petBotTriggerNonce, setPetBotTriggerNonce] = useState(0);
  const [petBotModuleOpen, setPetBotModuleOpen] = useState(false);
  const [petBotToolsHost, setPetBotToolsHost] = useState<HTMLDivElement | null>(null);
  const [floatingOwnerChatScope, setFloatingOwnerChatScope] = useState<string | null>(null);
  const [vetChatDock, setVetChatDock] = useState<HTMLDivElement | null>(null);
  const [floatingVetChatOpen, setFloatingVetChatOpen] = useState(false);
  // Same authorized conversation, same in-memory draft in the page and floating window.
  const [ownerChatDrafts, setOwnerChatDrafts] = useState<DirectChatDrafts>({});
  const ownerChatSendingRef = useMemo(() => ({ current: false }), [user?.uid]);
  const setScopedOwnerChatDrafts: typeof setOwnerChatDrafts = useCallback(next => {
    if ((auth.currentUser?.uid || 'guest') === (user?.uid || 'guest')) setOwnerChatDrafts(next);
  }, [user?.uid]);
  useEffect(() => { setOwnerChatDrafts({}); }, [user?.uid]);
  const onPetBotViewOpenChange = useCallback((open: boolean) => {
    setPetBotModuleOpen(open);
    if (open) {
      setFloatingOwnerChatScope(null);
      setFloatingVetChatOpen(false);
    }
  }, []);
  useEffect(() => {
    setFloatingOwnerChatScope(null);
    setFloatingVetChatOpen(false);
    setPetBotTriggerNonce(0);
  }, [user?.uid, portalMode, adminConsoleOpen]);
  const [chatOpenRequest, setChatOpenRequest] = useState(0);
  const [chatResetNonce, setChatResetNonce] = useState(0);
  const chatRequestSequence = useRef(0);
  const [petBotMinimizeNonce, setPetBotMinimizeNonce] = useState(0);
  const handleChatRequestCompleted = useCallback((request: number) => {
    setChatOpenRequest((current) => current === request ? 0 : current);
  }, []);
  const [ownerConnectView, setOwnerConnectView] = useState<'reservas' | 'catalogo'>('reservas');
  const [appointmentRevealId, setAppointmentRevealId] = useState('');
  const [catalogOpenRequest, setCatalogOpenRequest] = useState(0);
  const catalogRequestSequence = useRef(0);
  const handleCatalogRequestCompleted = useCallback((request: number) => {
    setCatalogOpenRequest((current) => current === request ? 0 : current);
  }, []);
  const [showHistoryFilters, setShowHistoryFilters] = useState(false);
  const [zoovioPetSection, setZoovioPetSection] = useState<ZoovioPetSectionId>('resumen');
  const [zoovioVetSection, setZoovioVetSection] = useState<ZoovioVetSectionId>('dashboard');
  const [navState, dispatchNav] = useReducer(
    workspaceNavigationReducer,
    undefined,
    createInitialWorkspaceNavState
  );
  const ownerTab = navState.activeTab;
  const [identificationReveal, requestIdentificationReveal] = useReducer((request: number) => request + 1, 0);
  const expedienteViewMode = navState.expedienteView;
  const setExpedienteViewMode = useCallback((view: ExpedienteViewMode) => {
    dispatchNav({ type: 'SELECT_EXPEDIENTE_VIEW', view });
  }, []);
  const [timelineExternalSearch, setTimelineExternalSearch] = useState<{
    query: string;
    nonce: number;
  } | null>(null);
  const [highlightedEntryKey, setHighlightedEntryKey] = useState('');
  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    fileName: string;
    mimeType: string;
    fileDataUrl: string;
    notes?: string;
    workspaceScope: string;
  } | null>(null);
  const pendingWorkspaceScroll = useRef<(() => void) | null>(null);
  const cancelWorkspaceReveal = useCallback(() => pendingWorkspaceScroll.current?.(), []);
  const scrollElementIntoViewCleanly = useCallback((elementId: string, focus = false) => {
    cancelWorkspaceReveal();
    pendingWorkspaceScroll.current = queueWorkspaceReveal(() => document.getElementById(elementId), focus);
  }, [cancelWorkspaceReveal]);
  useEffect(() => cancelWorkspaceReveal, [user?.uid, portalMode, cancelWorkspaceReveal]);


  const navigateOwnerTab = useCallback(
    (nextTab: OwnerWorkspaceTab | 'timeline', connectView: 'reservas' | 'catalogo' = 'reservas') => {
      setOwnerConnectView(connectView);
      setCatalogOpenRequest(0);
      cancelWorkspaceReveal();
      if (nextTab === 'chat') {
        setFloatingOwnerChatScope(null);
        setOwnerIntentModule(null);
        setChatResetNonce((previous) => previous + 1);
        setChatOpenRequest(++chatRequestSequence.current);
      } else {
        setChatOpenRequest(0);
      }
      dispatchNav({ type: 'SELECT_OWNER_TAB', target: nextTab === 'chat' ? 'reservas' : nextTab });
      if (nextTab === 'pasaporte') requestIdentificationReveal();
      if (nextTab === 'timeline') {
        setZoovioPetSection('expediente');
        scrollElementIntoViewCleanly('expedienteSection');
      } else if (nextTab !== 'inicio') {
        setZoovioPetSection(mapOwnerTabToDefaultSection(nextTab));
        if (nextTab === 'tratamientos') scrollElementIntoViewCleanly('medAdherenceTitle', true);
        if (nextTab === 'reservas' && connectView !== 'catalogo') scrollElementIntoViewCleanly('appointmentsListTitle', true);
      }
    },
    [cancelWorkspaceReveal, scrollElementIntoViewCleanly]
  );

  const openOwnerDirectChat = useCallback(() => {
    navigateOwnerTab('chat');
  }, [navigateOwnerTab]);

  const preloadOwnerSection = (section: ZoovioPetSectionId) => {
    switch (section) {
      case 'resumen': ZoovioPetDashboard.preload(); break;
      case 'mascotas': PetManagementSection.preload(); break;
      case 'expediente': ZoovioHealthWorkspace.preload(); break;
      case 'prevencion': OwnerPreventiveHealthView.preload(); break;
      case 'tratamientos': TreatmentsRemindersSection.preload(); break;
      case 'reservas_chat': BookingsServicesSection.preload(); DirectChatSection.preload(); break;
      case 'calendario': CareCalendarNotificationsSection.preload(); break;
      case 'documentos_seguros': DocumentsInsurancePrivacySection.preload(); break;
    }
  };

  const handleSelectZoovioPetSection = useCallback(
    (section: ZoovioPetSectionId, reveal = true) => {
      setAppointmentRevealId('');
      cancelWorkspaceReveal();
      setOwnerConnectView('reservas');
      setCatalogOpenRequest(0);
      setChatOpenRequest(0);
      if (section === 'adopciones') {
        setPetBotTriggerNonce(0);
        if (petBotModuleOpen) {
          setPetBotMinimizeNonce((prev) => prev + 1);
        }
        setFloatingOwnerChatScope(null);
      }
      setAdminConsoleOpen(false);
      setTiendasOpen(false);
      setPortalMode('owner');
      setZoovioPetSection(section);
      if (section === 'expediente') {
        setOwnerIntentModule('zoovio_health');
      } else {
        setOwnerIntentModule('zoovio_pet');
      }
      const mappedTab = mapSectionToOwnerTab(section);
      dispatchNav({ type: 'SELECT_OWNER_TAB', target: mappedTab });
      if (!reveal) return;
      if (section === 'expediente') {
        scrollElementIntoViewCleanly('expedienteSection');
      } else if (section === 'pasaporte') {
        requestIdentificationReveal();
      } else if (section === 'tratamientos') {
        scrollElementIntoViewCleanly('medAdherenceTitle', true);
      } else if (section === 'reservas_chat') {
        scrollElementIntoViewCleanly('appointmentsListTitle', true);
      } else if (section === 'adopciones') {
        scrollElementIntoViewCleanly('zaHeading');
      }
    },
    [cancelWorkspaceReveal, petBotModuleOpen, scrollElementIntoViewCleanly]
  );

  useEffect(() => {
    if (!highlightedEntryKey) return;
    const timer = window.setTimeout(() => setHighlightedEntryKey(''), 2800);
    return () => window.clearTimeout(timer);
  }, [highlightedEntryKey]);
  const [publicPassportTokenId, setPublicPassportTokenId] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('passport')?.trim() || '';
  });
  const [publicLostReportId, setPublicLostReportId] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('lost')?.trim() || '';
  });

  // Passports, QR tokens & audit logs (synced with localStorage in guest mode or Firestore when signed in)
  const [localPassports, setLocalPassports] = useState<Record<string, PetPassport>>(() =>
    MOBILE_OWNER_SHELL_ENABLED ? {} : loadLocalPassports()
  );
  const [localQrTokens, setLocalQrTokens] = useState<QrAccessToken[]>(() =>
    MOBILE_OWNER_SHELL_ENABLED ? [] : loadLocalQrTokens()
  );
  const [localAuditLogs, setLocalAuditLogs] = useState<PassportAuditLog[]>(() =>
    MOBILE_OWNER_SHELL_ENABLED ? [] : loadLocalAuditLogs()
  );
  const [cloudPassports, setCloudPassports] = useState<Record<string, PetPassport>>({});
  const [cloudQrTokens, setCloudQrTokens] = useState<QrAccessToken[]>([]);
  const [cloudAuditLogs, setCloudAuditLogs] = useState<PassportAuditLog[]>([]);

  // Vet portal, bookings, treatments & direct chat state (Cloud + Guest localStorage)
  const [clinics, setClinics] = useState<Clinic[]>([]);
  const [directoryClinics, setDirectoryClinics] = useState<Clinic[]>([]);
  const [cloudActiveServices, setCloudActiveServices] = useState<ClinicService[]>([]);
  const [vetOwnedServices, setVetOwnedServices] = useState<ClinicService[]>([]);
  const [ownerAppointments, setOwnerAppointments] = useState<Appointment[]>([]);
  const [vetAppointments, setVetAppointments] = useState<Appointment[]>([]);
  const [ownerPackets, setOwnerPackets] = useState<SharedPacket[]>([]);
  const [vetPackets, setVetPackets] = useState<SharedPacket[]>([]);
  const [cloudMedPlans, setCloudMedPlans] = useState<MedicationPlan[]>([]);
  const [vetMedPlans, setVetMedPlans] = useState<MedicationPlan[]>([]);
  const [cloudDoseLogsByPlan, setCloudDoseLogsByPlan] = useState<Record<string, MedicationDoseLog[]>>({});
  const [vetDoseLogsByPlan, setVetDoseLogsByPlan] = useState<Record<string, MedicationDoseLog[]>>({});
  const [ownerChatThreads, setOwnerChatThreads] = useState<ChatThread[]>([]);
  const [ownerAdoptionPublisherThreads, setOwnerAdoptionPublisherThreads] = useState<ChatThread[]>([]);
  const [selectedOwnerThreadId, setSelectedOwnerThreadId] = useState('');
  const [ownerThreadMessages, setOwnerThreadMessages] = useState<ChatMessage[]>([]);
  const [ownerThreadAttachments, setOwnerThreadAttachments] = useState<ChatAttachment[]>([]);
  const [vetThreads, setVetThreads] = useState<ChatThread[]>([]);
  const [vetAdoptionInquirerThreads, setVetAdoptionInquirerThreads] = useState<ChatThread[]>([]);
  const [selectedVetThreadId, setSelectedVetThreadId] = useState('');
  const [vetChatOpenRequest, setVetChatOpenRequest] = useState(0);
  const [vetThreadMessages, setVetThreadMessages] = useState<ChatMessage[]>([]);
  const [vetThreadAttachments, setVetThreadAttachments] = useState<ChatAttachment[]>([]);
  const [chatReadVersion, setChatReadVersion] = useState(0);

  // Guest localStorage state for C, D, E
  const [localClinics] = useState<Clinic[]>(() => MOBILE_OWNER_SHELL_ENABLED ? [] : loadLocalClinics());
  const [localServices, setLocalServices] = useState<ClinicService[]>(() => MOBILE_OWNER_SHELL_ENABLED ? [] : loadLocalServices());
  const [localAppointments, setLocalAppointments] = useState<Appointment[]>(() =>
    MOBILE_OWNER_SHELL_ENABLED ? [] : loadLocalAppointments()
  );
  const [localPackets, setLocalPackets] = useState<SharedPacket[]>(() => MOBILE_OWNER_SHELL_ENABLED ? [] : loadLocalPackets());
  const [localMedPlans, setLocalMedPlans] = useState<MedicationPlan[]>(() => MOBILE_OWNER_SHELL_ENABLED ? [] : loadLocalMedPlans());
  const [localDoseLogs, setLocalDoseLogs] = useState<MedicationDoseLog[]>(() =>
    MOBILE_OWNER_SHELL_ENABLED ? [] : loadLocalDoseLogs()
  );
  const [localChatThreads, setLocalChatThreads] = useState<ChatThread[]>(() => MOBILE_OWNER_SHELL_ENABLED ? [] : loadLocalThreads());
  const [localChatMessages, setLocalChatMessages] = useState<LocalChatMessage[]>(() =>
    MOBILE_OWNER_SHELL_ENABLED ? [] : loadLocalMessages()
  );
  const [localChatAttachments, setLocalChatAttachments] = useState<ChatAttachment[]>(() =>
    MOBILE_OWNER_SHELL_ENABLED ? [] : loadLocalChatAttachments()
  );

  // Zoovio Health longitudinal core, grants, addenda & owner adherence state
  const [localHealthGrants, setLocalHealthGrants] = useState<HealthAccessGrant[]>(() =>
    loadStoredJsonArray<HealthAccessGrant>(ZOOVIO_HEALTH_GRANTS_KEY)
  );
  const [localHealthRequests, setLocalHealthRequests] = useState<HealthAccessRequest[]>(() =>
    loadStoredJsonArray<HealthAccessRequest>(ZOOVIO_HEALTH_REQUESTS_KEY)
  );
  const [localHealthAuditLogs, setLocalHealthAuditLogs] = useState<HealthAuditEvent[]>(() =>
    loadStoredJsonArray<HealthAuditEvent>(ZOOVIO_HEALTH_AUDIT_KEY)
  );
  const [localClinicalAddenda, setLocalClinicalAddenda] = useState<ClinicalAddendum[]>(() =>
    loadStoredJsonArray<ClinicalAddendum>(ZOOVIO_CLINICAL_ADDENDA_KEY)
  );
  const [localOwnerAdherenceLogs, setLocalOwnerAdherenceLogs] = useState<
    OwnerMedicationAdherenceLog[]
  >(() => loadStoredJsonArray<OwnerMedicationAdherenceLog>(ZOOVIO_OWNER_ADHERENCE_KEY));

  const [cloudHealthGrants, setCloudHealthGrants] = useState<HealthAccessGrant[]>([]);
  const [vetHealthGrants, setVetHealthGrants] = useState<HealthAccessGrant[]>([]);
  const [cloudHealthRequests, setCloudHealthRequests] = useState<HealthAccessRequest[]>([]);
  const [vetHealthRequests, setVetHealthRequests] = useState<HealthAccessRequest[]>([]);
  const [cloudHealthAuditLogs, setCloudHealthAuditLogs] = useState<HealthAuditEvent[]>([]);
  const [grantedCloudPetsRaw, setGrantedCloudPets] = useState<Pet[]>([]);
  const [grantedCloudPassportsRaw, setGrantedCloudPassports] = useState<Record<string, PetPassport>>({});
  const [grantedCloudDataByPetRaw, setGrantedCloudDataByPet] = useState<
    Record<string, { docs: PetDocument[]; records: MedicalRecord[] }>
  >({});
  const [cloudAddendaByRecordId, setCloudAddendaByRecordId] = useState<
    Record<string, ClinicalAddendum[]>
  >({});
  const [cloudOwnerAdherenceLogsByPlan, setCloudOwnerAdherenceLogsByPlan] = useState<
    Record<string, OwnerMedicationAdherenceLog[]>
  >({});
  const [vetOwnerAdherenceLogsByPlan, setVetOwnerAdherenceLogsByPlan] = useState<
    Record<string, OwnerMedicationAdherenceLog[]>
  >({});
  const [localVetOps, setLocalVetOps] = useState<ClinicVetOp[]>(() =>
    loadStoredJsonArray<ClinicVetOp>(ZOOVIO_VET_OPS_KEY)
  );
  const [cloudVetOps, setCloudVetOps] = useState<ClinicVetOp[]>([]);
  const [userClinicMemberships, setUserClinicMemberships] = useState<ClinicMembership[]>([]);
  const [clinicRosterMemberships, setClinicRosterMemberships] = useState<ClinicMembership[]>([]);
  const [userClinicInvites, setUserClinicInvites] = useState<ClinicInvite[]>([]);
  const [clinicRosterInvites, setClinicRosterInvites] = useState<ClinicInvite[]>([]);
  const [linkedVetClinic, setLinkedVetClinic] = useState<Clinic | null>(null);
  const [linkedVetRegistration, setLinkedVetRegistration] = useState<VetRegistration | null>(null);
  const [membershipsLoaded, setMembershipsLoaded] = useState(false);

  const [ownerCareTarget, setOwnerCareTarget] = useState<ClinicalFollowUp | null>(null);
  const [healthWorkspaceSection, setHealthWorkspaceSection] =
    useState<ZoovioHealthSectionId>('resumen');
  const [healthDrawerRequest, setHealthDrawerRequest] = useState<{
    petId: string;
    section: 'documentos' | 'historial';
  } | null>(null);
  const clearHealthDrawerRequest = useCallback(() => setHealthDrawerRequest(null), []);
  const [addendumTarget, setAddendumTarget] = useState<AddendumTargetRecord | null>(null);
  const [shareModalState, setShareModalState] = useState<{
    open: boolean;
    mode: HealthModalInitialMode;
  }>({ open: false, mode: 'grant' });

  const [searchQuery, setSearchQuery] = useState('');
  const [historyPetFilter, setHistoryPetFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<FilterCategoryLabel>('');
  const [facilityFilter, setFacilityFilter] = useState<VetFacilityFilter>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  // Progressive pet modal, configurable summary modal, auth modal & consultation prep modal
  const [petWizardOpen, setPetWizardOpen] = useState(false);
  const [petWizardMode, setPetWizardMode] = useState<'create' | 'edit'>('create');
  const [petWizardStep, setPetWizardStep] = useState<1 | 2 | 3>(1);
  const [savingWizardPet, setSavingWizardPet] = useState(false);
  const [summaryModalOpen, setSummaryModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalView, setAuthModalView] = useState<AuthModalView>('register');
  const [authModalAccountType, setAuthModalAccountType] = useState<AccountType>('owner');
  const [authModalRecoveryEmail, setAuthModalRecoveryEmail] = useState('');
  const [prepareConsultOpen, setPrepareConsultOpen] = useState(false);
  const [prepareConsultSourcePetId, setPrepareConsultSourcePetId] = useState('');
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [emergencyQrOpen, setEmergencyQrOpen] = useState(false);
  const [emergencyQrGate] = useState(createLatestOperationGate);
  const [emergencyQrToken, setEmergencyQrToken] = useState<QrAccessToken | null>(null);
  const [creatingEmergencyQr, setCreatingEmergencyQr] = useState(false);
  const [emergencyQrError, setEmergencyQrError] = useState('');
  const [ocrReviewOpen, setOcrReviewOpen] = useState(false);
  const [ocrReviewDraft, setOcrReviewDraft] = useState<PetBotOcrSaveDraft | null>(null);
  const [ocrAnalyzing, setOcrAnalyzing] = useState(false);
  const [ocrSaving, setOcrSaving] = useState(false);
  const [ocrReviewError, setOcrReviewError] = useState('');
  const historialOcrInputRef = useRef<HTMLInputElement | null>(null);
  const [consultPrepByPet, setConsultPrepByPet] = useState<Record<string, ConsultPrepDraft>>({});
  const consultPrepSendMemory = useRef(new Map<string, ConsultPrepSendIntent>());
  useEffect(() => {
    consultPrepSendMemory.current = new Map();
    setConsultPrepByPet({});
    setPrepareConsultOpen(false);
    setPrepareConsultSourcePetId('');
  }, [user?.uid]);

  // Offline localStorage cache, FIFO sync outbox & FCM push notifications UI state
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [syncOutbox, setSyncOutboxState] = useState<SyncOperation[]>([]);
  const syncQueueRef = useRef<SyncOperation[]>([]);
  const unsavedOutboxRef = useRef(new Map<string, Map<string, SyncOperation>>());
  const setSyncOutbox = useCallback((value: SyncOperation[] | ((prev: SyncOperation[]) => SyncOperation[])) => {
    const next = typeof value === "function" ? value(syncQueueRef.current) : value;
    syncQueueRef.current = next;
    setSyncOutboxState(next);
  }, []);
  const [isSyncingOutbox, setIsSyncingOutbox] = useState(false);
  const [lastSyncedAtIso, setLastSyncedAtIso] = useState('');
  const [syncErrorNotice, setSyncErrorNotice] = useState('');
  const [cachedMessagesByThread, setCachedMessagesByThread] = useState<
    Record<string, ChatMessage[]>
  >({});
  const [cachedAttachmentsByThread, setCachedAttachmentsByThread] = useState<
    Record<string, ChatAttachment[]>
  >({});
  const [ownerExamConfirmations, setOwnerExamConfirmations] = useState<ExamConfirmation[]>([]);
  const [localOwnerEntries, setLocalOwnerEntries] = useState<OwnerPetEntry[]>(() =>
    loadStoredJsonArray<OwnerPetEntry>(ZOOVIO_OWNER_ENTRIES_KEY)
  );
  const [cloudOwnerEntries, setCloudOwnerEntries] = useState<OwnerPetEntry[]>([]);
  const [localCollaborators, setLocalCollaborators] = useState<PetCollaborator[]>(() =>
    loadStoredJsonArray<PetCollaborator>(ZOOVIO_COLLABORATORS_KEY)
  );
  const [cloudOwnedCollaborators, setCloudOwnedCollaborators] = useState<PetCollaborator[]>([]);
  const [cloudReceivedCollaborators, setCloudReceivedCollaborators] = useState<PetCollaborator[]>([]);
  const [localLostReports, setLocalLostReports] = useState<LostPetReport[]>(() =>
    loadStoredJsonArray<LostPetReport>(ZOOVIO_LOST_REPORTS_KEY)
  );
  const [cloudLostReports, setCloudLostReports] = useState<LostPetReport[]>([]);
  const [localLostSightings, setLocalLostSightings] = useState<LostPetSighting[]>(() =>
    loadStoredJsonArray<LostPetSighting>(ZOOVIO_LOST_SIGHTINGS_KEY)
  );
  const [cloudSightingsByReportId, setCloudSightingsByReportId] = useState<
    Record<string, LostPetSighting[]>
  >({});
  const [localPrivacySettings, setLocalPrivacySettings] = useState<OwnerPrivacySettings>(() => {
    if (MOBILE_OWNER_SHELL_ENABLED) return createDefaultOwnerPrivacySettings('guest');
    try {
      const raw = localStorage.getItem(ZOOVIO_PRIVACY_SETTINGS_KEY);
      if (raw) {
        return {
          ...createDefaultOwnerPrivacySettings('guest'),
          ...(JSON.parse(raw) as Partial<OwnerPrivacySettings>),
        };
      }
    } catch {
      // ignore storage errors
    }
    return createDefaultOwnerPrivacySettings('guest');
  });
  const [cloudPrivacySettings, setCloudPrivacySettings] = useState<OwnerPrivacySettings | null>(null);
  const analyticsConsentRef = useRef<AnalyticsConsent | null>(null);
  const [analyticsConsentUid, setAnalyticsConsentUid] = useState('');
  const [pushAlertsOpen, setPushAlertsOpen] = useState(false);
  const [alertPreference, setAlertPreference] = useState<{uid:string;enabled:boolean}|null>(null);
  const [guestPushPermission, setGuestPushPermission] = useState<PushPermissionStatus>(() =>
    getBrowserPermissionStatus()
  );
  const [guestPushNotice, setGuestPushNotice] = useState<string | null>(null);
  const syncInFlightRef = useRef<symbol | null>(null);
  const hydratedUidRef = useRef<string | null>(null);
  const syncRetryCountRef = useRef(0);
  const syncBlockedRef = useRef(false);
  const syncNextAttemptRef = useRef(0);
  const latestSnapshotRef = useRef<CloudSnapshotCache | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      setPublicPassportTokenId(params.get('passport')?.trim() || '');
      setPublicLostReportId(params.get('lost')?.trim() || '');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useLayoutEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', isDark ? 'dark' : 'only light');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', isDark ? '#366650' : '#43765d');
    }
  }, [theme]);

  // Dialog refs
  const docDialogRef = useRef<HTMLDialogElement | null>(null);
  const [documentDraftFile, setDocumentDraftFile] = useState<File | null>(null);
  const visitDialogRef = useRef<HTMLDialogElement | null>(null);
  const quickSummaryDialogRef = useRef<HTMLDialogElement | null>(null);
  const [quickSummaryCopyStatus, setQuickSummaryCopyStatus] = useState('');
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [selectedWeightPointKey, setSelectedWeightPointKey] = useState<string | null>(null);

  // Doc dialog form state
  const [editingEntry, setEditingEntry] = useState<UnifiedEntry | null>(null);
  const [docTargetPetId, setDocTargetPetId] = useState('');
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<DocCategoryLabel>('Vacuna');
  const [docDate, setDocDate] = useState('');
  const [docClinic, setDocClinic] = useState('');
  const [docFacilityType, setDocFacilityType] = useState<VetFacilitySelection>('auto');
  const [docNextVaccineDate, setDocNextVaccineDate] = useState('');
  const [docVaccineProtocolId, setDocVaccineProtocolId] = useState<VaccineProtocolId>('rabia');
  const [docVaccineRegimen, setDocVaccineRegimen] = useState<VaccineDoseRegimen>('estandar');
  const [docManualNextVaccine, setDocManualNextVaccine] = useState(false);
  const [docError, setDocError] = useState('');
  const [savingDoc, setSavingDoc] = useState(false);
  const docFileInputRef = useRef<HTMLInputElement | null>(null);

  // Visit dialog form state
  const [editingVisitEntry, setEditingVisitEntry] = useState<UnifiedEntry | null>(null);
  const [visitDate, setVisitDate] = useState('');
  const [visitTitle, setVisitTitle] = useState('');
  const [visitClinic, setVisitClinic] = useState('');
  const [visitFacilityType, setVisitFacilityType] = useState<VetFacilitySelection>('auto');
  const [visitWeight, setVisitWeight] = useState('');
  const [visitNotes, setVisitNotes] = useState('');
  const [visitFollowUp, setVisitFollowUp] = useState('');
  const [visitError, setVisitError] = useState('');
  const [savingVisit, setSavingVisit] = useState(false);
  const [savingManualWeight, setSavingManualWeight] = useState(false);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);


  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
    };
  }, []);

  const handleRefreshEmailVerification = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      setVerificationCheckVersion((v) => v + 1);
    } catch {
      // ignore transient reload errors
    }
  }, []);

  const isEmailVerified = useMemo(() => {
    const activeUser = auth.currentUser?.uid === user?.uid ? auth.currentUser : user;
    return isVerifiedAuthUser(activeUser);
  }, [user, verificationCheckVersion]);

  // Resolve the platform before any role-scoped effect can create a listener.
  const mobileOwnerShellActive = MOBILE_OWNER_SHELL_ENABLED;
  const mobileOwnerDataAccessAllowed = canInitializeOwnerData({
    nativeShell: mobileOwnerShellActive,
    hasUser: Boolean(user && authReady),
    emailVerified: isEmailVerified,
    profileResolved: Boolean(userDocLoaded && adminChecked),
    isAdmin: isAdminUser || mobileRoleCheckFailed || isBootstrapAdminUser(user),
    accountType: mobileRoleCheckFailed ? null : (cloudUserProfile?.accountType ?? null),
  });
  const mobileNonOwnerDataAccessAllowed = canInitializeNonOwnerData(mobileOwnerShellActive);

  useEffect(() => {
    if (!authReady || !user || !isEmailVerified || publicPassportTokenId) return;
    if (typeof window === 'undefined') return;
    const token = new URLSearchParams(window.location.search).get('passport')?.trim() || '';
    if (token) setPublicPassportTokenId(token);
  }, [authReady, user, isEmailVerified, publicPassportTokenId]);

  // Complete any OAuth redirect sign-in fallback (used when browsers block popups in top-level windows)
  const redirectCheckedRef = useRef(false);
  useEffect(() => {
    if (redirectCheckedRef.current) return;
    redirectCheckedRef.current = true;
    // Native owner sign-in intentionally exposes email/password only. Never consume
    // a stale browser OAuth redirect intent inside the Capacitor WebView.
    if (MOBILE_OWNER_SHELL_ENABLED) return;
    const intent = consumeOAuthRedirectIntent();
    if (intent) {
      selectedLoginProfileRef.current = intent.role;
    }
    getRedirectResult(auth)
      .then((result) => {
        if (!result?.user) {
          if (intent && !auth.currentUser && !lastAuthUidRef.current) {
            updateAuthDiagnostic({
              lastEvent: 'oauth-redirect-empty',
              hasUser: false,
              currentUser: false,
              errorCode: 'auth/redirect-storage-blocked',
            });
            setAuthMessage(
              mapFirebaseAuthError({
                code: 'auth/redirect-storage-blocked',
                message: 'No redirect result persisted',
              })
            );
          }
          return;
        }
        const providerLabel =
          intent?.providerName === 'microsoft'
            ? 'Microsoft'
            : intent?.providerName === 'facebook'
            ? 'Facebook'
            : 'Google';
        if (!isVerifiedAuthUser(result.user) && result.user.email) {
          void sendEmailVerification(result.user).catch(() => {});
          setAuthMessage(
            `Sesión iniciada con ${providerLabel}. Verifica tu correo electrónico (${result.user.email}) para habilitar tu historial clínico.`
          );
        }
      })
      .catch((err) => {
        setAuthMessage(mapFirebaseAuthError(err));
      });
  }, []);

  // Auth listener & user profile bootstrap (+ immediate offline localStorage cache hydration)
  useEffect(() => {
    auth.languageCode = 'es';
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      // El payload del listener es la fuente autoritativa: auth.currentUser
      // puede ir rezagado tras el popup entre dominios y descartar aquí el
      // evento dejaba la app en login sin error (sesión creada pero nunca
      // aplicada). Las operaciones async siguen validando cuenta vigente.
      if (!firebaseUser && lastAuthUidRef.current && !explicitSignOutRef.current) {
        setAuthMessage('Tu sesión se cerró inesperadamente (auth/session-lost). Vuelve a iniciar sesión; si se repite, permite cookies/almacenamiento para este sitio.');
        updateAuthDiagnostic({ lastEvent: 'auth-null-after-user', hasUser: false, currentUser: Boolean(auth.currentUser), errorCode: 'auth/session-lost' });
      } else {
        updateAuthDiagnostic({
          lastEvent: firebaseUser ? 'auth-user' : 'auth-null',
          hasUser: Boolean(firebaseUser),
          currentUser: Boolean(auth.currentUser),
          emailVerified: firebaseUser?.emailVerified === true,
          bootstrapAdmin: isBootstrapAdminUser(firebaseUser),
          errorCode: firebaseUser ? '' : undefined,
        });
      }
      if (firebaseUser) explicitSignOutRef.current = false;
      lastAuthUidRef.current = firebaseUser?.uid ?? null;
      setUser(firebaseUser);
      setAuthReady(true);

      // Reset account-scoped state before hydrating a different account. No previous
      // account's clinical data, permissions or selected records should be reused.
      if (!firebaseUser || hydratedUidRef.current !== firebaseUser.uid) {
        syncInFlightRef.current = null;
        setIsSyncingOutbox(false);
        setPreviewDoc(null);
        setCloudPets([]);
        setCloudPetsLoaded(false);
        setActiveCloudPetId('');
        setCloudDataByPet({});
        setCloudUserProfile(null);
        setCloudVetRegistration(null);
        setIsAdminUser(false);
        setAdminRole('approvals');
        setAdminPermissions(EMPTY_ADMIN_PERMISSIONS);
        setMobileRoleCheckFailed(false);
        setUserDocLoaded(false);
        setVetRegDocLoaded(false);
        setClinicsLoaded(false);
        setAdminChecked(false);
        setSyncOutbox([]);
        setCachedMessagesByThread({});
        setCachedAttachmentsByThread({});
        setOwnerExamConfirmations([]);
        setCloudPilotOnboarding(null);
        setCloudPublishedLegalDocs([]);
        setCloudUserLegalAcceptances([]);
        setCloudUserFeedback([]);
        sessionTrackedUidRef.current = null;
        lastTrackedModuleRef.current = null;
        hydratedUidRef.current = null;
        routedUidRef.current = null;
        setCloudPassports({});
        setCloudQrTokens([]);
        setCloudAuditLogs([]);
        setClinics([]);
        setDirectoryClinics([]);
        setCloudActiveServices([]);
        setVetOwnedServices([]);
        setOwnerAppointments([]);
        setVetAppointments([]);
        setOwnerPackets([]);
        setVetPackets([]);
        setCloudMedPlans([]);
        setVetMedPlans([]);
        setCloudDoseLogsByPlan({});
        setVetDoseLogsByPlan({});
        setOwnerChatThreads([]);
        setOwnerAdoptionPublisherThreads([]);
        setVetThreads([]);
        setVetAdoptionInquirerThreads([]);
        setOwnerThreadMessages([]);
        setVetThreadMessages([]);
        setOwnerThreadAttachments([]);
        setVetThreadAttachments([]);
        setSelectedOwnerThreadId('');
        setSelectedVetThreadId('');
        setCloudHealthGrants([]);
        setVetHealthGrants([]);
        setCloudHealthRequests([]);
        setVetHealthRequests([]);
        setCloudHealthAuditLogs([]);
        setGrantedCloudPets([]);
        setGrantedCloudPassports({});
        setGrantedCloudDataByPet({});
        setCloudAddendaByRecordId({});
        setCloudOwnerAdherenceLogsByPlan({});
        setVetOwnerAdherenceLogsByPlan({});
        setCloudVetOps([]);
        setUserClinicMemberships([]);
        setClinicRosterMemberships([]);
        setUserClinicInvites([]);
        setClinicRosterInvites([]);
        setLinkedVetClinic(null);
        setLinkedVetRegistration(null);
        setMembershipsLoaded(false);
        setCloudOwnerEntries([]);
        setCloudOwnedCollaborators([]);
        setCloudReceivedCollaborators([]);
        setCloudLostReports([]);
        setCloudSightingsByReportId({});
        setCloudPrivacySettings(null);
        setAdminConsoleOpen(false);
        setUniversalSearchOpen(false);
        setPushAlertsOpen(false);
        setPetWizardOpen(false);
        setEditingEntry(null);
        setEditingVisitEntry(null);
        setPrepareConsultOpen(false);
        setConsultPrepByPet({});
        setPrepareConsultSourcePetId('');
        setOwnerCareTarget(null);
        setLastSyncedAtIso('');
        setSyncErrorNotice('');
        setStatusMessage('');
        latestSnapshotRef.current = null;
        consultPrepSendMemory.current = new Map();
        docDialogRef.current?.close();
        visitDialogRef.current?.close();
        if (!firebaseUser) return;
      }

      // On native builds, do not hydrate mixed-role local snapshots before the server has
      // confirmed the owner's role. Native offline persistence stays disabled until it
      // can be backed by secure storage and a role-scoped cache.
      if (hydratedUidRef.current !== firebaseUser.uid) {
        hydratedUidRef.current = firebaseUser.uid;
        syncBlockedRef.current = false;
        syncRetryCountRef.current = 0;
        syncNextAttemptRef.current = 0;
        if (mobileOwnerShellActive) {
          setSyncOutbox([]);
        } else {
        const restored = readSyncOutbox(firebaseUser.uid);
        setSyncOutbox(restored.operations);
        if (restored.unreadable) setSyncErrorNotice('Hay cambios locales que no se pudieron leer. Se conservan para revisión.');

        const cached = loadCloudSnapshot(firebaseUser.uid);
        if (cached) {
          if (cached.userProfile) {
            setCloudUserProfile(cached.userProfile);
            setUserDocLoaded(true);
          }
          if (cached.vetRegistration !== undefined) {
            setCloudVetRegistration(cached.vetRegistration);
            setVetRegDocLoaded(true);
          }
          if (cached.pets.length > 0) {
            setCloudPets(cached.pets);
            setCloudPetsLoaded(true);
            setActiveCloudPetId((prev) => prev || cached.pets[0]?.id || '');
          } else if (typeof navigator !== 'undefined' && !navigator.onLine) {
            setCloudPetsLoaded(true);
          }
          setCloudDataByPet(cached.dataByPet || {});
          setCloudPassports(cached.passports || {});
          setCloudQrTokens(cached.qrTokens || []);
          setCloudAuditLogs(cached.auditLogs || []);
          setClinics(cached.clinics || []);
          setDirectoryClinics(cached.directoryClinics || []);
          setCloudActiveServices(cached.activeServices || []);
          setVetOwnedServices(cached.vetOwnedServices || []);
          setOwnerAppointments(cached.ownerAppointments || []);
          setVetAppointments(cached.vetAppointments || []);
          setCloudMedPlans(cached.medPlans || []);
          setCloudDoseLogsByPlan(cached.doseLogsByPlan || {});
          setOwnerChatThreads(cached.ownerThreads || []);
          setVetThreads(cached.vetThreads || []);
          setCachedMessagesByThread(cached.messagesByThread || {});
          setCachedAttachmentsByThread(cached.attachmentsByThread || {});
          if (typeof navigator !== 'undefined' && !navigator.onLine) {
            setClinicsLoaded(true);
            setAdminChecked(true);
          }
        } else if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setUserDocLoaded(true);
          setVetRegDocLoaded(true);
          setClinicsLoaded(true);
          setAdminChecked(true);
          setCloudPetsLoaded(true);
        }
        }
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return;
      }

      try {
        const userRef = doc(db, 'users', firebaseUser.uid);
        const fallbackPhoneLabel = firebaseUser.phoneNumber
          ? `Tutor ${firebaseUser.phoneNumber.slice(-4)}`
          : 'Tutor Zoovio Pet';
        const smsNameHint = pendingSmsDisplayNameRef.current.trim();
        const safeName = (
          smsNameHint ||
          firebaseUser.displayName ||
          fallbackPhoneLabel
        ).slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX);
        const safePhoto = (firebaseUser.photoURL || '').slice(0, 500);

        const privateRef = doc(db, 'users', firebaseUser.uid, 'private', 'info');
        // Auth bootstrap and explicit registration may run concurrently. Read both documents
        // transactionally so defaults never replace a profile or private info created meanwhile.
        let admittedForPrivateInfo = false;
        if (mobileOwnerShellActive) {
          // Native owner shell: verify only this caller's profile and admin
          // grant before any private-profile write or SQL synchronization.
          // Missing, unverified, unknown and non-owner identities fail closed.
          if (firebaseUser.emailVerified && !isBootstrapAdminUser(firebaseUser)) {
            const profileSnap = await getDocFromServer(userRef);
            if (profileSnap.exists() && profileSnap.data()?.accountType === 'owner') {
              const adminSnap = await getDocFromServer(doc(db, 'admins', firebaseUser.uid));
              admittedForPrivateInfo = !adminSnap.exists();
            }
          }
        } else {
          // Preserve the existing web bootstrap and role behavior unchanged.
          admittedForPrivateInfo = await runTransaction(db, async (tx) => {
            const snap = await tx.get(userRef);
            if (!snap.exists()) {
              if (!isBootstrapAdminUser(firebaseUser)) return false;
              tx.set(userRef, {
                uid: firebaseUser.uid,
                displayName: safeName,
                photoURL: safePhoto,
                preferredPortal: 'owner',
                accountType: 'owner',
                vetApprovalStatus: 'none',
                privacyPolicyAccepted: true,
                privacyPolicyVersion: PRIVACY_POLICY_VERSION,
                authProvider: (firebaseUser.providerData[0]?.providerId || 'password').slice(0, 40),
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
            return true;
          });
        }
        if (!admittedForPrivateInfo) return;
        // Private info is best-effort and separate: its denial must not roll
        // back profile provisioning or block an admitted sign-in.
        try {
          await setDoc(privateRef, {
            uid: firebaseUser.uid,
            email: (firebaseUser.email || '').slice(0, 160),
            phone: (firebaseUser.phoneNumber || '').slice(0, 40),
            updatedAt: serverTimestamp(),
          }, { merge: true });
        } catch (err) {
          if (isCurrentAccountSession(firebaseUser.uid) && !isNetworkOfflineError(err)) {
            const code = (err as { code?: string })?.code || 'firestore/error';
            setAuthMessage(`Sesión verificada; no se pudo guardar tu información privada (${code}).`);
          }
        }
        if (!isCurrentAccountSession(firebaseUser.uid)) return;
        pendingSmsDisplayNameRef.current = '';

        if (isVerifiedAuthUser(firebaseUser)) {
          void firebaseUser
            .getIdToken()
            .then((idToken) =>
              isCurrentAccountSession(firebaseUser.uid) ? fetch('/api/sql/sync-user', {
                method: 'POST',
                headers: { Authorization: `Bearer ${idToken}` },
              }) : undefined
            )
            .catch(() => {});
        }
      } catch (err) {
        const code = (err as { code?: string })?.code || 'firestore/error';
        updateAuthDiagnostic({ lastEvent: 'profile-bootstrap-error', errorCode: code });
        if (!isCurrentAccountSession(firebaseUser.uid) || isNetworkOfflineError(err)) return;
        setAuthMessage(`Sesión verificada, pero no se pudo cargar tu perfil (${code}). Intenta de nuevo o avisa al administrador.`);
      }
    }, (err) => {
      const code = (err as { code?: string })?.code || 'auth/listener-error';
      updateAuthDiagnostic({ lastEvent: 'auth-listener-error', errorCode: code });
      setAuthMessage(`No se pudo verificar tu sesión (${code}). Recarga e intenta de nuevo.`);
      setAuthReady(true);
    });

    return () => unsubscribe();
  }, []);

  // Listen to user profile, vet registration status & verified admin privileges
  useEffect(() => {
    if (!authReady || !user) {
      setCloudUserProfile(null);
      setCloudVetRegistration(null);
      setIsAdminUser(false);
      setAdminRole('approvals');
      setAdminPermissions(EMPTY_ADMIN_PERMISSIONS);
      setUserDocLoaded(false);
      setVetRegDocLoaded(false);
      setAdminChecked(false);
      return;
    }

    const unsubUser = onSnapshot(
      doc(db, 'users', user.uid),
      { includeMetadataChanges: true },
      (snap) => {
        if (!isCurrentAccountSession(user.uid)) return;
        // A locally optimistic profile write is not proof of server admission.
        if (snap.metadata.hasPendingWrites) return;
        if (snap.exists()) {
          setCloudUserProfile(snap.data() as UserProfile);
        } else if (typeof navigator === 'undefined' || navigator.onLine) {
          setCloudUserProfile(null);
        }
        setUserDocLoaded(true);
        updateAuthDiagnostic({ lastEvent: 'profile-snapshot', userDocLoaded: true, hasProfile: snap.exists(), currentUser: Boolean(auth.currentUser) });
      },
      (err) => {
        if (!isCurrentAccountSession(user.uid)) return;
        const code = (err as { code?: string })?.code || 'firestore/error';
        updateAuthDiagnostic({ lastEvent: 'profile-snapshot-error', userDocLoaded: true, errorCode: code });
        setAuthMessage(`No se pudo leer tu perfil (${code}). Tu sesión sigue activa; intenta recargar.`);
        setUserDocLoaded(true);
      }
    );

    if (!isEmailVerified || mobileOwnerShellActive) {
      // Mobile role bootstrap reads only the caller's own profile. Vet registration
      // is not a prerequisite and is never subscribed from the owner-only shell.
      setCloudVetRegistration(null);
      setIsAdminUser(false);
      setAdminRole('approvals');
      setAdminPermissions(EMPTY_ADMIN_PERMISSIONS);
      setVetRegDocLoaded(mobileOwnerShellActive && isEmailVerified);
      setAdminChecked(false);
      return () => {
        unsubUser();
      };
    }

    const unsubVetReg = onSnapshot(
      doc(db, 'vetRegistrations', user.uid),
      (snap) => {
        if (!isCurrentAccountSession(user.uid)) return;
        if (snap.exists()) {
          setCloudVetRegistration({
            id: snap.id,
            ...(snap.data() as Omit<VetRegistration, 'id'>),
          });
        } else if (typeof navigator === 'undefined' || navigator.onLine) {
          setCloudVetRegistration(null);
        }
        setVetRegDocLoaded(true);
      },
      () => {
        if (!isCurrentAccountSession(user.uid)) return;
        setVetRegDocLoaded(true);
      }
    );

    let cancelled = false;
    const checkAdmin = async () => {
      if (!isCurrentAccountSession(user.uid)) return;
      if (isBootstrapAdminUser(user)) {
        if (!cancelled) {
          setIsAdminUser(true);
          setAdminRole('super_admin');
          setAdminPermissions(FULL_ADMIN_PERMISSIONS);
          setAdminChecked(true);
        }
        return;
      }
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (!cancelled) setAdminChecked(true);
        return;
      }
      try {
        const adminSnap = await getDoc(doc(db, 'admins', user.uid));
        if (adminSnap.exists()) {
          const resolved = resolveEffectiveAdminSession({
            isBootstrapAdmin: false,
            adminDocData: adminSnap.data() as Record<string, unknown>,
          });
          if (!cancelled && isCurrentAccountSession(user.uid)) {
            setIsAdminUser(true);
            setAdminRole(resolved.role);
            setAdminPermissions(resolved.permissions);
          }
          return;
        }
        const verifiedEmail = user.emailVerified === true ? normalizeAdminEmail(user.email || '') : '';
        if (verifiedEmail) {
          const inviteRef = doc(db, 'adminInvites', verifiedEmail);
          const inviteSnap = await getDoc(inviteRef);
          if (inviteSnap.exists()) {
            const inviteData = inviteSnap.data() as Record<string, unknown>;
            if (inviteData.status === 'pendiente' && !inviteData.boundUid) {
              const nowIso = new Date().toISOString();
              const resolved = resolveEffectiveAdminSession({
                isBootstrapAdmin: false,
                adminDocData: inviteData,
              });
              const batch = writeBatch(db);
              batch.set(doc(db, 'admins', user.uid), {
                email: verifiedEmail,
                displayName: typeof inviteData.displayName === 'string' ? inviteData.displayName : verifiedEmail,
                role: resolved.role,
                permissions: resolved.permissions,
                status: 'activo',
                updatedAtIso: nowIso,
              });
              batch.update(inviteRef, {
                status: 'activo',
                boundUid: user.uid,
                updatedAtIso: nowIso,
              });
              await batch.commit();
              if (!cancelled && isCurrentAccountSession(user.uid)) {
                setIsAdminUser(true);
                setAdminRole(resolved.role);
                setAdminPermissions(resolved.permissions);
              }
              return;
            }
          }
        }
        if (!cancelled && isCurrentAccountSession(user.uid)) {
          setIsAdminUser(false);
          setAdminPermissions(EMPTY_ADMIN_PERMISSIONS);
        }
      } catch {
        if (!cancelled && isCurrentAccountSession(user.uid)) {
          setIsAdminUser(false);
          setAdminPermissions(EMPTY_ADMIN_PERMISSIONS);
        }
      } finally {
        if (!cancelled && isCurrentAccountSession(user.uid)) setAdminChecked(true);
      }
    };
    void checkAdmin();

    return () => {
      cancelled = true;
      unsubUser();
      unsubVetReg();
    };
  }, [authReady, user, isEmailVerified]);

  // Mobile: resolve admin privilege from the minimal role record before any owner data listener.
  useEffect(() => {
    if (!mobileOwnerShellActive) return;
    if (!authReady || !user || !isEmailVerified || !userDocLoaded) {
      setAdminChecked(false);
      setMobileRoleCheckFailed(false);
      return;
    }
    if (isBootstrapAdminUser(user)) {
      setIsAdminUser(true);
      setMobileRoleCheckFailed(false);
      setAdminChecked(true);
      return;
    }
    const accountType = cloudUserProfile?.accountType ?? null;
    if (accountType === 'vet' || accountType === 'store') {
      setIsAdminUser(false);
      setMobileRoleCheckFailed(false);
      setAdminChecked(true);
      return;
    }
    let cancelled = false;
    setAdminChecked(false);
    setMobileRoleCheckFailed(false);
    void (async () => {
      // Auth user.emailVerified can update before the cached ID token claim.
      // Refresh first so Firestore rules evaluate the current email_verified claim.
      const freshToken = await getCurrentAuthIdToken(true);
      if (!freshToken) throw new Error('auth-token-refresh-failed');
      return getDocFromServer(doc(db, 'admins', user.uid));
    })().then((snap) => {
      if (!cancelled && isCurrentAccountSession(user.uid)) setIsAdminUser(snap.exists());
    }).catch((error) => {
      if (!cancelled && isCurrentAccountSession(user.uid)) {
        const code = (error as { code?: string })?.code || 'admin-check-failed';
        updateAuthDiagnostic({ lastEvent: 'mobile-admin-check-error', errorCode: code });
        setIsAdminUser(false);
        setMobileRoleCheckFailed(true);
      }
    }).finally(() => {
      if (!cancelled && isCurrentAccountSession(user.uid)) setAdminChecked(true);
    });
    return () => { cancelled = true; };
  }, [mobileOwnerShellActive, authReady, user, isEmailVerified, userDocLoaded, cloudUserProfile?.accountType]);

  // Listen to cloud pets only after account admission AND mobile owner authorization.
  useEffect(() => {
    if (!authReady || !user || !isEmailVerified || !cloudUserProfile || !mobileOwnerDataAccessAllowed) {
      setCloudPets([]);
      setCloudPetsLoaded(false);
      setActiveCloudPetId('');
      return;
    }

    const petsQ = query(collection(db, 'pets'), where('ownerId', '==', user.uid));
    const unsubPets = onSnapshot(
      petsQ,
      (snap) => {
        if (!isCurrentAccountSession(user.uid)) return;
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Pet, 'id'>),
        }));
        if (list.length > 0 || (typeof navigator === 'undefined' || navigator.onLine)) {
          setCloudPets(list);
          setActiveCloudPetId((prev) => {
            if (prev && list.some((p) => p.id === prev)) return prev;
            return list[0]?.id || '';
          });
        }
        setCloudPetsLoaded(true);
      },
      (err) => {
        if (!isCurrentAccountSession(user.uid)) return;
        if (isNetworkOfflineError(err)) {
          setCloudPetsLoaded(true);
          return;
        }
        handleFirestoreError(err, OperationType.LIST, 'pets');
      }
    );

    return () => unsubPets();
  }, [authReady, user, isEmailVerified, cloudUserProfile?.uid, mobileOwnerDataAccessAllowed]);

  // Real accounts start with their own records only. Demo data stays in the demo workspace.
  // The empty-owner state offers explicit registration rather than importing unscoped local examples.

  const activeCloudPet = useMemo(
    () => cloudPets.find((p) => p.id === activeCloudPetId) || cloudPets[0] || null,
    [cloudPets, activeCloudPetId]
  );

  const activeLocalPet = useMemo(
    () => localPets.find((p) => p.id === activeLocalPetId) || localPets[0] || DEFAULT_SEED_PETS[0],
    [localPets, activeLocalPetId]
  );

  const cloudPetIdsKey = useMemo(
    () => cloudPets.map((p) => p.id).sort().join(','),
    [cloudPets]
  );

  // Listen to documents & records across all cloud pets (verified owners only on mobile)
  useEffect(() => {
    if (!user || !isEmailVerified || !mobileOwnerDataAccessAllowed || !cloudPetIdsKey) {
      if (!user || !isEmailVerified || cloudPetsLoaded) {
        setCloudDataByPet(prev => retainScopedBuckets(prev, new Set()));
      }
      return;
    }

    const petIds = cloudPetIdsKey.split(',').filter(Boolean);
    let active = true;
    const current = () => canApplyScopedUpdate(user.uid, auth.currentUser?.uid, hydratedUidRef.current, active);
    if (cloudPetsLoaded) setCloudDataByPet(prev => retainScopedBuckets(prev, new Set(petIds)));
    const unsubscribers: Array<() => void> = [];

    for (const petId of petIds) {
      const docPath = `pets/${petId}/documents`;
      const unsubDocs = onSnapshot(
        query(collection(db, docPath), where('ownerId', '==', user.uid)),
        (snap) => {
          if (!current()) return;
          const docsList = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PetDocument, 'id'>),
          }));
          setCloudDataByPet((prev) => ({
            ...prev,
            [petId]: {
              docs: docsList,
              records: prev[petId]?.records || [],
            },
          }));
        },
        (err) => {
          if (!current() || isNetworkOfflineError(err)) return;
          handleFirestoreError(err, OperationType.LIST, docPath);
        }
      );

      const recPath = `pets/${petId}/records`;
      const unsubRecs = onSnapshot(
        query(collection(db, recPath), where('ownerId', '==', user.uid)),
        (snap) => {
          if (!current()) return;
          const recsList = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<MedicalRecord, 'id'>),
          }));
          setCloudDataByPet((prev) => ({
            ...prev,
            [petId]: {
              docs: prev[petId]?.docs || [],
              records: recsList,
            },
          }));
        },
        (err) => {
          if (!current() || isNetworkOfflineError(err)) return;
          handleFirestoreError(err, OperationType.LIST, recPath);
        }
      );

      unsubscribers.push(unsubDocs, unsubRecs);
    }

    return () => {
      active = false;
      unsubscribers.forEach((unsub) => unsub());
    };
  }, [user, isEmailVerified, cloudPetIdsKey, cloudPetsLoaded, mobileOwnerDataAccessAllowed]);

  const documents = useMemo(
    () => (activeCloudPet ? cloudDataByPet[activeCloudPet.id]?.docs || [] : []),
    [activeCloudPet, cloudDataByPet]
  );

  const records = useMemo(
    () => (activeCloudPet ? cloudDataByPet[activeCloudPet.id]?.records || [] : []),
    [activeCloudPet, cloudDataByPet]
  );

  // Cloud listeners for Passports, QR Tokens, Audit Logs, Clinics, Services, Appointments, Medications, SharedPackets & Chats
  useEffect(() => {
    analyticsConsentRef.current = null;
    setAnalyticsConsentUid('');
    if (!authReady || !user || !isEmailVerified || !cloudUserProfile || !mobileOwnerDataAccessAllowed) {
      setCloudPassports({});
      setCloudQrTokens([]);
      setCloudAuditLogs([]);
      setClinics([]);
      setLinkedVetClinic(null);
      setLinkedVetRegistration(null);
      setUserClinicMemberships([]);
      setClinicRosterMemberships([]);
      setUserClinicInvites([]);
      setClinicRosterInvites([]);
      setDirectoryClinics([]);
      setCloudActiveServices([]);
      setVetOwnedServices([]);
      setOwnerAppointments([]);
      setVetAppointments([]);
      setOwnerPackets([]);
      setVetPackets([]);
      setCloudMedPlans([]);
      setCloudDoseLogsByPlan({});
      setOwnerChatThreads([]);
      setOwnerAdoptionPublisherThreads([]);
      setOwnerThreadMessages([]);
      setOwnerThreadAttachments([]);
      setVetThreads([]);
      setVetAdoptionInquirerThreads([]);
      setVetThreadMessages([]);
      setVetThreadAttachments([]);
      setCloudHealthGrants([]);
      setCloudHealthRequests([]);
      setCloudHealthAuditLogs([]);
      setCloudVetOps([]);
      setCloudOwnerEntries([]);
      setCloudOwnedCollaborators([]);
      setCloudReceivedCollaborators([]);
      setCloudLostReports([]);
      setCloudSightingsByReportId({});
      setCloudPrivacySettings(null);
      return;
    }

    let active = true;
    const current = () => canApplyScopedUpdate(user.uid, auth.currentUser?.uid, hydratedUidRef.current, active);
    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        query(collection(db, 'petPassports'), where('ownerId', '==', user.uid)),
        (snap) => {
          const map: Record<string, PetPassport> = {};
          snap.forEach((d) => {
            map[d.id] = d.data() as PetPassport;
          });
          setCloudPassports(map);
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'qrAccessTokens'), where('ownerId', '==', user.uid)),
        (snap) => {
          const list = snap.docs
            .map((d) => toAuthorizedQrPassport(d.id, d.data(), { includeOwnerIdentifiers: true }))
            .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
          setCloudQrTokens(list);
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'auditLogs'), where('ownerId', '==', user.uid)),
        (snap) => {
          const list = snap.docs
            .map((d) => {
              const data = d.data() as Omit<PassportAuditLog, 'id'>;
              const iso =
                data.createdAt && typeof data.createdAt.toDate === 'function'
                  ? data.createdAt.toDate().toISOString()
                  : '';
              return { id: d.id, ...data, createdAtIso: iso };
            })
            .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
          setCloudAuditLogs(list);
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'healthAccessGrants'), where('ownerId', '==', user.uid)),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<HealthAccessGrant, 'id'>) }))
            .sort((a, b) => (b.updatedAtIso || b.createdAtIso || '').localeCompare(a.updatedAtIso || a.createdAtIso || ''));
          setCloudHealthGrants(list);
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'healthAccessRequests'), where('ownerId', '==', user.uid)),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<HealthAccessRequest, 'id'>) }))
            .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
          setCloudHealthRequests(list);
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'healthAuditLogs'), where('ownerId', '==', user.uid)),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<HealthAuditEvent, 'id'>) }))
            .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
          setCloudHealthAuditLogs(list);
        },
        () => {}
      )
    );

    if (mobileNonOwnerDataAccessAllowed) {
    setClinicsLoaded(false);
    unsubs.push(
      onSnapshot(
        query(collection(db, 'clinics'), where('ownerId', '==', user.uid)),
        (snap) => {
          setClinics(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Clinic, 'id'>) }))
          );
          setClinicsLoaded(true);
        },
        () => {
          setClinicsLoaded(true);
        }
      )
    );
    } else {
      // Owners need only the public clinic directory; never query clinics owned by this UID.
      setClinics([]);
      setClinicsLoaded(true);
    }

    unsubs.push(
      onSnapshot(
        query(collection(db, 'clinics'), where('isActive', '==', true)),
        (snap) => {
          setDirectoryClinics(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Clinic, 'id'>) }))
          );
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'clinicServices'), where('isActive', '==', true)),
        (snap) => {
          setCloudActiveServices(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClinicService, 'id'>) }))
          );
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'appointments'), where('ownerId', '==', user.uid)),
        (snap) => {
          setOwnerAppointments(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<Appointment, 'id'>) }))
              .sort((a, b) => b.requestedDate.localeCompare(a.requestedDate))
          );
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'sharedPackets'), where('ownerId', '==', user.uid)),
        (snap) => {
          setOwnerPackets(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SharedPacket, 'id'>) }))
          );
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'medicationPlans'), where('ownerId', '==', user.uid)),
        (snap) => {
          setCloudMedPlans(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<MedicationPlan, 'id'>) }))
              .sort((a, b) => b.startDate.localeCompare(a.startDate))
          );
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'chatThreads'), where('ownerId', '==', user.uid)),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<ChatThread, 'id'>) }))
            .sort((a, b) => {
              const ta = a.lastMessageAt && typeof a.lastMessageAt.toMillis === 'function' ? a.lastMessageAt.toMillis() : 0;
              const tb = b.lastMessageAt && typeof b.lastMessageAt.toMillis === 'function' ? b.lastMessageAt.toMillis() : 0;
              return tb - ta;
            });
          setOwnerChatThreads(list);
          setSelectedOwnerThreadId((prev) =>
            prev && list.some((t) => t.id === prev) ? prev : list[0]?.id || ''
          );
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'chatThreads'),
          where('threadContext', '==', 'adoption'),
          where('clinicOwnerId', '==', user.uid)
        ),
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatThread, 'id'>) }));
          setOwnerAdoptionPublisherThreads(list);
        },
        () => setOwnerAdoptionPublisherThreads([])
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'examConfirmations'), where('ownerId', '==', user.uid)),
        (snap) => {
          setOwnerExamConfirmations(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ExamConfirmation, 'id'>) }))
          );
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'ownerPetEntries'), where('ownerId', '==', user.uid)),
        (snap) => {
          setCloudOwnerEntries(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<OwnerPetEntry, 'id'>) }))
              .sort((a, b) => (b.entryDate || '').localeCompare(a.entryDate || ''))
          );
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'petCollaborators'), where('ownerId', '==', user.uid)),
        (snap) => {
          setCloudOwnedCollaborators(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PetCollaborator, 'id'>) }))
          );
        },
        () => {}
      )
    );

    const userEmailLower = (user.email || '').trim().toLowerCase();
    if (userEmailLower) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'petCollaborators'), where('collaboratorEmail', '==', userEmailLower)),
          (snap) => {
            setCloudReceivedCollaborators(
              snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PetCollaborator, 'id'>) }))
            );
          },
          () => {}
        )
      );
    }

    unsubs.push(
      onSnapshot(
        query(collection(db, 'lostPetReports'), where('ownerId', '==', user.uid)),
        (snap) => {
          setCloudLostReports(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<LostPetReport, 'id'>) }))
              .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''))
          );
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'users', user.uid, 'privacySettings', 'config'),
        { includeMetadataChanges: true },
        (snap) => {
          if (!current()) return;
          const settings = snap.exists() ? snap.data() as OwnerPrivacySettings : null;
          const consent = !snap.metadata.fromCache && !snap.metadata.hasPendingWrites && settings?.ownerId === user.uid && settings.allowUsageAnalytics === true;
          analyticsConsentRef.current = consent ? {uid:user.uid, allowed:true} : null;
          setAnalyticsConsentUid(consent ? user.uid : '');
          if (!snap.exists()) {
            setCloudPrivacySettings(null);
            return;
          }
          setCloudPrivacySettings(settings);
        },
        () => { if (current()) { analyticsConsentRef.current = null; setAnalyticsConsentUid(''); } }
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'users', user.uid, 'onboarding', 'pilot'),
        (snap) => {
          if (!snap.exists()) {
            setCloudPilotOnboarding(null);
            return;
          }
          setCloudPilotOnboarding(snap.data() as NonNullable<typeof cloudPilotOnboarding>);
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'legalDocuments'), where('status', '==', 'publicado')),
        (snap) => {
          setCloudPublishedLegalDocs(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<(typeof cloudPublishedLegalDocs)[number], 'id'>),
            }))
          );
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'legalAcceptances'), where('uid', '==', user.uid)),
        (snap) => {
          setCloudUserLegalAcceptances(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<(typeof cloudUserLegalAcceptances)[number], 'id'>),
            }))
          );
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'pilotFeedback'), where('authorUid', '==', user.uid)),
        (snap) => {
          setCloudUserFeedback(
            snap.docs
              .map((d) => ({
                id: d.id,
                ...(d.data() as Omit<(typeof cloudUserFeedback)[number], 'id'>),
              }))
              .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''))
          );
        },
        () => {}
      )
    );

    return () => {
      active = false;
      analyticsConsentRef.current = null;
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, isEmailVerified, cloudUserProfile?.uid, mobileOwnerDataAccessAllowed]);

  const activeCloudLostReportIdsKey = useMemo(
    () =>
      cloudLostReports
        .filter((r) => r.status === 'activo')
        .map((r) => r.id)
        .sort()
        .join(','),
    [cloudLostReports]
  );

  // Red de extraviadas: sincroniza la tarjeta segura de las alertas propias
  // activas (incluye alertas anteriores a la red) y retira las cerradas.
  useEffect(() => {
    if (!authReady || !user || !isEmailVerified || !mobileOwnerDataAccessAllowed) return;
    for (const report of cloudLostReports) {
      const card = toLostNetworkCard(report);
      if (card) {
        const { id: _cardId, ...cardPayload } = card;
        void setDoc(doc(db, 'lostPetNetworkCards', report.id), {
          ...cardPayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      } else {
        void deleteDoc(doc(db, 'lostPetNetworkCards', report.id)).catch(() => {});
      }
    }
  }, [authReady, user, isEmailVerified, cloudLostReports, mobileOwnerDataAccessAllowed]);

  useEffect(() => {
    if (!authReady || !user || !isEmailVerified || !mobileOwnerDataAccessAllowed || !activeCloudLostReportIdsKey) {
      setCloudSightingsByReportId({});
      return;
    }
    const reportIds = activeCloudLostReportIdsKey.split(',').filter(Boolean);
    const unsubs = reportIds.map((reportId) =>
      onSnapshot(
        collection(db, 'lostPetReports', reportId, 'sightings'),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<LostPetSighting, 'id'>) }))
            .sort((a, b) => (b.observedAtIso || '').localeCompare(a.observedAtIso || ''));
          setCloudSightingsByReportId((prev) => ({ ...prev, [reportId]: list }));
        },
        () => {}
      )
    );
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, isEmailVerified, activeCloudLostReportIdsKey, mobileOwnerDataAccessAllowed]);

  // Multi-account institutional memberships & email invitations for the signed-in user
  useEffect(() => {
    if (mobileOwnerShellActive || !authReady || !user || !isEmailVerified || !cloudUserProfile) {
      setUserClinicMemberships([]);
      setUserClinicInvites([]);
      setMembershipsLoaded(false);
      return;
    }

    const unsubs: Array<() => void> = [];
    unsubs.push(
      onSnapshot(
        query(collection(db, 'clinicMemberships'), where('memberUid', '==', user.uid)),
        (snap) => {
          setUserClinicMemberships(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClinicMembership, 'id'>) }))
          );
          setMembershipsLoaded(true);
        },
        () => {
          setMembershipsLoaded(true);
        }
      )
    );

    const userEmailLower = (user.email || '').trim().toLowerCase();
    if (userEmailLower) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'clinicInvites'), where('invitedEmail', '==', userEmailLower)),
          (snap) => {
            setUserClinicInvites(
              snap.docs
                .map((d) => ({ id: d.id, ...(d.data() as Omit<ClinicInvite, 'id'>) }))
                .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''))
            );
          },
          () => {}
        )
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, isEmailVerified, cloudUserProfile?.uid, mobileOwnerDataAccessAllowed]);

  const activeUserStaffMembership = useMemo(
    () => userClinicMemberships.find((m) => m.status === 'activo') || null,
    [userClinicMemberships]
  );

  // When an independent staff member has an active membership in another owner's clinic, load clinic & registration
  useEffect(() => {
    if (mobileOwnerShellActive || !authReady || !user || !isEmailVerified || !activeUserStaffMembership) {
      setLinkedVetClinic(null);
      setLinkedVetRegistration(null);
      return;
    }
    const unsubs: Array<() => void> = [];
    unsubs.push(
      onSnapshot(
        doc(db, 'clinics', activeUserStaffMembership.clinicId),
        (snap) => {
          if (snap.exists()) {
            setLinkedVetClinic({ id: snap.id, ...(snap.data() as Omit<Clinic, 'id'>) });
          } else {
            setLinkedVetClinic(null);
          }
        },
        () => setLinkedVetClinic(null)
      )
    );
    if (activeUserStaffMembership.clinicOwnerId !== user.uid) {
      unsubs.push(
        onSnapshot(
          doc(db, 'vetRegistrations', activeUserStaffMembership.clinicOwnerId),
          (snap) => {
            if (snap.exists()) {
              setLinkedVetRegistration({
                id: snap.id,
                ...(snap.data() as Omit<VetRegistration, 'id'>),
              });
            } else {
              setLinkedVetRegistration(null);
            }
          },
          () => setLinkedVetRegistration(null)
        )
      );
    } else {
      setLinkedVetRegistration(null);
    }
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, isEmailVerified, activeUserStaffMembership]);

  const effectiveVetClinics = useMemo(() => {
    if (clinics.length > 0) return clinics;
    if (linkedVetClinic) return [linkedVetClinic];
    return [];
  }, [clinics, linkedVetClinic]);

  const activeVetClinic = useMemo(
    () => effectiveVetClinics.find((c) => c.ownerId === user?.uid) || effectiveVetClinics[0] || null,
    [effectiveVetClinics, user?.uid]
  );

  const effectiveClinicOwnerUid = useMemo(
    () => activeVetClinic?.ownerId || activeUserStaffMembership?.clinicOwnerId || user?.uid || '',
    [activeVetClinic?.ownerId, activeUserStaffMembership?.clinicOwnerId, user?.uid]
  );

  const contextReceiptScope = user ? [user.uid, portalMode, portalMode==='vet' ? activeVetClinic?.id || '' : 'owner'].join(':') : '';
  const {receipts:contextReceipts,mark:markContextAlerts}=useContextReceipts(contextReceiptScope);

  const institutionalMembership = useMemo(
    () =>
      resolveInstitutionalMembership({
        callerUid: user?.uid || '',
        activeClinic: activeVetClinic,
        memberships: userClinicMemberships,
      }),
    [user?.uid, activeVetClinic, userClinicMemberships]
  );

  // Sync /clinicBindings/{uid} for Firestore rule enforcement when operating as bound staff
  useEffect(() => {
    if (mobileOwnerShellActive || !authReady || !user || !isEmailVerified || !isOnline) return;
    const m = activeUserStaffMembership;
    if (!m || m.clinicOwnerId === user.uid) return;
    if (linkedVetClinic && linkedVetClinic.isActive === false) return;
    if (linkedVetRegistration && linkedVetRegistration.approvalStatus !== 'aprobado') return;
    const nowIso = new Date().toISOString();
    void setDoc(
      doc(db, 'clinicBindings', user.uid),
      {
        memberUid: user.uid,
        clinicId: m.clinicId,
        clinicOwnerId: m.clinicOwnerId,
        membershipId: `${m.clinicId}_${user.uid}`,
        updatedAtIso: nowIso,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    ).catch(() => {
      // Ignore if clinic not yet approved or temporarily offline
    });
  }, [authReady, user, isEmailVerified, isOnline, activeUserStaffMembership, linkedVetClinic, linkedVetRegistration]);

  const isClinicCurrentlyActive = activeVetClinic ? activeVetClinic.isActive !== false : true;
  const effectiveVetApprovalStatusForGate: VetApprovalStatus =
    cloudVetRegistration?.approvalStatus ||
    linkedVetRegistration?.approvalStatus ||
    cloudUserProfile?.vetApprovalStatus ||
    'none';
  const hasApprovedActiveStaffMembership = Boolean(
    institutionalMembership.canOperateInClinic &&
      institutionalMembership.membership &&
      linkedVetRegistration?.approvalStatus === 'aprobado' && linkedVetClinic?.isActive !== false
  );

  const hasVetAccessListeners = Boolean(
    mobileNonOwnerDataAccessAllowed &&
      authReady &&
      user &&
      isEmailVerified &&
      (isAdminUser ||
        (isClinicCurrentlyActive &&
          (effectiveVetApprovalStatusForGate === 'aprobado' ||
            hasApprovedActiveStaffMembership)))
  );

  // A clinic/role transition is a hard UI boundary, not a stale-while-revalidate cache.
  useLayoutEffect(() => {
    setClinicRosterMemberships([]);
    setClinicRosterInvites([]);
    setVetOwnedServices([]);
    setVetAppointments([]);
    setVetPackets([]);
    setVetMedPlans([]);
    setVetThreads([]);
    setVetAdoptionInquirerThreads([]);
    setVetThreadMessages([]);
    setVetThreadAttachments([]);
    setVetHealthGrants([]);
    setVetHealthRequests([]);
    setCloudVetOps([]);
    setVetDoseLogsByPlan({});
    setVetOwnerAdherenceLogsByPlan({});
    setGrantedCloudPets([]);
    setGrantedCloudPassports({});
    setGrantedCloudDataByPet({});
  }, [user?.uid, effectiveClinicOwnerUid, activeVetClinic?.id, institutionalMembership.authoritativeRole, hasVetAccessListeners]);

  // Clinic team roster & invites listener for approved clinics
  useEffect(() => {
    if (!hasVetAccessListeners || !user || !activeVetClinic?.id) {
      setClinicRosterMemberships([]);
      setClinicRosterInvites([]);
      return;
    }
    let active = true;
    const current = () => canApplyScopedUpdate(user.uid, auth.currentUser?.uid, hydratedUidRef.current, active);
    const unsubs: Array<() => void> = [];
    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'clinicMemberships'),
          where('clinicId', '==', activeVetClinic.id),
          where('clinicOwnerId', '==', activeVetClinic.ownerId)
        ),
        (snap) => {
          if (!current()) return;
          setClinicRosterMemberships(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClinicMembership, 'id'>) }))
          );
        },
        (err) => { if (current() && isPermissionDenied(err)) setClinicRosterMemberships([]); }
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'clinicInvites'), where('clinicId', '==', activeVetClinic.id)),
        (snap) => {
          if (!current()) return;
          setClinicRosterInvites(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<ClinicInvite, 'id'>) }))
              .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''))
          );
        },
        (err) => { if (current() && isPermissionDenied(err)) setClinicRosterInvites([]); }
      )
    );
    return () => {
      active = false;
      unsubs.forEach((u) => u());
    };
  }, [hasVetAccessListeners, user, activeVetClinic?.id, activeVetClinic?.ownerId, institutionalMembership.authoritativeRole]);

  // Vet-only Firestore listeners: scoped to effectiveClinicOwnerUid (supports both owner and authorized staff accounts)
  useEffect(() => {
    if (!hasVetAccessListeners || !user || !effectiveClinicOwnerUid) {
      setVetOwnedServices([]);
      setVetAppointments([]);
      setVetPackets([]);
      setVetMedPlans([]);
      setVetThreads([]);
      setVetAdoptionInquirerThreads([]);
      setVetThreadMessages([]);
      setVetThreadAttachments([]);
      setVetHealthGrants([]);
      setVetHealthRequests([]);
      setCloudVetOps([]);
      return;
    }

    let active = true;
    const current = () => canApplyScopedUpdate(user.uid, auth.currentUser?.uid, hydratedUidRef.current, active);
    const unsubs: Array<() => void> = [];
    const isAdministrativeAssistant = institutionalMembership.authoritativeRole === 'auxiliar_administrativo';
    if (isAdministrativeAssistant) { setVetPackets([]); setVetMedPlans([]); setCloudVetOps([]); }

    unsubs.push(
      onSnapshot(
        query(collection(db, 'clinicVetOps'), where('clinicOwnerId', '==', effectiveClinicOwnerUid),
          ...(isAdministrativeAssistant ? [where('opType', 'in', ['branch', 'waitlist', 'schedule_block', 'provisional_patient'])] : [])),
        (snap) => {
          if (!current()) return;
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<ClinicVetOp, 'id'>) }))
            .sort((a, b) => (b.updatedAtIso || b.createdAtIso || '').localeCompare(a.updatedAtIso || a.createdAtIso || ''));
          setCloudVetOps(list);
        },
        (err) => { if (current() && isPermissionDenied(err)) setCloudVetOps([]); }
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'healthAccessGrants'), where('granteeClinicOwnerUid', '==', effectiveClinicOwnerUid)),
        { includeMetadataChanges: true },
        (snap) => {
          if (!current()) return;
          if (!navigator.onLine || snap.metadata.fromCache || snap.metadata.hasPendingWrites) { setVetHealthGrants([]); return; }
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<HealthAccessGrant, 'id'>) }))
            .sort((a, b) => (b.updatedAtIso || b.createdAtIso || '').localeCompare(a.updatedAtIso || a.createdAtIso || ''));
          setVetHealthGrants(list);
        },
        () => { if (current()) setVetHealthGrants([]); }
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'healthAccessRequests'), where('requesterClinicOwnerUid', '==', effectiveClinicOwnerUid)),
        (snap) => {
          if (!current()) return;
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<HealthAccessRequest, 'id'>) }))
            .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
          setVetHealthRequests(list);
        },
        (err) => { if (current() && isPermissionDenied(err)) setVetHealthRequests([]); }
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'clinicServices'), where('ownerId', '==', effectiveClinicOwnerUid)),
        (snap) => {
          if (!current()) return;
          setVetOwnedServices(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClinicService, 'id'>) }))
          );
        },
        (err) => { if (current() && isPermissionDenied(err)) setVetOwnedServices([]); }
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'appointments'), where('clinicOwnerId', '==', effectiveClinicOwnerUid)),
        (snap) => {
          if (!current()) return;
          setVetAppointments(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<Appointment, 'id'>) }))
              .sort((a, b) => b.requestedDate.localeCompare(a.requestedDate))
          );
        },
        (err) => { if (current() && isPermissionDenied(err)) setVetAppointments([]); }
      )
    );

    if (!isAdministrativeAssistant) unsubs.push(
      onSnapshot(
        query(collection(db, 'sharedPackets'), where('clinicOwnerId', '==', effectiveClinicOwnerUid)),
        (snap) => {
          if (!current()) return;
          setVetPackets(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SharedPacket, 'id'>) }))
          );
        },
        (err) => { if (current() && isPermissionDenied(err)) setVetPackets([]); }
      )
    );

    if (!isAdministrativeAssistant) unsubs.push(
      onSnapshot(
        query(collection(db, 'medicationPlans'), where('clinicOwnerId', '==', effectiveClinicOwnerUid)),
        (snap) => {
          if (!current()) return;
          setVetMedPlans(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<MedicationPlan, 'id'>) }))
              .sort((a, b) => b.startDate.localeCompare(a.startDate))
          );
        },
        (err) => { if (current() && isPermissionDenied(err)) setVetMedPlans([]); }
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'chatThreads'), where('clinicOwnerId', '==', effectiveClinicOwnerUid)),
        (snap) => {
          if (!current()) return;
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<ChatThread, 'id'>) }))
            .sort((a, b) => {
              const ta = a.lastMessageAt && typeof a.lastMessageAt.toMillis === 'function' ? a.lastMessageAt.toMillis() : 0;
              const tb = b.lastMessageAt && typeof b.lastMessageAt.toMillis === 'function' ? b.lastMessageAt.toMillis() : 0;
              return tb - ta;
            });
          setVetThreads(list);
          setSelectedVetThreadId((prev) =>
            prev && list.some((t) => t.id === prev) ? prev : list[0]?.id || ''
          );
        },
        (err) => { if (current() && isPermissionDenied(err)) setVetThreads([]); }
      )
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'chatThreads'),
          where('threadContext', '==', 'adoption'),
          where('ownerId', '==', user.uid)
        ),
        (snap) => {
          if (!current()) return;
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatThread, 'id'>) }));
          setVetAdoptionInquirerThreads(list);
        },
        (err) => { if (current() && isPermissionDenied(err)) setVetAdoptionInquirerThreads([]); }
      )
    );

    return () => {
      active = false;
      unsubs.forEach((u) => u());
    };
  }, [hasVetAccessListeners, user, effectiveClinicOwnerUid, activeVetClinic?.id, institutionalMembership.authoritativeRole, isOnline]);

  const cloudMedPlanIdsKey = useMemo(
    () => cloudMedPlans.map((p) => p.id).sort().join(','),
    [cloudMedPlans]
  );

  const vetMedPlanIdsKey = useMemo(
    () => vetMedPlans.map((p) => p.id).sort().join(','),
    [vetMedPlans]
  );

  useEffect(() => {
    if (!user || !isEmailVerified || !mobileOwnerDataAccessAllowed || !cloudMedPlanIdsKey) {
      if (!user || !isEmailVerified) setCloudDoseLogsByPlan({});
      return;
    }
    const planIds = cloudMedPlanIdsKey.split(',').filter(Boolean);
    const unsubs: Array<() => void> = [];

    for (const planId of planIds) {
      const qLogs = query(
        collection(db, 'medicationPlans', planId, 'doseLogs'),
        where('ownerId', '==', user.uid)
      );
      unsubs.push(
        onSnapshot(
          qLogs,
          (snap) => {
            const list = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<MedicationDoseLog, 'id'>),
            }));
            setCloudDoseLogsByPlan((prev) => ({ ...prev, [planId]: list }));
          },
          () => {}
        )
      );

      const qOwnerAdherence = query(
        collection(db, 'medicationPlans', planId, 'ownerAdherenceLogs'),
        where('ownerId', '==', user.uid)
      );
      unsubs.push(
        onSnapshot(
          qOwnerAdherence,
          (snap) => {
            const list = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<OwnerMedicationAdherenceLog, 'id'>),
            }));
            setCloudOwnerAdherenceLogsByPlan((prev) => ({ ...prev, [planId]: list }));
          },
          () => {}
        )
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [user, isEmailVerified, cloudMedPlanIdsKey, mobileOwnerDataAccessAllowed]);

  useEffect(() => {
    if (!hasVetAccessListeners || !user || !vetMedPlanIdsKey) {
      if (!hasVetAccessListeners) {
        setVetDoseLogsByPlan({});
        setVetOwnerAdherenceLogsByPlan({});
      }
      return;
    }
    const planIds = vetMedPlanIdsKey.split(',').filter(Boolean);
    let active = true;
    const current = () => canApplyScopedUpdate(user.uid, auth.currentUser?.uid, hydratedUidRef.current, active);
    const unsubs: Array<() => void> = [];

    for (const planId of planIds) {
      const qLogs = query(
        collection(db, 'medicationPlans', planId, 'doseLogs'),
        where('clinicOwnerId', '==', effectiveClinicOwnerUid || user.uid)
      );
      unsubs.push(
        onSnapshot(
          qLogs,
          (snap) => {
          if (!current()) return;
            const list = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<MedicationDoseLog, 'id'>),
            }));
            setVetDoseLogsByPlan((prev) => ({ ...prev, [planId]: list }));
          },
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'medicationPlans', planId, 'ownerAdherenceLogs'),
          (snap) => {
          if (!current()) return;
            const list = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<OwnerMedicationAdherenceLog, 'id'>),
            }));
            setVetOwnerAdherenceLogsByPlan((prev) => ({ ...prev, [planId]: list }));
          },
          () => {}
        )
      );
    }

    return () => {
      active = false;
      unsubs.forEach((u) => u());
    };
  }, [hasVetAccessListeners, user, vetMedPlanIdsKey, effectiveClinicOwnerUid]);

  useLayoutEffect(() => { if (!isOnline) setVetHealthGrants([]); }, [isOnline]);
  const [grantClock, setGrantClock] = useState(() => Date.now());
  useEffect(() => {
    const refresh = () => setGrantClock(Date.now());
    const delay = nextGrantExpiryDelay(vetHealthGrants, grantClock);
    const remaining = delay === null ? null : Math.max(0, delay - (Date.now() - grantClock));
    const timer = remaining === null ? undefined : window.setTimeout(refresh, remaining + 25);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [vetHealthGrants, grantClock]);
  const vetActiveGrantsByPetId = useMemo<Record<string, HealthAccessGrant>>(() => {
    const map: Record<string, HealthAccessGrant> = {};
    if (!hasVetAccessListeners || !isOnline) return map;
    for (const g of vetHealthGrants) {
      if (canDisplaySharedGrant(g, effectiveClinicOwnerUid, Math.max(grantClock, Date.now()))) map[g.petId] = g;
    }
    return map;
  }, [vetHealthGrants, hasVetAccessListeners, effectiveClinicOwnerUid, grantClock, isOnline]);

  // Never render data from a revoked, expired or previously selected clinic grant.
  const grantedCloudPets = useMemo(() => grantedCloudPetsRaw.filter(p => Boolean(vetActiveGrantsByPetId[p.id])), [grantedCloudPetsRaw, vetActiveGrantsByPetId]);
  const grantedCloudPassports = useMemo(() => Object.fromEntries(Object.entries(grantedCloudPassportsRaw).filter(([id]) => Boolean(vetActiveGrantsByPetId[id]))), [grantedCloudPassportsRaw, vetActiveGrantsByPetId]);
  const grantedCloudDataByPet = useMemo(() => {
    const buckets: Record<string, { docs: PetDocument[]; records: MedicalRecord[] }> = {};
    for (const [id, bucket] of Object.entries(grantedCloudDataByPetRaw)) {
      const grant = vetActiveGrantsByPetId[id];
      if (!grant) continue;
      const {recordTypes, documentTypes} = grantReadableTypes(grant.allowedCategories);
      buckets[id] = { docs: bucket.docs.filter(d => documentTypes.includes(d.docType)), records: bucket.records.filter(r => recordTypes.includes(r.category)) };
    }
    return buckets;
  }, [grantedCloudDataByPetRaw, vetActiveGrantsByPetId]);

  const grantedPetIdsKey = useMemo(() => {
    const ownedSet = new Set(cloudPets.map((p) => p.id));
    return Object.keys(vetActiveGrantsByPetId)
      .filter((pid) => !ownedSet.has(pid))
      .sort()
      .join(',');
  }, [vetActiveGrantsByPetId, cloudPets]);

  const grantedCategoryKey = useMemo(() => JSON.stringify(Object.entries(vetActiveGrantsByPetId).map(([id, grant]) => [id, [...grant.allowedCategories].sort()]).sort()), [vetActiveGrantsByPetId]);

  // Preview state is sensitive and must be closed before paint on any authorization/context transition.
  useLayoutEffect(() => {
    setPreviewDoc(null);
  }, [grantedCategoryKey, effectiveClinicOwnerUid, portalMode, user?.uid, isOnline, hasVetAccessListeners, activeCloudPetId]);

  useEffect(() => {
    if (!hasVetAccessListeners || !user || !grantedPetIdsKey) {
      setGrantedCloudPets([]);
      setGrantedCloudPassports({});
      setGrantedCloudDataByPet({});
      return;
    }
    const petIds = grantedPetIdsKey.split(',').filter(Boolean);
    const activeIds = new Set(petIds);
    setGrantedCloudPets((prev) => prev.filter((p) => activeIds.has(p.id)));
    setGrantedCloudPassports((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => activeIds.has(id))));
    setGrantedCloudDataByPet({});
    let active = true;
    const current = () => canApplyScopedUpdate(user.uid, auth.currentUser?.uid, hydratedUidRef.current, active);
    const unsubs: Array<() => void> = [];

    for (const petId of petIds) {
      unsubs.push(
        onSnapshot(
          doc(db, 'pets', petId),
          { includeMetadataChanges: true },
          (snap) => {
            if (!current()) return;
            if (snap.metadata.fromCache || !snap.exists()) {
              setGrantedCloudPets(prev => prev.filter(p => p.id !== petId));
              return;
            }
            const petObj = { id: snap.id, ...(snap.data() as Omit<Pet, 'id'>) };
            setGrantedCloudPets((prev) => {
              const filtered = prev.filter((p) => p.id !== petId);
              return [...filtered, petObj];
            });
          },
          () => { if (current()) setGrantedCloudPets(prev => prev.filter(p => p.id !== petId)); }
        )
      );

      unsubs.push(
        onSnapshot(
          doc(db, 'petPassports', petId),
          { includeMetadataChanges: true },
          (snap) => {
            if (!current()) return;
            if (snap.metadata.fromCache || !snap.exists()) {
              setGrantedCloudPassports(prev => retainScopedBuckets(prev, new Set(Object.keys(prev).filter(id => id !== petId))));
              return;
            }
            const passObj = snap.data() as PetPassport;
            setGrantedCloudPassports((prev) => ({ ...prev, [petId]: passObj }));
          },
          () => { if (current()) setGrantedCloudPassports(prev => retainScopedBuckets(prev, new Set(Object.keys(prev).filter(id => id !== petId)))); }
        )
      );

      const categories = vetActiveGrantsByPetId[petId]?.allowedCategories || [];
      const { recordTypes, documentTypes } = grantReadableTypes(categories);
      if (documentTypes.length) unsubs.push(onSnapshot(
        query(collection(db, 'pets', petId, 'documents'), where('docType', 'in', documentTypes)),
        { includeMetadataChanges: true },
        snap => {
          if (!current()) return;
          const docs = (snap.metadata.fromCache || snap.metadata.hasPendingWrites) ? [] : snap.docs.map(d => ({ id: d.id, ...d.data() } as PetDocument));
          setGrantedCloudDataByPet(prev => ({ ...prev, [petId]: { docs, records: prev[petId]?.records || [] } }));
        },
        () => current() && setGrantedCloudDataByPet(prev => ({ ...prev, [petId]: { docs: [], records: prev[petId]?.records || [] } }))
      ));
      if (recordTypes.length) unsubs.push(onSnapshot(
        query(collection(db, 'pets', petId, 'records'), where('category', 'in', recordTypes)),
        { includeMetadataChanges: true },
        snap => {
          if (!current()) return;
          const records = (snap.metadata.fromCache || snap.metadata.hasPendingWrites) ? [] : snap.docs.map(d => ({ id: d.id, ...d.data() } as MedicalRecord));
          setGrantedCloudDataByPet(prev => ({ ...prev, [petId]: { docs: prev[petId]?.docs || [], records } }));
        },
        () => current() && setGrantedCloudDataByPet(prev => ({ ...prev, [petId]: { docs: prev[petId]?.docs || [], records: [] } }))
      ));
    }

    return () => {
      active = false;
      unsubs.forEach((u) => u());
    };
  }, [hasVetAccessListeners, user, grantedPetIdsKey, grantedCategoryKey, effectiveClinicOwnerUid]);

  const addendumRecordTargetsKey = useMemo(() => {
    if (!user || !isEmailVerified) return '';
    const pairs: string[] = [];
    const seen = new Set<string>();
    const collectFrom = (map: Record<string, { docs: PetDocument[]; records: MedicalRecord[] }>) => {
      for (const [petId, bucket] of Object.entries(map)) {
        for (const r of bucket.records) {
          if ((r.addendaCount && r.addendaCount > 0) || r.verificationStatus === 'corregido_adenda') {
            const key = `${petId}::${r.id}`;
            if (!seen.has(key)) {
              seen.add(key);
              pairs.push(key);
            }
          }
        }
      }
    };
    collectFrom(cloudDataByPet);
    collectFrom(grantedCloudDataByPet);
    return pairs.sort().join(',');
  }, [user, isEmailVerified, cloudDataByPet, grantedCloudDataByPet]);

  useEffect(() => {
    if (!user || !isEmailVerified || !mobileOwnerDataAccessAllowed || !addendumRecordTargetsKey) {
      setCloudAddendaByRecordId(prev => retainScopedBuckets(prev, new Set()));
      return;
    }
    const pairs = addendumRecordTargetsKey.split(',').filter(Boolean);
    let active = true;
    const current = () => canApplyScopedUpdate(user.uid, auth.currentUser?.uid, hydratedUidRef.current, active);
    const ids = new Set(pairs.map(pair => pair.split('::')[1]).filter(Boolean));
    setCloudAddendaByRecordId(prev => retainScopedBuckets(prev, ids));
    const unsubs: Array<() => void> = [];

    for (const pair of pairs) {
      const [petId, recordId] = pair.split('::');
      if (!petId || !recordId) continue;
      unsubs.push(
        onSnapshot(
          collection(db, 'pets', petId, 'records', recordId, 'addenda'),
          { includeMetadataChanges: true },
          (snap) => {
            if (!current()) return;
            // Shared record addenda are displayed only after server confirmation.
            if (snap.metadata.fromCache && !cloudPetIdsKey.split(',').includes(petId)) return;
            const list = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<ClinicalAddendum, 'id'>) }))
              .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
            setCloudAddendaByRecordId((prev) => ({ ...prev, [recordId]: list }));
          },
          (err) => { if (current() && isPermissionDenied(err)) setCloudAddendaByRecordId(prev => removeBucket(prev, recordId)); }
        )
      );
    }

    return () => {
      active = false;
      unsubs.forEach((u) => u());
    };
  }, [user, isEmailVerified, addendumRecordTargetsKey, cloudPetIdsKey, mobileOwnerDataAccessAllowed]);

  const outboxThreads = useMemo(() => getPendingThreadsFromOutbox(syncOutbox), [syncOutbox]);
  const activeOwnerThreadIdForSync = useMemo(() => {
    const merged = [...ownerChatThreads, ...ownerAdoptionPublisherThreads];
    const mergedIds = new Set(merged.map((t) => t.id));
    for (const pt of outboxThreads) {
      if (user && (pt.ownerId === user.uid || (pt.threadContext === 'adoption' && pt.clinicOwnerId === user.uid))) {
        mergedIds.add(pt.id);
      }
    }
    if (selectedOwnerThreadId && mergedIds.has(selectedOwnerThreadId)) {
      return selectedOwnerThreadId;
    }
    return merged[0]?.id || outboxThreads.find((t) => user && t.ownerId === user.uid)?.id || '';
  }, [ownerChatThreads, ownerAdoptionPublisherThreads, outboxThreads, selectedOwnerThreadId, user]);

  const activeOwnerThreadQueryField = useMemo<'ownerId' | 'clinicOwnerId'>(() => {
    if (!user || !activeOwnerThreadIdForSync) return 'ownerId';
    const match =
      ownerAdoptionPublisherThreads.find((t) => t.id === activeOwnerThreadIdForSync)
      || ownerChatThreads.find((t) => t.id === activeOwnerThreadIdForSync);
    if (match && match.threadContext === 'adoption' && match.clinicOwnerId === user.uid && match.ownerId !== user.uid) {
      return 'clinicOwnerId';
    }
    return 'ownerId';
  }, [user, activeOwnerThreadIdForSync, ownerAdoptionPublisherThreads, ownerChatThreads]);

  const activeVetThreadIdForSync = useMemo(() => {
    const merged = [...vetThreads, ...vetAdoptionInquirerThreads];
    const mergedIds = new Set(merged.map((t) => t.id));
    for (const pt of outboxThreads) {
      if (user && (pt.clinicOwnerId === (effectiveClinicOwnerUid || user.uid) || (pt.threadContext === 'adoption' && pt.ownerId === user.uid))) {
        mergedIds.add(pt.id);
      }
    }
    if (selectedVetThreadId && mergedIds.has(selectedVetThreadId)) {
      return selectedVetThreadId;
    }
    return merged[0]?.id || outboxThreads.find((t) => user && t.clinicOwnerId === (effectiveClinicOwnerUid || user.uid))?.id || '';
  }, [vetThreads, vetAdoptionInquirerThreads, outboxThreads, selectedVetThreadId, user, effectiveClinicOwnerUid]);

  const activeVetThreadQueryField = useMemo<'ownerId' | 'clinicOwnerId'>(() => {
    if (!user || !activeVetThreadIdForSync) return 'clinicOwnerId';
    const match =
      vetAdoptionInquirerThreads.find((t) => t.id === activeVetThreadIdForSync)
      || vetThreads.find((t) => t.id === activeVetThreadIdForSync);
    if (match && match.threadContext === 'adoption' && match.ownerId === user.uid && match.clinicOwnerId !== user.uid) {
      return 'ownerId';
    }
    return 'clinicOwnerId';
  }, [user, activeVetThreadIdForSync, vetAdoptionInquirerThreads, vetThreads]);

  useEffect(() => {
    if (!user || !isEmailVerified || !mobileOwnerDataAccessAllowed || !activeOwnerThreadIdForSync) {
      setOwnerThreadMessages([]);
      setOwnerThreadAttachments([]);
      return;
    }
    const targetThreadId = activeOwnerThreadIdForSync;
    const targetField = activeOwnerThreadQueryField;
    let active = true;
    const current = () => canApplyScopedUpdate(user.uid, auth.currentUser?.uid, hydratedUidRef.current, active);
    setOwnerThreadMessages([]);
    setOwnerThreadAttachments([]);
    const unsubMsgs = onSnapshot(
      query(
        collection(db, 'chatThreads', targetThreadId, 'messages'),
        where(targetField, '==', user.uid)
      ),
      (snap) => {
        if (!current()) return;
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }))
          .sort((a, b) => {
            const ta = a.createdAt && typeof a.createdAt.toMillis === 'function' ? a.createdAt.toMillis() : 0;
            const tb = b.createdAt && typeof b.createdAt.toMillis === 'function' ? b.createdAt.toMillis() : 0;
            return ta - tb;
          });
        setOwnerThreadMessages(list);
        setCachedMessagesByThread((prev) => ({ ...prev, [targetThreadId]: list }));
      },
      (err) => { if (current() && isPermissionDenied(err)) { setOwnerThreadMessages([]); setCachedMessagesByThread(prev => removeBucket(prev, targetThreadId)); } }
    );
    const unsubAtts = onSnapshot(
      query(
        collection(db, 'chatThreads', targetThreadId, 'attachments'),
        where(targetField, '==', user.uid)
      ),
      (snap) => {
        if (!current()) return;
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatAttachment, 'id'>),
        }));
        setOwnerThreadAttachments(list);
        setCachedAttachmentsByThread((prev) => ({ ...prev, [targetThreadId]: list }));
      },
      (err) => { if (current() && isPermissionDenied(err)) { setOwnerThreadAttachments([]); setCachedAttachmentsByThread(prev => removeBucket(prev, targetThreadId)); } }
    );
    return () => {
      active = false;
      unsubMsgs();
      unsubAtts();
    };
  }, [user, isEmailVerified, activeOwnerThreadIdForSync, activeOwnerThreadQueryField, mobileOwnerDataAccessAllowed]);

  useEffect(() => {
    if (!hasVetAccessListeners || !user || !activeVetThreadIdForSync) {
      setVetThreadMessages([]);
      setVetThreadAttachments([]);
      return;
    }
    const targetThreadId = activeVetThreadIdForSync;
    let active = true;
    const current = () => canApplyScopedUpdate(user.uid, auth.currentUser?.uid, hydratedUidRef.current, active);
    setVetThreadMessages([]);
    setVetThreadAttachments([]);
    const targetField = activeVetThreadQueryField;
    const targetOwnerOrClinicUid = targetField === 'ownerId' ? user.uid : (effectiveClinicOwnerUid || user.uid);
    const unsubMsgs = onSnapshot(
      query(
        collection(db, 'chatThreads', targetThreadId, 'messages'),
        where(targetField, '==', targetOwnerOrClinicUid)
      ),
      (snap) => {
        if (!current()) return;
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }))
          .sort((a, b) => {
            const ta = a.createdAt && typeof a.createdAt.toMillis === 'function' ? a.createdAt.toMillis() : 0;
            const tb = b.createdAt && typeof b.createdAt.toMillis === 'function' ? b.createdAt.toMillis() : 0;
            return ta - tb;
          });
        setVetThreadMessages(list);
        setCachedMessagesByThread((prev) => ({ ...prev, [targetThreadId]: list }));
      },
      (err) => { if (current() && isPermissionDenied(err)) { setVetThreadMessages([]); setCachedMessagesByThread(prev => removeBucket(prev, targetThreadId)); } }
    );
    const unsubAtts = onSnapshot(
      query(
        collection(db, 'chatThreads', targetThreadId, 'attachments'),
        where(targetField, '==', targetOwnerOrClinicUid)
      ),
      (snap) => {
        if (!current()) return;
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatAttachment, 'id'>),
        }));
        setVetThreadAttachments(list);
        setCachedAttachmentsByThread((prev) => ({ ...prev, [targetThreadId]: list }));
      },
      (err) => { if (current() && isPermissionDenied(err)) { setVetThreadAttachments([]); setCachedAttachmentsByThread(prev => removeBucket(prev, targetThreadId)); } }
    );
    return () => {
      active = false;
      unsubMsgs();
      unsubAtts();
    };
  }, [hasVetAccessListeners, user, activeVetThreadIdForSync, activeVetThreadQueryField, effectiveClinicOwnerUid]);

  // Offline outbox queue & automatic Firestore sync on reconnect
  const queueOfflineOperation = useCallback(
    (op: SyncOperation, requireDurable = false): boolean => {
      if (mobileOwnerShellActive) {
        setSyncErrorNotice('Las operaciones sin conexión aún no están disponibles en la aplicación móvil mientras se habilita el almacenamiento seguro.');
        return false;
      }
      if (!user || !canApplyScopedUpdate(user.uid, auth.currentUser?.uid, hydratedUidRef.current)) return false;
      const unsaved = unsavedOutboxRef.current.get(user.uid) || new Map<string, SyncOperation>();
      if (!persistJournalOperation(user.uid, op)) {
        if (requireDurable) {
          setSyncErrorNotice('No pudimos guardar el mensaje de forma segura. Tu borrador se conserva; libera espacio e inténtalo de nuevo.');
          return false;
        }
        unsaved.set(op.opId, op);
        unsavedOutboxRef.current.set(user.uid, unsaved);
        setSyncErrorNotice('El almacenamiento local está casi lleno. Libera espacio antes de cerrar la pestaña.');
      } else {
        unsaved.delete(op.opId);
      }
      setSyncOutbox([...new Map([...loadSyncOutbox(user.uid), ...unsaved.values()].map(item => [item.opId, item])).values()]);
      if (latestSnapshotRef.current && canApplyScopedUpdate(latestSnapshotRef.current.uid, auth.currentUser?.uid, hydratedUidRef.current)) {
        saveCloudSnapshot({
          ...latestSnapshotRef.current,
          cachedAtIso: new Date().toISOString(),
        });
      }
      return true;
    },
    [user]
  );

  const flushOutboxNow = useCallback(async (manual = false) => {
    if (mobileOwnerShellActive || !user || !isEmailVerified || !canApplyScopedUpdate(user.uid, auth.currentUser?.uid, hydratedUidRef.current)) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOnline(false);
      return;
    }
    if (syncInFlightRef.current) return;
    if (!manual && (syncBlockedRef.current || Date.now() < syncNextAttemptRef.current)) return;
    if (manual) { syncBlockedRef.current = false; syncNextAttemptRef.current = 0; }

    if (syncQueueRef.current.length === 0) {
      const journal = readSyncOutbox(user.uid);
      if (journal.unreadable) setSyncErrorNotice('Hay cambios locales que no se pudieron leer. Se conservan para revisión.');
      if (journal.operations.length === 0) return;
    }

    const token = Symbol('outbox');
    syncInFlightRef.current = token;
    const sessionActive = () => canApplyScopedUpdate(user.uid, auth.currentUser?.uid, hydratedUidRef.current, syncInFlightRef.current === token);
    setIsSyncingOutbox(true);
    setSyncErrorNotice('');
    let scheduleImmediateFollowup = false;

    try {
      const result = await withOutboxFlushLock(user.uid, async () => {
        if (!sessionActive()) return { syncedCount: 0, remainingOps: [], stoppedOffline: false };
        const unsaved = unsavedOutboxRef.current.get(user.uid);
        for (const [id, item] of unsaved || []) {
          if (persistJournalOperation(user.uid, item)) unsaved?.delete(id);
        }
        const readQueue = () => [...new Map([...loadSyncOutbox(user.uid), ...(unsaved?.values() || [])].map(item => [item.opId, item])).values()];
        return flushOfflineOutbox({
        uid: user.uid,
        outbox: readQueue(),
        journal: true,
        getLatestQueue: readQueue,
        isSessionActive: sessionActive,
        executeOp: async (op) => {
          let resolvedOp = op;
          if (
            op.kind === 'send_chat_message' &&
            op.attachment &&
            (op.attachment.attachmentType === 'nota_voz' ||
              op.attachment.mimeType?.toLowerCase().startsWith('audio/')) &&
            !op.attachment.transcription &&
            isSafeAudioDataUrl(op.attachment.fileDataUrl)
          ) {
            try {
              const idToken = await user.getIdToken().catch(() => undefined);
              const transcript = await transcribeVoiceNoteAudio({
                fileDataUrl: op.attachment.fileDataUrl,
                idToken,
                language: 'es',
              });
              resolvedOp = {
                ...op,
                attachment: {
                  ...op.attachment,
                  transcription: transcript,
                },
              };
            } catch {
              // Non-fatal: sync the voice note even if transcription fails
            }
          }
          if (!sessionActive()) throw new Error('Session changed');
          await executeSyncOperationToFirestore(db, user.uid, resolvedOp);
        },
        onOpSynced: (op, remaining) => {
          unsaved?.delete(op.opId);
          if (!sessionActive()) return;
          setSyncOutbox([...remaining, ...(unsaved?.values() || [])]);
          // Promote synced chat message immediately into cachedMessagesByThread so there is zero flicker
          if (op.kind === 'send_chat_message') {
            const parsedMs = Date.parse(op.createdAtIso);
            const settledMsg: ChatMessage = {
              id: op.messageId,
              threadId: op.threadId,
              ownerId: op.message.ownerId,
              clinicOwnerId: op.message.clinicOwnerId,
              senderId: user.uid,
              senderName: op.message.senderName,
              senderRole: op.message.senderRole,
              messageType: op.message.messageType,
              healthStatus: op.message.healthStatus,
              text: op.message.text,
              attachmentPacketId: op.message.attachmentPacketId,
              attachmentTitle: op.message.attachmentTitle,
              createdAt: makeOfflineTimestampStub(
                Number.isNaN(parsedMs) ? Date.now() : parsedMs
              ),
            };
            setCachedMessagesByThread((prev) => {
              const existing = prev[op.threadId] || [];
              if (existing.some((m) => m.id === settledMsg.id)) return prev;
              return { ...prev, [op.threadId]: [...existing, settledMsg] };
            });
            if (op.attachment) {
              const settledAtt: ChatAttachment = {
                id: op.attachment.attachmentId,
                threadId: op.threadId,
                messageId: op.messageId,
                ownerId: op.message.ownerId,
                clinicOwnerId: op.message.clinicOwnerId,
                senderId: user.uid,
                attachmentType: op.attachment.attachmentType,
                durationSeconds: op.attachment.durationSeconds,
                transcription: op.attachment.transcription || '',
                fileName: op.attachment.fileName,
                mimeType: op.attachment.mimeType,
                fileDataUrl: op.attachment.fileDataUrl,
              };
              setCachedAttachmentsByThread((prev) => {
                const existing = prev[op.threadId] || [];
                if (existing.some((a) => a.id === settledAtt.id)) return prev;
                return { ...prev, [op.threadId]: [...existing, settledAtt] };
              });
            }
          }
        },
      });
      });
      if (!sessionActive()) return;
      setSyncOutbox([...new Map([...result.remainingOps, ...(unsavedOutboxRef.current.get(user.uid)?.values() || [])].map(item => [item.opId, item])).values()]);
      const unreadable = readSyncOutbox(user.uid).unreadable;
      if (unreadable) setSyncErrorNotice('Hay cambios locales que no se pudieron leer. Se conservan para revisión.');
      if (!unreadable && result.syncedCount > 0 && result.remainingOps.length === 0 && !unsavedOutboxRef.current.get(user.uid)?.size) {
        syncRetryCountRef.current = 0;
        syncNextAttemptRef.current = 0;
        setLastSyncedAtIso(new Date().toISOString());
        setStatusMessage(
          `Sincronización automática completada: ${result.syncedCount} ${
            result.syncedCount === 1 ? 'cambio pendiente enviado' : 'cambios pendientes enviados'
          } a Firestore.`
        );
        const latestOnDisk = loadSyncOutbox(user.uid);
        if (latestOnDisk.length > 0 && (typeof navigator === 'undefined' || navigator.onLine)) {
          scheduleImmediateFollowup = true;
        }
      } else if (result.stoppedOffline) {
        syncRetryCountRef.current += 1;
        syncNextAttemptRef.current = Date.now() + syncRetryDelay(syncRetryCountRef.current);
      } else if (result.failedError) {
        syncBlockedRef.current = true;
        setSyncErrorNotice("Hay cambios pendientes. Revisa tu conexión o permisos y pulsa sincronizar para reintentar.");
      }
    } catch {
      if (sessionActive()) {
        syncBlockedRef.current = true;
        setSyncErrorNotice('No se pudo coordinar la sincronización. Tus cambios siguen pendientes.');
      }
    } finally {
      if (syncInFlightRef.current === token) {
        syncInFlightRef.current = null;
        if (canApplyScopedUpdate(user.uid, auth.currentUser?.uid, hydratedUidRef.current)) setIsSyncingOutbox(false);
      }
    }

    if (scheduleImmediateFollowup) {
      window.setTimeout(() => {
        void flushOutboxNow();
      }, 120);
    }
  }, [user, isEmailVerified]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => {
      setIsOnline(true);
      syncRetryCountRef.current = 0;
      syncNextAttemptRef.current = 0;
      void flushOutboxNow();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    const handleFocusOrVisibility = () => {
      const onlineNow = typeof navigator === 'undefined' || navigator.onLine;
      setIsOnline(onlineNow);
      if (document.visibilityState === 'hidden') {
        if (!mobileOwnerShellActive && latestSnapshotRef.current && canApplyScopedUpdate(latestSnapshotRef.current.uid, auth.currentUser?.uid, hydratedUidRef.current)) {
          saveCloudSnapshot({
            ...latestSnapshotRef.current,
            cachedAtIso: new Date().toISOString(),
          });
        }
        return;
      }
      if (onlineNow) {
        void flushOutboxNow();
      }
    };
    const handleBeforeUnload = (event: PageTransitionEvent | BeforeUnloadEvent) => {
      if (event.type === 'beforeunload' && shouldProtectPendingWrites(criticalWrites, [...unsavedOutboxRef.current.values()].some(ops => ops.size > 0))) {
        event.preventDefault();
        (event as BeforeUnloadEvent).returnValue = '';
      }
      if (!mobileOwnerShellActive && latestSnapshotRef.current && canApplyScopedUpdate(latestSnapshotRef.current.uid, auth.currentUser?.uid, hydratedUidRef.current)) {
        saveCloudSnapshot({
          ...latestSnapshotRef.current,
          cachedAtIso: new Date().toISOString(),
        });
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('focus', handleFocusOrVisibility);
    window.addEventListener('pagehide', handleBeforeUnload);
    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('visibilitychange', handleFocusOrVisibility);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('focus', handleFocusOrVisibility);
      window.removeEventListener('pagehide', handleBeforeUnload);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('visibilitychange', handleFocusOrVisibility);
    };
  }, [flushOutboxNow, criticalWrites]);

  useEffect(() => {
    if (mobileOwnerShellActive || !user) return;
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && !event.key.startsWith(syncJournalPrefix(user.uid)) && event.key !== `zoovio_sync_outbox_v1_${user.uid}`) return;
      if (!canApplyScopedUpdate(user.uid, auth.currentUser?.uid, hydratedUidRef.current)) return;
      if (event.storageArea && event.storageArea !== window.localStorage) return;
      const journal = readSyncOutbox(user.uid);
      if (journal.unreadable) setSyncErrorNotice('Hay cambios locales que no se pudieron leer. Se conservan para revisión.');
      const unsaved = unsavedOutboxRef.current.get(user.uid);
      setSyncOutbox([...new Map([...journal.operations, ...(unsaved?.values() || [])].map(item => [item.opId, item])).values()]);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [user, setSyncOutbox]);

  useEffect(() => {
    if (mobileOwnerShellActive || !isOnline || !user || !isEmailVerified || syncOutbox.length === 0 || isSyncingOutbox || syncBlockedRef.current) {
      return;
    }
    const attempt = syncRetryCountRef.current;
    const delayMs = Math.max(attempt === 0 ? 50 : 0, syncNextAttemptRef.current - Date.now() + 50);
    const timer = window.setTimeout(() => {
      void flushOutboxNow();
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [isOnline, user, isEmailVerified, syncOutbox.length, isSyncingOutbox, flushOutboxNow]);

  // Persist mixed-role web snapshots only in the desktop browser; native cache awaits secure storage.
  useEffect(() => {
    if (mobileOwnerShellActive) return;
    if (!user || !isEmailVerified) {
      latestSnapshotRef.current = null;
      return;
    }
    if (!cloudPetsLoaded && cloudPets.length === 0) return;

    const snapshot: CloudSnapshotCache = {
      uid: user.uid,
      cachedAtIso: new Date().toISOString(),
      userProfile: cloudUserProfile,
      vetRegistration: cloudVetRegistration,
      pets: cloudPets,
      dataByPet: cloudDataByPet,
      passports: cloudPassports,
      qrTokens: cloudQrTokens,
      auditLogs: cloudAuditLogs,
      clinics,
      directoryClinics,
      activeServices: cloudActiveServices,
      vetOwnedServices,
      ownerAppointments,
      vetAppointments,
      medPlans: cloudMedPlans,
      doseLogsByPlan: cloudDoseLogsByPlan,
      ownerThreads: ownerChatThreads,
      vetThreads,
      messagesByThread: cachedMessagesByThread,
      attachmentsByThread: cachedAttachmentsByThread,
    };
    latestSnapshotRef.current = snapshot;

    const timer = window.setTimeout(() => {
      if (canApplyScopedUpdate(snapshot.uid, auth.currentUser?.uid, hydratedUidRef.current)) saveCloudSnapshot(snapshot);
    }, 250);

    return () => window.clearTimeout(timer);
  }, [
    user,
    isEmailVerified,
    cloudPetsLoaded,
    cloudUserProfile,
    cloudVetRegistration,
    cloudPets,
    cloudDataByPet,
    cloudPassports,
    cloudQrTokens,
    cloudAuditLogs,
    clinics,
    directoryClinics,
    cloudActiveServices,
    vetOwnedServices,
    ownerAppointments,
    vetAppointments,
    cloudMedPlans,
    cloudDoseLogsByPlan,
    ownerChatThreads,
    vetThreads,
    cachedMessagesByThread,
    cachedAttachmentsByThread,
  ]);

  const pendingHistoryIds = useMemo(
    () => getPendingHistoryItemIds(syncOutbox),
    [syncOutbox]
  );

  const pendingChatThreads = outboxThreads;

  const pendingChatCounts = useMemo(
    () => getPendingChatCountByThread(syncOutbox),
    [syncOutbox]
  );

  const recordsByPetForPush = useMemo(() => {
    const map: Record<string, MedicalRecord[]> = {};
    for (const [petId, data] of Object.entries(cloudDataByPet)) {
      map[petId] = data.records || [];
    }
    return map;
  }, [cloudDataByPet]);

  const docsByPetForPush = useMemo(() => {
    const map: Record<string, PetDocument[]> = {};
    for (const [petId, data] of Object.entries(cloudDataByPet)) {
      map[petId] = data.docs || [];
    }
    return map;
  }, [cloudDataByPet]);

  const medPlansForPush = useMemo(
    () => (user && isEmailVerified ? cloudMedPlans : localMedPlans),
    [user, isEmailVerified, cloudMedPlans, localMedPlans]
  );

  const doseLogsForPush = useMemo(
    () =>
      user && isEmailVerified
        ? Object.values(cloudDoseLogsByPlan).flat()
        : localDoseLogs,
    [user, isEmailVerified, cloudDoseLogsByPlan, localDoseLogs]
  );

  const pushAlerts = usePushNotifications({
    uid: user && isEmailVerified && cloudUserProfile ? user.uid : null,
    pets: user && isEmailVerified ? cloudPets : [],
    recordsByPet: recordsByPetForPush,
    docsByPet: docsByPetForPush,
    appointments: user && isEmailVerified ? ownerAppointments : [],
    examConfirmations: user && isEmailVerified ? ownerExamConfirmations : [],
    medicationPlans: medPlansForPush,
    doseLogs: doseLogsForPush,
    onNavigateFromAlert: ({ alertType, petId }) => {
      if (portalMode === 'vet') { setPushAlertsOpen(true); return; }
      if (petId && user && isEmailVerified) {
        setActiveCloudPetId(petId);
      }
      setPushAlertsOpen(false);
      setPortalMode('owner');
      if (alertType === 'cita_proxima') {
        navigateOwnerTab('reservas');
      } else if (alertType === 'medicamento_dosis') {
        navigateOwnerTab('tratamientos');
      } else if (alertType === 'vacuna_proxima') {
        handleSelectZoovioPetSection('prevencion');
      } else if (alertType === 'examen_confirmado') {
        handleSelectZoovioPetSection('documentos_seguros');
      } else {
        navigateOwnerTab('timeline');
      }
    },
  });

  const openAuthModal = (
    view: AuthModalView,
    accountType: AccountType = 'owner',
    recoveryEmailHint = ''
  ) => {
    setAuthModalView(view);
    setAuthModalAccountType(accountType);
    setAuthModalRecoveryEmail(recoveryEmailHint);
    setAuthModalOpen(true);
  };

  const handleGateEmailSignIn = async (
    email: string,
    password: string,
    profile: AccountType
  ) => {
    selectedLoginProfileRef.current = profile;
    setSigningIn(true);
    setAuthMessage('');
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setAuthMessage(mapFirebaseAuthError(err));
    } finally {
      setSigningIn(false);
    }
  };

  const handleGateGoogleSignIn = async (profile: AccountType) => {
    selectedLoginProfileRef.current = profile;
    setSigningIn(true);
    setAuthMessage('');
    updateAuthDiagnostic({ lastEvent: 'google-popup-start', errorCode: '' });
    try {
      const outcome = await signInWithProviderSafe(googleProvider, {
        providerName: 'google',
        role: profile,
      });
      updateAuthDiagnostic({ lastEvent: outcome.redirected ? 'google-redirect' : 'google-popup-success', hasUser: Boolean(outcome.credential?.user), currentUser: Boolean(auth.currentUser), emailVerified: outcome.credential?.user.emailVerified === true, bootstrapAdmin: isBootstrapAdminUser(outcome.credential?.user ?? null) });
      if (outcome.redirected) {
        setAuthMessage('Redirigiendo de forma segura a Google para iniciar sesión…');
        return;
      }
    } catch (err) {
      updateAuthDiagnostic({ lastEvent: 'google-popup-error', currentUser: Boolean(auth.currentUser), errorCode: (err as { code?: string })?.code || 'auth/error' });
      setAuthMessage(mapFirebaseAuthError(err));
    } finally {
      setSigningIn(false);
    }
  };

  const handleResendVerificationEmail = async () => {
    if (!auth.currentUser) return;
    setResendingVerification(true);
    setAuthMessage('');
    try {
      await sendEmailVerification(auth.currentUser);
      setAuthMessage(
        `Correo de verificación reenviado a ${auth.currentUser.email || 'tu dirección registrada'}.`
      );
    } catch (err) {
      setAuthMessage(mapFirebaseAuthError(err));
    } finally {
      setResendingVerification(false);
    }
  };

  const handleManualVerificationCheck = async () => {
    if (!auth.currentUser) return;
    setRefreshingVerification(true);
    setAuthMessage('');
    try {
      await handleRefreshEmailVerification();
      if (isVerifiedAuthUser(auth.currentUser)) {
        setAuthMessage('Cuenta verificada correctamente. Historial y funciones habilitadas.');
      } else {
        setAuthMessage(
          'Tu correo sigue pendiente de verificación. Revisa tu bandeja o spam y abre el enlace de confirmación.'
        );
      }
    } finally {
      setRefreshingVerification(false);
    }
  };

  const handleSignOut = async () => {
    setAuthMessage('');
    try {
      const signingOutUid = auth.currentUser?.uid;
      if (criticalWrites.hasPending()) {
        setStatusMessage('Espera a que finalice el guardado antes de cerrar sesión.');
        return;
      }
      if (signingOutUid && unsavedOutboxRef.current.get(signingOutUid)?.size) {
        setAuthMessage('Hay cambios pendientes que aún no se pudieron guardar. Sincroniza o libera espacio antes de cerrar sesión.');
        return;
      }
      latestSnapshotRef.current = null;
      explicitSignOutRef.current = true;
      await signOut(auth);
      await signOutNativeOAuthSession();
      if (signingOutUid) clearCloudSnapshot(signingOutUid);
      setPortalMode('owner');
      navigateOwnerTab('inicio');
      setZoovioPetSection('resumen');
      setAuthModalOpen(false);
      setConsultPrepByPet({});
      consultPrepSendMemory.current = new Map();
      setPrepareConsultOpen(false);
      setPrepareConsultSourcePetId('');
      setCloudUserProfile(null);
      setCloudVetRegistration(null);
      setLinkedVetClinic(null);
      setLinkedVetRegistration(null);
      setUserClinicMemberships([]);
      setClinicRosterMemberships([]);
      setUserClinicInvites([]);
      setClinicRosterInvites([]);
      setIsAdminUser(false);
      setAdminRole('approvals');
      setAdminPermissions(EMPTY_ADMIN_PERMISSIONS);
      setUserDocLoaded(false);
      setVetRegDocLoaded(false);
      setClinicsLoaded(false);
      setMembershipsLoaded(false);
      setAdminChecked(false);
      setPublicPassportTokenId('');
      setPublicLostReportId('');
      routedUidRef.current = null;
      if (typeof window !== 'undefined' && window.location.search) {
        window.history.replaceState({}, '', window.location.pathname);
      }
    } catch {
      setAuthMessage('No se pudo completar la solicitud. Intenta de nuevo.');
    }
  };

  const isCloudMode = Boolean(user && isEmailVerified && cloudUserProfile);
  const effectiveVetApprovalStatus: VetApprovalStatus = effectiveVetApprovalStatusForGate;
  const canActivateVetClinic =
    Boolean(user && isEmailVerified) &&
    (isAdminUser ||
      (isClinicCurrentlyActive &&
        (effectiveVetApprovalStatus === 'aprobado' || hasApprovedActiveStaffMembership)));
  const visitClinicalPermission = validateClinicalWritePermission({
    signedIn: Boolean(user && isEmailVerified),
    portalMode,
    isVetApproved: canActivateVetClinic,
    scope: 'clinical',
  });
  const weightWritePermission = validateClinicalWritePermission({
    signedIn: Boolean(user && isEmailVerified),
    portalMode,
    isVetApproved: canActivateVetClinic,
    scope: 'weight',
  });
  const documentsClinicalPermission = validateClinicalWritePermission({
    signedIn: Boolean(user && isEmailVerified),
    portalMode,
    isVetApproved: canActivateVetClinic,
    scope: 'documents',
  });
  const isBootstrapAdmin = isBootstrapAdminUser(user);
  const profileResolved = Boolean(
    user &&
      hydratedUidRef.current === user.uid &&
      (mobileOwnerShellActive
        ? userDocLoaded && adminChecked && isEmailVerified
        : resolveProfileResolved({
        hasUser: Boolean(user),
        isEmailVerified,
        userDocLoaded,
        hasCloudUserProfile: Boolean(cloudUserProfile),
        vetRegDocLoaded,
        clinicsLoaded,
        membershipsLoaded,
        adminChecked,
        isBootstrapAdmin,
      }))
  );

  // Determine authenticated user's initial workspace once Firestore profile & permissions resolve
  useEffect(() => {
    if (!authReady || !user || !isEmailVerified || !profileResolved) return;
    if (routedUidRef.current === user.uid) return;
    const nextPortal = resolveInitialPortalMode({
      selectedLoginProfile: selectedLoginProfileRef.current,
      userAccountType: cloudUserProfile?.accountType || null,
      vetApprovalStatus: effectiveVetApprovalStatus,
      hasVetRegistration: Boolean(cloudVetRegistration || linkedVetRegistration),
      hasClinicsOwned: effectiveVetClinics.length > 0,
      hasActiveClinicMembership: hasApprovedActiveStaffMembership,
      isClinicActive: isClinicCurrentlyActive,
      isAdminUser,
    });
    setPortalMode(nextPortal);
    routedUidRef.current = user.uid;
  }, [
    authReady,
    user,
    isEmailVerified,
    profileResolved,
    cloudUserProfile?.accountType,
    effectiveVetApprovalStatus,
    cloudVetRegistration,
    linkedVetRegistration,
    effectiveVetClinics.length,
    hasApprovedActiveStaffMembership,
    isClinicCurrentlyActive,
    isAdminUser,
  ]);

  const accessDecision = useMemo(
    () =>
      resolveAccessDecision({
        authReady,
        hasUser: Boolean(user),
        isEmailVerified,
        profileResolved: profileResolved && (Boolean(cloudUserProfile) || isBootstrapAdmin),
        portalMode,
        userAccountType: cloudUserProfile?.accountType || null,
        vetApprovalStatus: effectiveVetApprovalStatus,
        hasVetRegistration: Boolean(cloudVetRegistration || linkedVetRegistration),
        hasClinicsOwned: effectiveVetClinics.length > 0,
        hasActiveClinicMembership: hasApprovedActiveStaffMembership,
        isClinicActive: isClinicCurrentlyActive,
        isAdminUser: isAdminUser || isBootstrapAdmin,
      }),
    [
      authReady,
      user,
      isEmailVerified,
      profileResolved,
      cloudUserProfile,
      isBootstrapAdmin,
      portalMode,
      cloudUserProfile?.accountType,
      effectiveVetApprovalStatus,
      cloudVetRegistration,
      linkedVetRegistration,
      effectiveVetClinics.length,
      hasApprovedActiveStaffMembership,
      isClinicCurrentlyActive,
      isAdminUser,
    ]
  );

  const authDiagnosticPanel = isAuthDiagnosticEnabled(typeof window !== 'undefined' ? window.location.search : '') ? (
    <aside aria-label="Diagnóstico temporal de acceso" style={{ position: 'fixed', left: 12, right: 12, bottom: 12, zIndex: 9999, background: '#10231a', color: '#eafff2', padding: 12, borderRadius: 12, fontSize: 12, lineHeight: 1.5, pointerEvents: 'none' }}>
      <strong>Diagnóstico acceso</strong>
      <div>init={AUTH_INIT_MODE} evento={authDiagnostic.lastEvent} pantalla={accessDecision.screen}</div>
      <div>authReady={String(authReady)} user={String(Boolean(user))} currentUser={String(Boolean(auth.currentUser))} emailVerified={String(isEmailVerified)} bootstrap={String(isBootstrapAdmin)}</div>
      <div>userDocLoaded={String(userDocLoaded)} adminChecked={String(adminChecked)} roleCheckFailed={String(mobileRoleCheckFailed)} perfil={String(Boolean(cloudUserProfile))} tipo={cloudUserProfile?.accountType || 'sin perfil'} profileResolved={String(profileResolved)} hydrated={String(Boolean(user && hydratedUidRef.current === user.uid))} error={authDiagnostic.errorCode || 'ninguno'}</div>
    </aside>
  ) : null;

  useEffect(() => {
    if (!user || !authReady || !isEmailVerified || !profileResolved || !isOnline || !allowsBackgroundWork()) return;
    if (mobileOwnerShellActive && !mobileOwnerDataAccessAllowed) return;
    if (publicPassportTokenId || publicLostReportId) return;
    const warm = () => {
      if (!allowsBackgroundWork() || auth.currentUser?.uid !== user.uid) return;
      if (accessDecision.screen === 'vet_workspace' && accessDecision.canAccessVetWorkspace) VetWorkspaceSection.preload();
      else if (accessDecision.screen === 'owner_workspace' && accessDecision.canAccessOwnerWorkspace) PetTimelinePanel.preload();
    };
    const timer = window.setTimeout(warm, 1800);
    return () => window.clearTimeout(timer);
  }, [user, authReady, isEmailVerified, profileResolved, isOnline, accessDecision.screen, accessDecision.canAccessVetWorkspace, accessDecision.canAccessOwnerWorkspace, publicPassportTokenId, publicLostReportId]);

  const trackedAnalyticsModuleId = useMemo(
    () =>
      resolveActiveModuleId({
        adminConsoleOpen,
        isAdminUser,
        portalMode,
        ownerTab,
        expedienteViewMode,
        ownerIntentModule,
        vetSection: zoovioVetSection,
      }),
    [adminConsoleOpen, isAdminUser, portalMode, ownerTab, expedienteViewMode, ownerIntentModule, zoovioVetSection]
  );

  useEffect(() => {
    if (!authReady || !user || !isEmailVerified || !isOnline) return;
    if (!canTrackPilotUsage(analyticsConsentRef.current, user.uid, auth.currentUser?.uid, navigator.onLine, false)) return;
    if (accessDecision.screen !== 'owner_workspace' && accessDecision.screen !== 'vet_workspace') return;
    if (publicPassportTokenId || publicLostReportId) return;

    const nowIso = new Date().toISOString();
    const dayKey = nowIso.slice(0, 10);
    const roleContext: 'owner' | 'vet' | 'admin' =
      adminConsoleOpen && isAdminUser ? 'admin' : portalMode === 'vet' ? 'vet' : 'owner';

    if (sessionTrackedUidRef.current !== user.uid) {
      sessionTrackedUidRef.current = user.uid;
      void setDoc(doc(db, 'pilotAnalyticsEvents', sanitizeDocId('paev')), {
        uid: user.uid,
        roleContext,
        moduleId: trackedAnalyticsModuleId,
        eventType: 'session_start',
        actionName: 'verified_session_start',
        dayKey,
        createdAtIso: nowIso,
        createdAt: serverTimestamp(),
      }).catch(() => {});
    }

    const moduleVisitKey = `${user.uid}:${roleContext}:${trackedAnalyticsModuleId}`;
    if (lastTrackedModuleRef.current !== moduleVisitKey) {
      lastTrackedModuleRef.current = moduleVisitKey;
      void setDoc(doc(db, 'pilotAnalyticsEvents', sanitizeDocId('paev')), {
        uid: user.uid,
        roleContext,
        moduleId: trackedAnalyticsModuleId,
        eventType: 'module_visit',
        actionName: `visit_${trackedAnalyticsModuleId}`,
        dayKey,
        createdAtIso: nowIso,
        createdAt: serverTimestamp(),
      }).catch(() => {});
    }
  }, [
    authReady,
    user,
    isEmailVerified,
    isOnline,
    analyticsConsentUid,
    accessDecision.screen,
    publicPassportTokenId,
    publicLostReportId,
    adminConsoleOpen,
    isAdminUser,
    portalMode,
    trackedAnalyticsModuleId,
  ]);

  const displayedPets = useMemo(() => {
    if (isCloudMode) {
      return cloudPets.map((p) => ({
        id: p.id,
        name: p.name,
        species: p.species,
        birth: displayBirth(p.birthDate),
      }));
    }
    return localPets.map((p) => ({
      id: p.id,
      name: p.name,
      species: p.species,
      birth: p.birth,
    }));
  }, [isCloudMode, cloudPets, localPets]);

  const currentPetSummary = useMemo(() => {
    if (isCloudMode) {
      if (!activeCloudPet) return null;
      const hasRecordedWeight =
        activeCloudPet.notes !== NO_WEIGHT_MARKER && activeCloudPet.weightKg > 0;
      return {
        id: activeCloudPet.id,
        name: activeCloudPet.name,
        species: activeCloudPet.species,
        birth: displayBirth(activeCloudPet.birthDate),
        weightKg: hasRecordedWeight ? activeCloudPet.weightKg : undefined,
        photoUrl: activeCloudPet.photoUrl || '',
      };
    }
    return {
      id: activeLocalPet.id,
      name: activeLocalPet.name,
      species: activeLocalPet.species,
      birth: activeLocalPet.birth,
      weightKg: activeLocalPet.weightKg,
      photoUrl: activeLocalPet.photoUrl || '',
    };
  }, [isCloudMode, activeCloudPet, activeLocalPet]);

  // A UI scope revision also detects a fast A → B → A switch.
  const currentPetWorkspaceScope = JSON.stringify([user?.uid ?? '', portalMode, effectiveClinicOwnerUid, currentPetSummary?.id ?? '']);
  const committedPetWorkspace = useRef({ scope: currentPetWorkspaceScope, revision: 0 });
  useLayoutEffect(() => {
    if (committedPetWorkspace.current.scope === currentPetWorkspaceScope) return;
    committedPetWorkspace.current = {
      scope: currentPetWorkspaceScope,
      revision: committedPetWorkspace.current.revision + 1,
    };
    setPreviewDoc(null);
  }, [currentPetWorkspaceScope]);
  const isCurrentPetWorkspace = (revision: number) =>
    committedPetWorkspace.current.scope === currentPetWorkspaceScope &&
    committedPetWorkspace.current.revision === revision &&
    (!isCloudMode || isCurrentAccountSession(user?.uid));

  const buildLocalUnifiedEntries = useCallback(
    (pet: LocalPet): UnifiedEntry[] => {
      return pet.docs
        .map((d) => {
          const isVisit = d.kind === 'visit' || d.type === 'Consulta';
          const statusLabel = isVisit
            ? 'Registrada por el tutor'
            : d.sample
            ? 'Ejemplo'
            : d.file
            ? 'Archivo disponible'
            : 'Archivo pendiente';
          const facilityType = resolveVetFacilityType({
            clinicName: d.clinic,
            notes: d.notes,
            directoryClinics: localClinics,
          });
          return {
            key: `local_${pet.id}_${d.id}`,
            source: 'local' as const,
            id: d.id,
            petId: pet.id,
            petName: pet.name,
            title: d.title,
            typeLabel: d.type,
            date: d.date,
            clinic: d.clinic,
            statusLabel,
            weightKg: d.weightKg,
            notes: stripVetFacilityTypeTag(d.notes),
            followUp: d.followUp,
            sample: d.sample,
            hasFile: Boolean(d.file),
            fileName: d.file?.name,
            fileDataUrl: d.file?.data,
            facilityType,
            rawLocal: d,
          };
        })
        .sort((left, right) => right.date.localeCompare(left.date));
    },
    [localClinics]
  );

  const buildCloudUnifiedEntries = useCallback(
    (petId: string, petName: string, petDocs: PetDocument[], petRecs: MedicalRecord[]): UnifiedEntry[] => {
      const knownClinics = directoryClinics.length > 0 ? directoryClinics : clinics;
      const docEntries: UnifiedEntry[] = petDocs.map((d) => {
        const isSample = d.notes === '__sample__';
        const verificationStatus = normalizeVerificationStatus({
          explicitStatus: d.verificationStatus,
          notes: d.notes,
          fileName: d.fileName,
          sample: isSample,
        });
        const statusLabel = isSample
          ? 'Ejemplo'
          : verificationStatus === 'ocr_pendiente_revision'
          ? d.fileDataUrl
            ? CANONICAL_VERIFICATION_META.ocr_pendiente_revision.label
            : 'Archivo pendiente'
          : d.fileDataUrl
          ? CANONICAL_VERIFICATION_META[verificationStatus].label
          : 'Archivo pendiente';
        return {
          key: `doc_${petId}_${d.id}`,
          source: 'document',
          id: d.id,
          petId,
          petName,
          title: d.title,
          typeLabel: DOCTYPE_TO_LABEL[d.docType] || 'Otro',
          date: d.date,
          clinic: d.clinicSource,
          statusLabel,
          followUp: extractNextVaccineFromNotes(d.notes),
          sample: isSample,
          hasFile: Boolean(d.fileDataUrl),
          fileName: d.fileName,
          fileDataUrl: d.fileDataUrl,
          pendingSync: pendingHistoryIds.has(d.id),
          facilityType: resolveVetFacilityType({
            clinicName: d.clinicSource,
            notes: d.notes,
            directoryClinics: knownClinics,
          }),
          rawDoc: d,
        };
      });

      const recEntries: UnifiedEntry[] = petRecs.map((r) => {
        const isVisit = r.category === 'consulta';
        const isReminder = /\[Recordatorio creado con PetBot\]/i.test(r.notes || '');
        const canonicalStatus = normalizeVerificationStatus({
          explicitStatus: r.verificationStatus,
          notes: r.notes,
          addendaCount: r.addendaCount,
          sample: r.notes === '__sample__',
        });
        const statusLabel =
          isReminder && !isClinicVerifiedStatus(canonicalStatus)
            ? 'Recordatorio programado'
            : CANONICAL_VERIFICATION_META[canonicalStatus].label;
        const typeLabel: DocCategoryLabel | 'Consulta' = isVisit
          ? 'Consulta'
          : r.category === 'vacuna'
          ? 'Vacuna'
          : 'Historia clínica';
        const parsedRecordWeight =
          isVisit || r.category === 'control' || /\bkg\b/i.test(r.severityOrDose || '')
            ? extractWeightFromText(r.severityOrDose)
            : undefined;
        return {
          key: `rec_${petId}_${r.id}`,
          source: 'record',
          id: r.id,
          petId,
          petName,
          title: r.title,
          typeLabel,
          date: r.date,
          clinic: r.clinicOrVet,
          statusLabel,
          weightKg: parsedRecordWeight,
          notes: stripVetFacilityTypeTag(r.notes),
          followUp: r.nextDueDate,
          pendingSync: pendingHistoryIds.has(r.id),
          facilityType: resolveVetFacilityType({
            clinicName: r.clinicOrVet,
            notes: r.notes,
            directoryClinics: knownClinics,
          }),
          rawRecord: r,
        };
      });

      return [...docEntries, ...recEntries].sort((left, right) =>
        right.date.localeCompare(left.date)
      );
    },
    [pendingHistoryIds, directoryClinics, clinics]
  );

  // Unified chronological entries for the globally active pet
  const allEntries = useMemo<UnifiedEntry[]>(() => {
    if (!isCloudMode) {
      return buildLocalUnifiedEntries(activeLocalPet);
    }
    if (!activeCloudPet) return [];
    return buildCloudUnifiedEntries(activeCloudPet.id, activeCloudPet.name, documents, records);
  }, [
    isCloudMode,
    activeLocalPet,
    activeCloudPet,
    documents,
    records,
    buildLocalUnifiedEntries,
    buildCloudUnifiedEntries,
  ]);

  const effectiveHistoryPetFilter = useMemo(() => {
    if (historyPetFilter === 'all') return 'all';
    return displayedPets.some((p) => p.id === historyPetFilter) ? historyPetFilter : 'all';
  }, [historyPetFilter, displayedPets]);

  const allOwnerMedicalEntries = useMemo<UnifiedEntry[]>(() => {
    if (!isCloudMode) {
      return localPets.flatMap((pet) => buildLocalUnifiedEntries(pet));
    }
    return cloudPets.flatMap((pet) => {
      const data = cloudDataByPet[pet.id];
      return buildCloudUnifiedEntries(
        pet.id,
        pet.name,
        data?.docs || [],
        data?.records || []
      );
    });
  }, [
    isCloudMode,
    localPets,
    cloudPets,
    cloudDataByPet,
    buildLocalUnifiedEntries,
    buildCloudUnifiedEntries,
  ]);

  const ownerClinicalFollowUps = useMemo(() => buildClinicalFollowUps(
    allOwnerMedicalEntries.flatMap(entry => !entry.sample && !entry.pendingSync && entry.rawRecord ? [entry.rawRecord] : []),
    displayedPets.map(p => p.id)
  ), [allOwnerMedicalEntries, displayedPets]);

  const historyEntries = useMemo<UnifiedEntry[]>(() => {
    if (!isCloudMode) {
      if (effectiveHistoryPetFilter === 'all') {
        return [...allOwnerMedicalEntries].sort((left, right) =>
          right.date.localeCompare(left.date)
        );
      }
      const targetPet = localPets.find((pet) => pet.id === effectiveHistoryPetFilter);
      return targetPet ? buildLocalUnifiedEntries(targetPet) : [];
    }

    if (effectiveHistoryPetFilter === 'all') {
      return [...allOwnerMedicalEntries].sort((left, right) =>
        right.date.localeCompare(left.date)
      );
    }

    const targetPet = cloudPets.find((pet) => pet.id === effectiveHistoryPetFilter);
    if (!targetPet) return [];
    const data = cloudDataByPet[targetPet.id];
    return buildCloudUnifiedEntries(
      targetPet.id,
      targetPet.name,
      data?.docs || [],
      data?.records || []
    );
  }, [
    isCloudMode,
    effectiveHistoryPetFilter,
    allOwnerMedicalEntries,
    localPets,
    cloudPets,
    cloudDataByPet,
    buildLocalUnifiedEntries,
    buildCloudUnifiedEntries,
  ]);

  const growthHistory = useMemo(() => {
    const visitWeights: WeightChartPoint[] = allEntries
      .filter((entry) => !entry.sample && typeof entry.weightKg === 'number' && entry.weightKg > 0)
      .map((entry) => ({
        key: entry.key,
        entryKey: entry.key,
        entryId: entry.id,
        date: entry.date,
        weightKg: entry.weightKg as number,
        label: entry.title,
        clinic: entry.clinic,
        notes: entry.notes?.replace('[Emitido por veterinaria]', '').trim(),
        followUp: entry.followUp,
        statusLabel: entry.statusLabel,
        typeLabel: entry.typeLabel,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    const latestWeightKg =
      visitWeights.length > 0
        ? visitWeights[visitWeights.length - 1].weightKg
        : currentPetSummary?.weightKg;

    const deltaKg =
      visitWeights.length >= 2
        ? Math.round(
            (visitWeights[visitWeights.length - 1].weightKg - visitWeights[0].weightKg) * 100
          ) / 100
        : null;

    return {
      points: visitWeights,
      latestWeightKg,
      deltaKg,
    };
  }, [allEntries, currentPetSummary?.weightKg]);

  const chartWeightPoints = useMemo<WeightChartPoint[]>(() => {
    if (growthHistory.points.length > 0) return growthHistory.points;
    if (typeof currentPetSummary?.weightKg === 'number' && currentPetSummary.weightKg > 0) {
      return [
        {
          key: 'initial_weight',
          date: 'Inicial',
          label: 'Peso registrado en perfil',
          weightKg: currentPetSummary.weightKg,
          isBaseline: true,
        },
      ];
    }
    return [];
  }, [growthHistory.points, currentPetSummary?.weightKg]);

  const mergedAddendaByRecordId = useMemo<Record<string, ClinicalAddendum[]>>(() => {
    if (isCloudMode) return cloudAddendaByRecordId;
    const map: Record<string, ClinicalAddendum[]> = {};
    for (const add of localClinicalAddenda) {
      if (!map[add.recordId]) map[add.recordId] = [];
      map[add.recordId].push(add);
    }
    return map;
  }, [isCloudMode, cloudAddendaByRecordId, localClinicalAddenda]);

  const addendaCountByRecordId = useMemo<Record<string, number>>(() => {
    const counts: Record<string, number> = {};
    for (const [recId, list] of Object.entries(mergedAddendaByRecordId)) {
      counts[recId] = list.length;
    }
    return counts;
  }, [mergedAddendaByRecordId]);

  const vetAllClinicalPets = useMemo<Pet[]>(() => {
    const byId = new Map<string, Pet>();
    for (const p of cloudPets) byId.set(p.id, p);
    for (const p of grantedCloudPets) {
      if (!byId.has(p.id)) byId.set(p.id, p);
    }
    return Array.from(byId.values());
  }, [cloudPets, grantedCloudPets]);

  const vetCombinedDataByPet = useMemo<
    Record<string, { docs: PetDocument[]; records: MedicalRecord[] }>
  >(() => {
    const out: Record<string, { docs: PetDocument[]; records: MedicalRecord[] }> = {
      ...cloudDataByPet,
    };
    for (const [petId, bucket] of Object.entries(grantedCloudDataByPet)) {
      if (!out[petId]) out[petId] = bucket;
    }
    return out;
  }, [cloudDataByPet, grantedCloudDataByPet]);

  // Reuse the same in-memory projection for weight and timeline; no new reads or persistent cache.
  const vetUnifiedEntriesByPet = useMemo(() => {
    const out: Record<string, UnifiedEntry[]> = {};
    for (const pet of vetAllClinicalPets) {
      const bucket = vetCombinedDataByPet[pet.id];
      out[pet.id] = buildCloudUnifiedEntries(pet.id, pet.name, bucket?.docs || [], bucket?.records || []);
    }
    return out;
  }, [vetAllClinicalPets, vetCombinedDataByPet, buildCloudUnifiedEntries]);

  const weightPointsByPet = useMemo<Record<string, WeightChartPoint[]>>(() => {
    const out: Record<string, WeightChartPoint[]> = {};
    for (const pet of vetAllClinicalPets) {
      const entries = vetUnifiedEntriesByPet[pet.id] || [];
      const pts: WeightChartPoint[] = entries
        .filter((entry) => !entry.sample && typeof entry.weightKg === 'number' && entry.weightKg > 0)
        .map((entry) => ({
          key: entry.key,
          entryKey: entry.key,
          entryId: entry.id,
          date: entry.date,
          weightKg: entry.weightKg as number,
          label: entry.title,
          clinic: entry.clinic,
          notes: entry.notes?.replace('[Emitido por veterinaria]', '').trim(),
          followUp: entry.followUp,
          statusLabel: entry.statusLabel,
          typeLabel: entry.typeLabel,
        }))
        .sort((a, b) => a.date.localeCompare(b.date));

      if (pts.length > 0) {
        out[pet.id] = pts;
      } else if (pet.notes !== NO_WEIGHT_MARKER && typeof pet.weightKg === 'number' && pet.weightKg > 0) {
        out[pet.id] = [
          {
            key: `initial_weight_${pet.id}`,
            date: 'Inicial',
            label: 'Peso registrado en perfil',
            weightKg: pet.weightKg,
            isBaseline: true,
          },
        ];
      } else {
        out[pet.id] = [];
      }
    }
    return out;
  }, [vetAllClinicalPets, vetUnifiedEntriesByPet]);

  const timelineEventsByPet = useMemo<Record<string, TimelineEvent[]>>(() => {
    const out: Record<string, TimelineEvent[]> = {};
    for (const pet of vetAllClinicalPets) {
      const entries = vetUnifiedEntriesByPet[pet.id] || [];
      out[pet.id] = buildPetTimelineEvents({
        petId: pet.id,
        petName: pet.name,
        speciesLabel: displaySpecies(pet.species),
        petBirthDate: pet.birthDate,
        initialWeightKg: pet.weightKg,
        addendaCountByRecordId,
        entries: entries.map((e) => ({
          id: e.id,
          source: e.source,
          title: e.title,
          typeLabel: e.typeLabel,
          date: e.date,
          clinic: e.clinic,
          statusLabel: e.statusLabel,
          weightKg: e.weightKg,
          notes: e.notes,
          followUp: e.followUp,
          sample: e.sample,
          fileName: e.fileName,
          fileDataUrl: e.fileDataUrl,
          rawRecord: e.rawRecord,
          rawDoc: e.rawDoc,
        })),
        appointments: vetAppointments.filter((a) => a.petId === pet.id),
      });
    }
    return out;
  }, [vetAllClinicalPets, vetUnifiedEntriesByPet, vetAppointments, addendaCountByRecordId]);

  const closeEmergencyQr = useCallback(() => {
    emergencyQrGate.invalidate();
    setEmergencyQrOpen(false);
    setEmergencyQrToken(null);
    setEmergencyQrError('');
    setCreatingEmergencyQr(false);
  }, [emergencyQrGate]);

  useLayoutEffect(() => {
    closeEmergencyQr();
  }, [closeEmergencyQr, user?.uid, portalMode, effectiveClinicOwnerUid, currentPetSummary?.id]);

  useEffect(() => {
    setSelectedWeightPointKey(null);
  }, [currentPetSummary?.id]);

  const petVaccineAlerts = useMemo<PetVaccineAlertSummary[]>(() => {
    const todayUtcMs = getTodayUtcMs();
    const summaries: PetVaccineAlertSummary[] = [];

    if (!isCloudMode) {
      for (const pet of localPets) {
        const reasons: string[] = [];
        for (const d of pet.docs) {
          const isVaccine = d.type === 'Vacuna';
          if (!isVaccine) continue;

          if (!d.sample && !d.file) {
            reasons.push(`${d.title}: vacuna pendiente por adjuntar`);
          }

          if (d.followUp) {
            const dueReason = formatVaccineDueReason(d.title, d.followUp, todayUtcMs);
            if (dueReason) reasons.push(dueReason);
          } else if (!d.sample) {
            const scheduledMs = parseIsoDayUtcMs(d.date);
            if (scheduledMs !== null && scheduledMs >= todayUtcMs) {
              const dueReason = formatVaccineDueReason(d.title, d.date, todayUtcMs);
              if (dueReason) reasons.push(dueReason);
            }
          }
        }
        if (reasons.length > 0) {
          summaries.push({ petId: pet.id, petName: pet.name, reasons });
        }
      }
      return summaries;
    }

    for (const pet of cloudPets) {
      const petData = cloudDataByPet[pet.id];
      if (!petData) continue;
      const reasons: string[] = [];

      for (const d of petData.docs) {
        if (d.docType !== 'carne_vacunas') continue;
        const isSample = d.notes === '__sample__';
        if (!isSample && !d.fileDataUrl) {
          reasons.push(`${d.title}: vacuna pendiente por adjuntar`);
        }

        const nextVacDate = extractNextVaccineFromNotes(d.notes);
        if (nextVacDate) {
          const dueReason = formatVaccineDueReason(d.title, nextVacDate, todayUtcMs);
          if (dueReason) reasons.push(dueReason);
        } else if (!isSample) {
          const scheduledMs = parseIsoDayUtcMs(d.date);
          if (scheduledMs !== null && scheduledMs >= todayUtcMs) {
            const dueReason = formatVaccineDueReason(d.title, d.date, todayUtcMs);
            if (dueReason) reasons.push(dueReason);
          }
        }
      }

      for (const r of petData.records) {
        if (r.category !== 'vacuna') continue;
        if (r.status === 'pendiente') {
          reasons.push(`${r.title}: vacuna pendiente`);
        }
        if (r.nextDueDate) {
          const dueReason = formatVaccineDueReason(r.title, r.nextDueDate, todayUtcMs);
          if (dueReason) reasons.push(dueReason);
        }
      }

      if (reasons.length > 0) {
        summaries.push({ petId: pet.id, petName: pet.name, reasons });
      }
    }

    return summaries;
  }, [isCloudMode, localPets, cloudPets, cloudDataByPet]);

  const vaccineAlertsByPetId = useMemo(() => {
    const map = new Map<string, PetVaccineAlertSummary>();
    for (const alert of petVaccineAlerts) {
      map.set(alert.petId, alert);
    }
    return map;
  }, [petVaccineAlerts]);

  const activePetAlert = currentPetSummary
    ? vaccineAlertsByPetId.get(currentPetSummary.id)
    : undefined;

  const deferredHistoryQuery = useDeferredValue(searchQuery);
  const baseFilteredHistoryEntries = useMemo(() => {
    const q = deferredHistoryQuery.trim().toLocaleLowerCase('es');
    return historyEntries.filter(
      (entry) =>
        (!typeFilter || entry.typeLabel === typeFilter) &&
        (!dateFrom || (Boolean(entry.date) && entry.date >= dateFrom)) &&
        (!dateTo || (Boolean(entry.date) && entry.date <= dateTo)) &&
        `${entry.title} ${entry.clinic} ${entry.petName}`.toLocaleLowerCase('es').includes(q)
    );
  }, [historyEntries, deferredHistoryQuery, typeFilter, dateFrom, dateTo]);

  const historyFacilityCounts = useMemo(() => {
    let clinica = 0;
    let consultorio = 0;
    for (const entry of baseFilteredHistoryEntries) {
      if (entry.facilityType === 'clinica') clinica += 1;
      else if (entry.facilityType === 'consultorio') consultorio += 1;
    }
    return {
      all: baseFilteredHistoryEntries.length,
      clinica,
      consultorio,
    };
  }, [baseFilteredHistoryEntries]);

  const filteredEntries = useMemo(() => {
    if (facilityFilter === 'all') return baseFilteredHistoryEntries;
    return baseFilteredHistoryEntries.filter((entry) =>
      matchesVetFacilityFilter(entry.facilityType || 'sin_especificar', facilityFilter)
    );
  }, [baseFilteredHistoryEntries, facilityFilter]);

  const hasActiveHistoryFilters = Boolean(
    searchQuery.trim() ||
      typeFilter ||
      facilityFilter !== 'all' ||
      dateFrom ||
      dateTo ||
      effectiveHistoryPetFilter !== 'all'
  );

  const getPetPassportResolved = useCallback(
    (petId: string): PetPassport => {
      const stored = isCloudMode ? cloudPassports[petId] : localPassports[petId];
      if (stored) return stored;

      const ownerName = user?.displayName || 'Tutor Zoovio Pet';
      const emergencyRaw = isCloudMode
        ? cloudPets.find((p) => p.id === petId)?.emergencyContact || ''
        : '';

      const base = createDefaultPassport({
        petId,
        ownerId: user?.uid || 'guest',
        ownerDisplayName: ownerName,
        emergencyContact: emergencyRaw,
      });

      if (isCloudMode) {
        const recs = cloudDataByPet[petId]?.records || [];
        const allergyTitles = recs
          .filter((r) => r.category === 'alergia')
          .map((r) => r.title);
        const medTitles = recs
          .filter((r) => r.category === 'medicamento')
          .map((r) => `${r.title}${r.severityOrDose ? ` (${r.severityOrDose})` : ''}`);
        if (allergyTitles.length > 0) base.allergies = allergyTitles;
        if (medTitles.length > 0) base.permanentMedications = medTitles;
      }
      return base;
    },
    [isCloudMode, cloudPassports, localPassports, user, cloudPets, cloudDataByPet]
  );

  const activePassport = useMemo<PetPassport | null>(() => {
    if (!currentPetSummary) return null;
    return getPetPassportResolved(currentPetSummary.id);
  }, [currentPetSummary, getPetPassportResolved]);

  const activePetFullMeta = useMemo(() => {
    if (!currentPetSummary) return null;
    if (isCloudMode && activeCloudPet) {
      return {
        breed: activeCloudPet.breed === 'Mestizo' ? 'Mestizo' : activeCloudPet.breed,
        sex: activeCloudPet.sex,
        microchip: activeCloudPet.microchip,
        neutered: activeCloudPet.neutered,
        notes: activeCloudPet.notes === NO_WEIGHT_MARKER ? '' : activeCloudPet.notes,
        birthRaw: activeCloudPet.birthDate,
        size: activeCloudPet.size,
        color: activeCloudPet.color || '',
        birthDatePrecision: activeCloudPet.birthDatePrecision,
        profileStatus: activeCloudPet.profileStatus || 'activo',
      };
    }
    return {
      breed: activeLocalPet.breed || '',
      sex: activeLocalPet.sex || ('Hembra' as const),
      microchip: activeLocalPet.microchip || '',
      neutered: Boolean(activeLocalPet.neutered),
      notes: activeLocalPet.notes || '',
      birthRaw: activeLocalPet.birth || '',
      size: undefined as PetSizeCategory | undefined,
      color: '',
      birthDatePrecision: undefined as PetBirthPrecision | undefined,
      profileStatus: 'activo' as PetProfileStatus,
    };
  }, [currentPetSummary, isCloudMode, activeCloudPet, activeLocalPet]);

  const buildCompletenessForPet = useCallback(
    (petId: string): CompletenessReport => {
      const pass = getPetPassportResolved(petId);
      if (isCloudMode) {
        const pet = cloudPets.find((p) => p.id === petId);
        const data = cloudDataByPet[petId];
        const docsList = data?.docs || [];
        const recsList = data?.records || [];
        const vacCount =
          docsList.filter((d) => d.docType === 'carne_vacunas' && d.notes !== '__sample__').length +
          recsList.filter((r) => r.category === 'vacuna').length;
        const docCount = docsList.filter((d) => d.notes !== '__sample__').length;
        const hasRealWeight = pet ? pet.notes !== NO_WEIGHT_MARKER && pet.weightKg > 0 : false;
        return evaluateCompleteness({
          petName: pet?.name || '',
          species: pet?.species || 'Perro',
          breed: pet?.breed,
          sex: pet?.sex,
          birthDate: pet?.birthDate,
          weightKg: hasRealWeight ? pet?.weightKg : undefined,
          photoUrl: pet?.photoUrl,
          microchip: pet?.microchip,
          neuteredKnown: pet?.neutered,
          notes: pet?.notes === NO_WEIGHT_MARKER ? '' : pet?.notes,
          passport: pass,
          ownerName: user?.displayName || pass.ownerDisplayName,
          ownerContact: user?.email || pass.authorizedContactNote,
          vaccineCount: vacCount,
          documentCount: docCount,
          canManageClinicalDocs: documentsClinicalPermission.allowed,
          lastUpdatedIso: pass.updatedAtIso,
        });
      }

      const lp = localPets.find((p) => p.id === petId);
      const nonSampleDocs = (lp?.docs || []).filter((d) => !d.sample);
      const vacCount = nonSampleDocs.filter((d) => d.type === 'Vacuna').length;
      return evaluateCompleteness({
        petName: lp?.name || '',
        species: lp?.species || 'Perro',
        breed: lp?.breed,
        sex: lp?.sex,
        birthDate: lp?.birth,
        weightKg: lp?.weightKg,
        photoUrl: lp?.photoUrl,
        microchip: lp?.microchip,
        neuteredKnown: lp?.neutered,
        notes: lp?.notes,
        passport: pass,
        ownerName: pass.ownerDisplayName,
        ownerContact: pass.authorizedContactNote,
        vaccineCount: vacCount,
        documentCount: nonSampleDocs.length,
        canManageClinicalDocs: documentsClinicalPermission.allowed,
        lastUpdatedIso: pass.updatedAtIso,
      });
    },
    [
      getPetPassportResolved,
      isCloudMode,
      cloudPets,
      cloudDataByPet,
      user,
      localPets,
      documentsClinicalPermission.allowed,
    ]
  );

  const activeCompletenessReport = useMemo<CompletenessReport | null>(() => {
    if (!currentPetSummary) return null;
    return buildCompletenessForPet(currentPetSummary.id);
  }, [currentPetSummary, buildCompletenessForPet]);

  const timelineEvents = useMemo<TimelineEvent[]>(() => {
    if (!currentPetSummary) return [];
    return buildPetTimelineEvents({
      petId: currentPetSummary.id,
      petName: currentPetSummary.name,
      speciesLabel: displaySpecies(currentPetSummary.species),
      petBirthDate: currentPetSummary.birth,
      initialWeightKg: currentPetSummary.weightKg,
      addendaCountByRecordId,
      entries: allEntries.map((e) => ({
        id: e.id,
        source: e.source,
        title: e.title,
        typeLabel: e.typeLabel,
        date: e.date,
        clinic: e.clinic,
        statusLabel: e.statusLabel,
        weightKg: e.weightKg,
        notes: e.notes,
        followUp: e.followUp,
        sample: e.sample,
        fileName: e.fileName,
        fileDataUrl: e.fileDataUrl,
        rawRecord: e.rawRecord,
        rawDoc: e.rawDoc,
      })),
      appointments: isCloudMode ? ownerAppointments : [],
    });
  }, [currentPetSummary, allEntries, isCloudMode, ownerAppointments, addendaCountByRecordId]);

  useEffect(() => {
    if (ownerCareTarget && (ownerIntentModule !== 'zoovio_health' || portalMode !== 'owner' ||
      ownerCareTarget.petId !== currentPetSummary?.id)) setOwnerCareTarget(null);
  }, [ownerCareTarget, ownerIntentModule, portalMode, currentPetSummary?.id]);

  const activePetQrTokens = useMemo(() => {
    if (!currentPetSummary) return [];
    const list = isCloudMode ? cloudQrTokens : localQrTokens;
    return list.filter((t) => t.petId === currentPetSummary.id);
  }, [currentPetSummary, isCloudMode, cloudQrTokens, localQrTokens]);

  const activePetAuditLogs = useMemo(() => {
    if (!currentPetSummary) return [];
    const list = isCloudMode ? cloudAuditLogs : localAuditLogs;
    return list.filter((l) => l.petId === currentPetSummary.id);
  }, [currentPetSummary, isCloudMode, cloudAuditLogs, localAuditLogs]);

  const activeVaccinesSummaryList = useMemo(() => {
    return allEntries
      .filter((e) => !e.sample && (e.typeLabel === 'Vacuna' || e.rawRecord?.category === 'vacuna'))
      .map((e) =>
        [e.title, e.date, e.clinic, e.followUp ? `Próxima: ${e.followUp}` : '']
          .filter(Boolean)
          .join(' · ')
      );
  }, [allEntries]);

  const healthSummaryInput = useMemo<Omit<ConfigurableHealthSummaryInput, 'sections'> | null>(() => {
    if (!currentPetSummary || !activePassport || !activePetFullMeta) return null;
    const emergencyLine = [
      activePassport.emergencyContactName,
      activePassport.emergencyContactRelation ? `(${activePassport.emergencyContactRelation})` : '',
      activePassport.emergencyContactPhone,
    ]
      .filter(Boolean)
      .join(' ');
    const clinicLine = [activePassport.habitualClinicName, activePassport.habitualClinicPhone]
      .filter(Boolean)
      .join(' · ');

    const vaccines = allEntries
      .filter((e) => !e.sample && (e.typeLabel === 'Vacuna' || e.rawRecord?.category === 'vacuna'))
      .map((e) => ({
        title: e.title,
        date: e.date,
        clinic: e.clinic,
        followUp: e.followUp,
        verified: Boolean(e.notes?.includes('[Emitido por veterinaria]')),
      }));

    const consultations = allEntries
      .filter((e) => !e.sample && e.typeLabel !== 'Vacuna')
      .map((e) => ({
        title: e.title,
        typeLabel: e.typeLabel,
        date: e.date,
        clinic: e.clinic,
        notes: e.notes?.replace('[Emitido por veterinaria]', '').trim(),
        verified: Boolean(e.notes?.includes('[Emitido por veterinaria]')),
      }));

    return {
      petName: currentPetSummary.name,
      speciesLabel: displaySpecies(currentPetSummary.species),
      breed: activePetFullMeta.breed === 'Por completar' ? '' : activePetFullMeta.breed,
      sex: activePetFullMeta.sex,
      birthDate: currentPetSummary.birth,
      weightKg: growthHistory.latestWeightKg,
      microchip: activePetFullMeta.microchip,
      photoUrl: currentPetSummary.photoUrl,
      passportCode: activePassport.passportCode,
      ownerDisplayName: activePassport.ownerDisplayName,
      emergencyContactLine: emergencyLine,
      authorizedContactNote: activePassport.authorizedContactNote,
      habitualClinicLine: clinicLine,
      allergies: activePassport.allergies,
      noKnownAllergies: activePassport.noKnownAllergies,
      chronicConditions: activePassport.chronicConditions,
      permanentMedications: activePassport.permanentMedications,
      vaccines,
      consultations,
      lastUpdatedLabel: activeCompletenessReport?.lastUpdatedLabel || 'Hoy',
    };
  }, [
    currentPetSummary,
    activePassport,
    activePetFullMeta,
    allEntries,
    growthHistory.latestWeightKg,
    activeCompletenessReport,
  ]);

  const appendAuditLog = async (
    petId: string,
    action: AuditActionType,
    targetLabel: string,
    details: string,
    batch?: WriteBatch
  ) => {
    const actorName = (user?.displayName || activePassport?.ownerDisplayName || 'Tutor Zoovio Pet').slice(
      0,
      80
    );
    const nowIso = new Date().toISOString();

    if (!isCloudMode || !user) {
      const logEntry: PassportAuditLog = {
        id: crypto.randomUUID(),
        ownerId: 'guest',
        petId,
        actorUid: 'guest',
        actorName,
        action,
        targetLabel: targetLabel.slice(0, 120),
        details: details.slice(0, 300),
        createdAtIso: nowIso,
      };
      const next = [logEntry, ...localAuditLogs].slice(0, 80);
      setLocalAuditLogs(next);
      saveLocalAuditLogs(next);
      return;
    }

    const logId = sanitizeDocId('log');
    const safeTarget = targetLabel.slice(0, 120);
    const safeDetails = details.slice(0, 300);
    const logRef = doc(db, 'auditLogs', logId);
    const logData = { ownerId: user.uid, petId, actorUid: user.uid, actorName, action, targetLabel: safeTarget, details: safeDetails, createdAt: serverTimestamp() };
    if (batch) {
      batch.set(logRef, logData);
      return;
    }
    const optimisticLog: PassportAuditLog = {
      id: logId,
      ownerId: user.uid,
      petId,
      actorUid: user.uid,
      actorName,
      action,
      targetLabel: safeTarget,
      details: safeDetails,
      createdAtIso: nowIso,
    };

    const queueLogOffline = () => {
      setCloudAuditLogs((prev) => [optimisticLog, ...prev].slice(0, 100));
      queueOfflineOperation({
        opId: createOfflineOperationId('log'),
        createdAtIso: nowIso,
        kind: 'append_audit_log',
        logId,
        payload: {
          petId,
          actorName,
          action,
          targetLabel: safeTarget,
          details: safeDetails,
        },
      });
    };

    if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      queueLogOffline();
      return;
    }

    try {
      await setDoc(logRef, logData);
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        queueLogOffline();
        return;
      }
      throw err;
    }
  };

  const upsertPassportForPet = async (petId: string, nextPassport: PetPassport) => {
    const nowIso = new Date().toISOString();
    const stamped: PetPassport = {
      ...nextPassport,
      petId,
      updatedAtIso: nowIso,
    };

    if (!isCloudMode || !user) {
      const nextMap = { ...localPassports, [petId]: stamped };
      setLocalPassports(nextMap);
      saveLocalPassports(nextMap);
      return;
    }

    const existingCloud = cloudPassports[petId];
    const firestorePayload = {
      petId,
      ownerId: user.uid,
      passportCode: stamped.passportCode.slice(0, FIELD_LIMITS.PASSPORT_CODE_MAX),
      physicalTraits: stamped.physicalTraits.slice(0, FIELD_LIMITS.PHYSICAL_TRAITS_MAX),
      allergies: stamped.allergies.slice(0, 20),
      noKnownAllergies: Boolean(stamped.noKnownAllergies),
      chronicConditions: stamped.chronicConditions.slice(0, 20),
      permanentMedications: stamped.permanentMedications.slice(0, 20),
      habitualClinicName: stamped.habitualClinicName.slice(0, 120),
      habitualClinicPhone: stamped.habitualClinicPhone.slice(0, 60),
      emergencyContactName: stamped.emergencyContactName.slice(0, 80),
      emergencyContactRelation: stamped.emergencyContactRelation.slice(0, 60),
      emergencyContactPhone: stamped.emergencyContactPhone.slice(0, 40),
      authorizedContactNote: stamped.authorizedContactNote.slice(0, 200),
      ownerDisplayName: (stamped.ownerDisplayName || user.displayName || 'Tutor Zoovio Pet').slice(
        0,
        80
      ),
      lastModifiedByUid: user.uid,
      lastModifiedByName: (user.displayName || 'Tutor Zoovio Pet').slice(0, 80),
    };

    const queuePassportOffline = () => {
      setCloudPassports((prev) => ({
        ...prev,
        [petId]: {
          ...stamped,
          createdAt: existingCloud?.createdAt || Timestamp.now(),
          updatedAt: Timestamp.now(),
        },
      }));
      queueOfflineOperation({
        opId: createOfflineOperationId('pass'),
        createdAtIso: nowIso,
        kind: 'upsert_passport',
        petId,
        passport: stamped,
      });
    };

    if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      queuePassportOffline();
      return;
    }

    try {
      if (existingCloud?.createdAt) {
        await updateDoc(doc(db, 'petPassports', petId), {
          ...firestorePayload,
          createdAt: existingCloud.createdAt,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'petPassports', petId), {
          ...firestorePayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        queuePassportOffline();
        return;
      }
      throw err;
    }
  };

  const openProgressiveWizard = (mode: 'create' | 'edit', step: 1 | 2 | 3 = 1) => {
    setPetWizardMode(mode);
    setPetWizardStep(step);
    setPetWizardOpen(true);
  };

  const progressiveInitialDraft = useMemo<ProgressivePetDraft>(() => {
    if (petWizardMode === 'create' || !currentPetSummary || !activePetFullMeta || !activePassport) {
      return {
        name: '',
        species: 'Perro',
        photoUrl: '',
        breed: '',
        sex: 'Hembra',
        birthDate: '',
        weightKg: '',
        microchip: '',
        neutered: false,
        habitualClinicName: '',
        habitualClinicPhone: '',
        allergiesText: '',
        noKnownAllergies: false,
        chronicConditionsText: '',
        permanentMedicationsText: '',
        physicalTraits: '',
        emergencyContactName: '',
        emergencyContactRelation: '',
        emergencyContactPhone: '',
        ownerDisplayName: user?.displayName || 'Tutor Zoovio Pet',
        authorizedContactNote: '',
        notes: '',
      };
    }

    return {
      petId: currentPetSummary.id,
      name: currentPetSummary.name,
      species: currentPetSummary.species,
      photoUrl: currentPetSummary.photoUrl,
      breed: activePetFullMeta.breed === 'Por completar' ? '' : activePetFullMeta.breed,
      sex: activePetFullMeta.sex,
      birthDate: activePetFullMeta.birthRaw === 'Sin fecha' ? '' : activePetFullMeta.birthRaw,
      size: activePetFullMeta.size,
      color: activePetFullMeta.color,
      birthDatePrecision: activePetFullMeta.birthDatePrecision,
      profileStatus: activePetFullMeta.profileStatus,
      weightKg: currentPetSummary.weightKg ? String(currentPetSummary.weightKg) : '',
      microchip: activePetFullMeta.microchip,
      neutered: activePetFullMeta.neutered,
      habitualClinicName: activePassport.habitualClinicName,
      habitualClinicPhone: activePassport.habitualClinicPhone,
      allergiesText: activePassport.allergies.join(', '),
      noKnownAllergies: activePassport.noKnownAllergies,
      chronicConditionsText: activePassport.chronicConditions.join(', '),
      permanentMedicationsText: activePassport.permanentMedications.join(', '),
      physicalTraits: activePassport.physicalTraits,
      emergencyContactName: activePassport.emergencyContactName,
      emergencyContactRelation: activePassport.emergencyContactRelation,
      emergencyContactPhone: activePassport.emergencyContactPhone,
      ownerDisplayName: activePassport.ownerDisplayName,
      authorizedContactNote: activePassport.authorizedContactNote,
      notes: activePetFullMeta.notes,
    };
  }, [petWizardMode, currentPetSummary, activePetFullMeta, activePassport, user?.displayName]);

  const handleSaveProgressivePet = async (draft: ProgressivePetDraft, savedStep: 1 | 2 | 3) => {
    const release = criticalWrites.tryAcquire('pet');
    if (!release) {
      setStatusMessage('Hay un guardado en curso. Espera a que finalice.');
      return;
    }
    try {
    const saveRevision = committedPetWorkspace.current.revision;
    const cleanName = draft.name.trim().slice(0, FIELD_LIMITS.PET_NAME_MAX);
    const canModifyWeight = portalMode === 'vet';
    const parsedWeight = canModifyWeight
      ? parseOptionalWeightKg(draft.weightKg)
      : { valid: true, value: null as number | null };
    const targetId =
      petWizardMode === 'edit' && draft.petId
        ? draft.petId
        : isCloudMode
        ? sanitizeDocId('pet')
        : crypto.randomUUID();
    const existingLocalPet =
      petWizardMode === 'edit' ? localPets.find((p) => p.id === targetId) : undefined;
    const existingCloudPet =
      petWizardMode === 'edit' ? cloudPets.find((p) => p.id === targetId) : undefined;

    const basePassport = getPetPassportResolved(targetId);
    const nextPassport: PetPassport = {
      ...basePassport,
      petId: targetId,
      ownerId: user?.uid || 'guest',
      physicalTraits: draft.physicalTraits.trim().slice(0, FIELD_LIMITS.PHYSICAL_TRAITS_MAX),
      allergies: draft.noKnownAllergies ? [] : parsePassportCommaList(draft.allergiesText),
      noKnownAllergies: draft.noKnownAllergies,
      chronicConditions: parsePassportCommaList(draft.chronicConditionsText),
      permanentMedications: parsePassportCommaList(draft.permanentMedicationsText),
      habitualClinicName: draft.habitualClinicName.trim().slice(0, 120),
      habitualClinicPhone: draft.habitualClinicPhone.trim().slice(0, 60),
      emergencyContactName: draft.emergencyContactName.trim().slice(0, 80),
      emergencyContactRelation: draft.emergencyContactRelation.trim().slice(0, 60),
      emergencyContactPhone: draft.emergencyContactPhone.trim().slice(0, 40),
      authorizedContactNote: draft.authorizedContactNote.trim().slice(0, 200),
      ownerDisplayName: (draft.ownerDisplayName || user?.displayName || 'Tutor Zoovio Pet').slice(0, 80),
      lastModifiedByUid: user?.uid || 'guest',
      lastModifiedByName: (user?.displayName || 'Tutor Zoovio Pet').slice(0, 80),
    };

    setSavingWizardPet(true);
    try {
      if (!isCloudMode) {
        const preservedLocalWeight = canModifyWeight
          ? parsedWeight.value !== null
            ? parsedWeight.value
            : existingLocalPet?.weightKg
          : existingLocalPet?.weightKg;
        const nextLocalPet: LocalPet = {
          id: targetId,
          name: cleanName,
          species: draft.species,
          breed: draft.breed.trim(),
          sex: draft.sex,
          birth: draft.birthDate.trim(),
          ...(typeof preservedLocalWeight === 'number' ? { weightKg: preservedLocalWeight } : {}),
          microchip: draft.microchip.trim(),
          neutered: draft.neutered,
          ...(draft.photoUrl ? { photoUrl: draft.photoUrl } : {}),
          notes: draft.notes.trim(),
          docs: existingLocalPet?.docs || [],
        };
        const nextPets =
          petWizardMode === 'edit'
            ? localPets.map((p) => (p.id === targetId ? nextLocalPet : p))
            : [...localPets, nextLocalPet];
        setLocalPets(nextPets);
        saveLocalPets(nextPets);
      } else if (user) {
        const emergencyCompact = [
          nextPassport.emergencyContactName,
          nextPassport.emergencyContactPhone,
        ]
          .filter(Boolean)
          .join(' · ')
          .slice(0, 100);

        const resolvedCloudWeight = canModifyWeight
          ? parsedWeight.value !== null
            ? parsedWeight.value
            : existingCloudPet?.weightKg || 1
          : existingCloudPet?.weightKg || 1;
        const resolvedCloudNotes = canModifyWeight
          ? parsedWeight.value !== null
            ? draft.notes.trim().slice(0, FIELD_LIMITS.NOTES_MAX)
            : draft.notes.trim() || NO_WEIGHT_MARKER
          : petWizardMode === 'edit' && existingCloudPet
          ? existingCloudPet.notes === NO_WEIGHT_MARKER
            ? NO_WEIGHT_MARKER
            : draft.notes.trim().slice(0, FIELD_LIMITS.NOTES_MAX)
          : draft.notes.trim() || NO_WEIGHT_MARKER;

        const petFields = {
          name: cleanName,
          species: draft.species,
          breed: (draft.breed.trim() || 'Por completar').slice(0, FIELD_LIMITS.BREED_MAX),
          birthDate: (draft.birthDate.trim() || 'Sin fecha').slice(0, 20),
          weightKg: resolvedCloudWeight,
          sex: draft.sex,
          microchip: draft.microchip.trim().slice(0, 40),
          neutered: draft.neutered,
          photoUrl: draft.photoUrl.slice(0, FIELD_LIMITS.PET_PHOTO_URL_MAX),
          emergencyContact: emergencyCompact,
          notes: resolvedCloudNotes,
          ...(draft.size ? { size: draft.size } : {}),
          ...(draft.color !== undefined ? { color: draft.color.trim().slice(0, 40) } : {}),
          ...(draft.birthDatePrecision ? { birthDatePrecision: draft.birthDatePrecision } : {}),
          ...(draft.profileStatus ? { profileStatus: draft.profileStatus } : {}),
        };

        const queuePetOffline = () => {
          const nowTs = Timestamp.now();
          const optimisticPet: Pet = {
            id: targetId,
            ownerId: user.uid,
            ...petFields,
            createdAt: nowTs,
            updatedAt: nowTs,
          };
          setCloudPets((prev) =>
            petWizardMode === 'edit'
              ? prev.map((p) =>
                  p.id === targetId
                    ? { ...p, ...optimisticPet, createdAt: p.createdAt || nowTs }
                    : p
                )
              : [...prev, optimisticPet]
          );
          queueOfflineOperation({
            opId: createOfflineOperationId('pet'),
            createdAtIso: new Date().toISOString(),
            kind: 'upsert_pet',
            petId: targetId,
            isUpdate: petWizardMode === 'edit',
            payload: petFields,
          });
        };

        if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
          queuePetOffline();
        } else {
          try {
            if (petWizardMode === 'edit') {
              await updateDoc(doc(db, 'pets', targetId), {
                ...petFields,
                updatedAt: serverTimestamp(),
              });
            } else {
              await setDoc(doc(db, 'pets', targetId), {
                ...petFields,
                ownerId: user.uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          } catch (err) {
            if (!isCurrentAccountSession(user.uid)) return;
            if (isNetworkOfflineError(err)) {
              queuePetOffline();
            } else {
              throw err;
            }
          }
        }
      }

      if (user && !isCurrentAccountSession(user.uid)) return;
      await upsertPassportForPet(targetId, nextPassport);
      if (user && !isCurrentAccountSession(user.uid)) return;
      await appendAuditLog(
        targetId,
        petWizardMode === 'create' ? 'crear_mascota' : 'actualizar_perfil',
        `${cleanName} (Paso ${savedStep}/3)`,
        petWizardMode === 'create'
          ? 'Registro progresivo inicial guardado.'
          : 'Expediente actualizado desde registro progresivo.'
      );

      // The original write may finish, but must not switch a newer selection.
      const firstPetBecameActive =
        petWizardMode === 'create' &&
        !currentPetSummary &&
        committedPetWorkspace.current.revision === saveRevision + 1 &&
        committedPetWorkspace.current.scope === JSON.stringify([user?.uid ?? '', portalMode, effectiveClinicOwnerUid, targetId]) &&
        (!isCloudMode || isCurrentAccountSession(user?.uid));
      if (!isCurrentPetWorkspace(saveRevision) && !firstPetBecameActive) return;
      if (petWizardMode === 'create') {
        if (isCloudMode) setActiveCloudPetId(targetId);
        else setActiveLocalPetId(targetId);
      }
      setPetWizardOpen(false);
      const offlineSaved =
        isCloudMode && (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine));
      setStatusMessage(
        offlineSaved
          ? `Expediente de ${cleanName} guardado sin conexión. Se sincronizará automáticamente al reconectar.`
          : petWizardMode === 'create'
          ? `Mascota ${cleanName} registrada (paso ${savedStep}/3). Puedes completar más datos en cualquier momento.`
          : `Expediente de ${cleanName} actualizado.`
      );
    } finally {
      setSavingWizardPet(false);
    }
    } finally { release(); }
  };

  const handleSavePetAvatarPhoto = async (nextPhotoUrl: string) => {
    if (!currentPetSummary) return;
    const petId = currentPetSummary.id;
    const cleanPhoto = nextPhotoUrl.trim().slice(0, FIELD_LIMITS.PET_PHOTO_URL_MAX);

    if (!isCloudMode) {
      const nextPets = localPets.map((p) =>
        p.id === petId ? { ...p, photoUrl: cleanPhoto || undefined } : p
      );
      setLocalPets(nextPets);
      saveLocalPets(nextPets);
    } else if (user) {
      const queuePhotoOffline = () => {
        setCloudPets((prev) =>
          prev.map((p) => (p.id === petId ? { ...p, photoUrl: cleanPhoto } : p))
        );
        queueOfflineOperation({
          opId: createOfflineOperationId('photo'),
          createdAtIso: new Date().toISOString(),
          kind: 'update_pet_fields',
          petId,
          payload: { photoUrl: cleanPhoto },
        });
      };

      if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        queuePhotoOffline();
      } else {
        try {
          await updateDoc(doc(db, 'pets', petId), {
            photoUrl: cleanPhoto,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          if (isNetworkOfflineError(err)) {
            queuePhotoOffline();
          } else {
            handleFirestoreError(err, OperationType.WRITE, `pets/${petId}`);
            throw new Error('No se pudo actualizar la fotografía en tu cuenta.');
          }
        }
      }
    }

    await appendAuditLog(
      petId,
      'actualizar_perfil',
      currentPetSummary.name,
      cleanPhoto
        ? 'Fotografía de perfil de la mascota actualizada.'
        : 'Fotografía de perfil de la mascota eliminada.'
    );
    setStatusMessage(
      cleanPhoto
        ? `Foto de perfil de ${currentPetSummary.name} actualizada.`
        : `Foto de perfil de ${currentPetSummary.name} eliminada.`
    );
  };

  const handleSavePassportEdit = async (draft: PassportEditDraft) => {
    if (!currentPetSummary || !activePassport) return;
    const petId = currentPetSummary.id;
    const canModifyWeight = portalMode === 'vet';
    const parsedWeight = canModifyWeight
      ? parseOptionalWeightKg(draft.weightKg)
      : { valid: true, value: null as number | null };

    const updatedPassport: PetPassport = {
      ...activePassport,
      physicalTraits: draft.physicalTraits.trim().slice(0, FIELD_LIMITS.PHYSICAL_TRAITS_MAX),
      ownerDisplayName: (draft.ownerDisplayName.trim() || 'Tutor Zoovio Pet').slice(0, 80),
      authorizedContactNote: draft.authorizedContactNote.trim().slice(0, 200),
      emergencyContactName: draft.emergencyContactName.trim().slice(0, 80),
      emergencyContactRelation: draft.emergencyContactRelation.trim().slice(0, 60),
      emergencyContactPhone: draft.emergencyContactPhone.trim().slice(0, 40),
      habitualClinicName: draft.habitualClinicName.trim().slice(0, 120),
      habitualClinicPhone: draft.habitualClinicPhone.trim().slice(0, 60),
      allergies: draft.noKnownAllergies ? [] : parsePassportCommaList(draft.allergiesText),
      noKnownAllergies: draft.noKnownAllergies,
      chronicConditions: parsePassportCommaList(draft.chronicConditionsText),
      permanentMedications: parsePassportCommaList(draft.permanentMedicationsText),
      lastModifiedByUid: user?.uid || 'guest',
      lastModifiedByName: (user?.displayName || draft.ownerDisplayName || 'Tutor Zoovio Pet').slice(
        0,
        80
      ),
    };

    if (!isCloudMode) {
      const nextPets = localPets.map((p) =>
        p.id === petId
          ? {
              ...p,
              breed: draft.breed.trim(),
              sex: draft.sex,
              birth: draft.birthDate.trim(),
              ...(canModifyWeight && parsedWeight.value !== null
                ? { weightKg: parsedWeight.value }
                : {}),
              microchip: draft.microchip.trim(),
              neutered: draft.neutered,
            }
          : p
      );
      setLocalPets(nextPets);
      saveLocalPets(nextPets);
    } else if (activeCloudPet) {
      const petPatch = {
        breed: (draft.breed.trim() || 'Por completar').slice(0, FIELD_LIMITS.BREED_MAX),
        sex: draft.sex,
        birthDate: (draft.birthDate.trim() || 'Sin fecha').slice(0, 20),
        weightKg:
          canModifyWeight && parsedWeight.value !== null
            ? parsedWeight.value
            : activeCloudPet.weightKg || 1,
        microchip: draft.microchip.trim().slice(0, 40),
        neutered: draft.neutered,
        emergencyContact: [draft.emergencyContactName, draft.emergencyContactPhone]
          .filter(Boolean)
          .join(' · ')
          .slice(0, 100),
        notes:
          canModifyWeight && parsedWeight.value !== null && activeCloudPet.notes === NO_WEIGHT_MARKER
            ? ''
            : activeCloudPet.notes,
      };

      const queuePetPatchOffline = () => {
        setCloudPets((prev) =>
          prev.map((p) => (p.id === petId ? { ...p, ...petPatch } : p))
        );
        queueOfflineOperation({
          opId: createOfflineOperationId('petpatch'),
          createdAtIso: new Date().toISOString(),
          kind: 'update_pet_fields',
          petId,
          payload: petPatch,
        });
      };

      if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        queuePetPatchOffline();
      } else {
        try {
          await updateDoc(doc(db, 'pets', petId), {
            ...petPatch,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          if (isNetworkOfflineError(err)) {
            queuePetPatchOffline();
          } else {
            throw err;
          }
        }
      }
    }

    await upsertPassportForPet(petId, updatedPassport);
    await appendAuditLog(
      petId,
      'actualizar_pasaporte',
      `Pasaporte ${updatedPassport.passportCode}`,
      'Actualización de identificación, contactos o antecedentes médicos.'
    );
  };

  const handleCreateQrToken = async (
    accessLevel: PassportAccessLevel,
    recipientLabel: string,
    expiresHours: number,
    publicVisibility?: QrPublicVisibility,
    publishEmergencyAtomically = false
  ): Promise<QrAccessToken> => {
    if (!currentPetSummary || !activePassport || !activePetFullMeta) {
      throw new Error('Selecciona una mascota primero.');
    }
    if (publishEmergencyAtomically) {
      if (accessLevel !== 'publico_limitado' || !isCloudMode || !user) {
        throw new Error('Para publicar el QR, inicia sesión con tu cuenta verificada.');
      }
      if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        throw new Error('Conéctate a internet para publicar el QR.');
      }
    }

    const tokenId = generateSecureTokenId();
    const recentClinicalSummary = allEntries
      .filter((e) => !e.sample)
      .slice(0, 10)
      .map((e) => `${e.date} · ${e.typeLabel}: ${e.title}${e.clinic ? ` (${e.clinic})` : ''}`);

    const resolvedVisibility =
      publicVisibility || activePassport.publicVisibility || DEFAULT_QR_PUBLIC_VISIBILITY;

    const payload = buildScopedTokenPayload({
      tokenId,
      petId: currentPetSummary.id,
      ownerId: user?.uid || 'guest',
      passport: activePassport,
      accessLevel,
      recipientLabel,
      expiresHours,
      publicVisibility: resolvedVisibility,
      petName: currentPetSummary.name,
      petSpecies: displaySpecies(currentPetSummary.species),
      petBreed: activePetFullMeta.breed === 'Por completar' ? '' : activePetFullMeta.breed,
      petSex: activePetFullMeta.sex,
      petBirthDate: currentPetSummary.birth,
      petWeightLabel: formatWeightKg(growthHistory.latestWeightKg),
      petPhotoUrl: currentPetSummary.photoUrl,
      microchip: activePetFullMeta.microchip,
      vaccinesSummary: activeVaccinesSummaryList,
      recentClinicalSummary,
      createdByName: publishEmergencyAtomically ? 'Tutor Zoovio Pet' : user?.displayName || activePassport.ownerDisplayName || 'Tutor Zoovio Pet',
    });

    if (!isCloudMode || !user) {
      const localToken: QrAccessToken = { id: tokenId, ...payload };
      const next = [localToken, ...localQrTokens];
      setLocalQrTokens(next);
      saveLocalQrTokens(next);
      await appendAuditLog(
        currentPetSummary.id,
        'crear_enlace_qr',
        `QR ${accessLevel}`,
        `Enlace creado para ${payload.recipientLabel} (${expiresHours} h).`
      );
      return localToken;
    }

    const expiresAtDate = new Date(payload.expiresAtIso);
    const optimisticToken: QrAccessToken = { id: tokenId, ...payload };
    const syncPayload: Extract<SyncOperation, { kind: 'create_qr_token' }>['payload'] =
      accessLevel === 'publico_limitado'
        ? {
            tokenId: payload.tokenId,
            petId: payload.petId,
            passportCode: payload.passportCode,
            accessLevel: 'publico_limitado',
            recipientLabel: payload.recipientLabel,
            expiresAtIso: payload.expiresAtIso,
            publicVisibility: payload.publicVisibility || DEFAULT_QR_PUBLIC_VISIBILITY,
            petName: payload.petName,
            petSpecies: payload.petSpecies,
            petPhotoUrl: payload.petPhotoUrl,
            physicalTraits: payload.physicalTraits,
            habitualClinic: payload.habitualClinic,
            emergencyContactLine: payload.emergencyContactLine,
            allergiesSummary: payload.allergiesSummary,
            createdByName: payload.createdByName,
          }
        : {
            tokenId: payload.tokenId,
            petId: payload.petId,
            passportCode: payload.passportCode,
            accessLevel,
            recipientLabel: payload.recipientLabel,
            expiresAtIso: payload.expiresAtIso,
            publicVisibility: payload.publicVisibility || DEFAULT_QR_PUBLIC_VISIBILITY,
            petName: payload.petName,
            petSpecies: payload.petSpecies,
            petBreed: payload.petBreed,
            petSex: payload.petSex,
            petBirthDate: payload.petBirthDate,
            petWeightLabel: payload.petWeightLabel,
            petPhotoUrl: payload.petPhotoUrl,
            physicalTraits: payload.physicalTraits,
            microchip: payload.microchip,
            habitualClinic: payload.habitualClinic,
            emergencyContactLine: payload.emergencyContactLine,
            allergiesSummary: payload.allergiesSummary,
            chronicSummary: payload.chronicSummary,
            medicationsSummary: payload.medicationsSummary,
            vaccinesSummary: payload.vaccinesSummary,
            recentClinicalSummary: payload.recentClinicalSummary,
            createdByName: payload.createdByName,
          };

    const tokenRef = doc(db, 'qrAccessTokens', tokenId);
    const tokenData = {
      ...syncPayload,
      ownerId: user.uid,
      revoked: false,
      expiresAt: Timestamp.fromDate(expiresAtDate),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (publishEmergencyAtomically) {
      const batch = writeBatch(db);
      batch.set(tokenRef, tokenData);
      await appendAuditLog(currentPetSummary.id, 'crear_enlace_qr', 'QR publico_limitado',
        `Enlace creado para ${payload.recipientLabel} (${expiresHours} h).`, batch);
      await batch.commit();
      return optimisticToken;
    }

    const queueQrOffline = () => {
      setCloudQrTokens((prev) => [optimisticToken, ...prev]);
      queueOfflineOperation({
        opId: createOfflineOperationId('qr'),
        createdAtIso: new Date().toISOString(),
        kind: 'create_qr_token',
        tokenId,
        payload: syncPayload,
      });
    };

    if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      queueQrOffline();
    } else {
      try {
        await setDoc(tokenRef, tokenData);
      } catch (err) {
        if (isNetworkOfflineError(err)) {
          queueQrOffline();
        } else {
          throw err;
        }
      }
    }

    await appendAuditLog(
      currentPetSummary.id,
      'crear_enlace_qr',
      `QR ${accessLevel}`,
      `Enlace creado para ${payload.recipientLabel} (${expiresHours} h).`
    );

    return optimisticToken;
  };

  const handleOpenQuickEmergencyQr = async () => {
    if (!currentPetSummary) return;
    const requestedPet = currentPetSummary;
    const requestedUid = user?.uid ?? null;
    const isLatest = emergencyQrGate.begin();
    const isCurrent = () => isLatest() && (auth.currentUser?.uid ?? null) === requestedUid;
    setEmergencyQrToken(null);
    setEmergencyQrOpen(true);
    setCreatingEmergencyQr(true);
    setEmergencyQrError('');
    try {
      const token = await handleCreateQrToken(
        'publico_limitado',
        'Acceso rápido de emergencia',
        24,
        undefined,
        true
      );
      if (!isCurrent() || token.petId !== requestedPet.id) return;
      setEmergencyQrToken(token);
      setStatusMessage(
        `Código QR temporal de emergencia generado para ${requestedPet.name} (vigente 24 horas).`
      );
    } catch (err) {
      if (isCurrent()) {
        setEmergencyQrError(
          err && typeof err === 'object' && 'code' in err && err.code === 'permission-denied'
            ? 'No se autorizó publicar el QR. Aún puedes consultar la ficha de tu mascota aquí.'
            : isNetworkOfflineError(err)
            ? 'No hay conexión para publicar el QR. Tu ficha sigue disponible.'
            : err instanceof Error && !('code' in err)
            ? err.message
            : 'No fue posible publicar el QR temporal de emergencia.'
        );
      }
    } finally {
      if (isCurrent()) setCreatingEmergencyQr(false);
    }
  };

  const handleResolvePassportCode = async (
    rawPassportCode: string
  ): Promise<PassportCodeResolveResult> => {
    const normalized = normalizePassportCode(rawPassportCode);
    const activeTokenPool = isCloudMode ? cloudQrTokens : localQrTokens;
    const matchedActiveToken =
      findActiveTokenForPassportCode(activeTokenPool, normalized) ||
      (isCloudMode ? findActiveTokenForPassportCode(localQrTokens, normalized) : null);

    if (matchedActiveToken) {
      return { ok: true, tokenId: matchedActiveToken.tokenId };
    }

    const matchedPet = displayedPets.find((pet) => {
      const passport = getPetPassportResolved(pet.id);
      return normalizePassportCode(passport.passportCode) === normalized;
    });

    if (matchedPet) {
      if (currentPetSummary && matchedPet.id === currentPetSummary.id) {
        const created = await handleCreateQrToken(
          'publico_limitado',
          'Lectura de placa PP-CO',
          24
        );
        return { ok: true, tokenId: created.tokenId };
      }

      const targetPassport = getPetPassportResolved(matchedPet.id);
      const tokenId = generateSecureTokenId();
      const cloudMeta = isCloudMode ? cloudPets.find((p) => p.id === matchedPet.id) : undefined;
      const localMeta = !isCloudMode ? localPets.find((p) => p.id === matchedPet.id) : undefined;
      const matchedWeightKg = cloudMeta
        ? cloudMeta.notes !== NO_WEIGHT_MARKER && cloudMeta.weightKg > 0
          ? cloudMeta.weightKg
          : undefined
        : localMeta?.weightKg;
      const payload = buildScopedTokenPayload({
        tokenId,
        petId: matchedPet.id,
        ownerId: user?.uid || 'guest',
        passport: targetPassport,
        accessLevel: 'publico_limitado',
        recipientLabel: 'Lectura de placa PP-CO',
        expiresHours: 24,
        petName: matchedPet.name,
        petSpecies: displaySpecies(matchedPet.species),
        petBreed: cloudMeta?.breed && cloudMeta.breed !== 'Mestizo' ? cloudMeta.breed : '',
        petSex: cloudMeta?.sex || '',
        petBirthDate: matchedPet.birth,
        petWeightLabel: formatWeightKg(matchedWeightKg),
        petPhotoUrl: cloudMeta?.photoUrl || localMeta?.photoUrl || '',
        microchip: cloudMeta?.microchip || '',
        vaccinesSummary: [],
        recentClinicalSummary: [],
        createdByName: user?.displayName || targetPassport.ownerDisplayName || 'Tutor Zoovio Pet',
      });

      if (!isCloudMode || !user) {
        const localToken: QrAccessToken = { id: tokenId, ...payload };
        const next = [localToken, ...localQrTokens];
        setLocalQrTokens(next);
        saveLocalQrTokens(next);
        return { ok: true, tokenId: localToken.tokenId };
      }

      const expiresAtDate = new Date(payload.expiresAtIso);
      const optimisticToken: QrAccessToken = { id: tokenId, ...payload };
      const syncPayload: Extract<SyncOperation, { kind: 'create_qr_token' }>['payload'] = {
        tokenId: payload.tokenId,
        petId: payload.petId,
        passportCode: payload.passportCode,
        accessLevel: 'publico_limitado',
        recipientLabel: payload.recipientLabel,
        expiresAtIso: payload.expiresAtIso,
        publicVisibility: payload.publicVisibility || DEFAULT_QR_PUBLIC_VISIBILITY,
        petName: payload.petName,
        petSpecies: payload.petSpecies,
        petPhotoUrl: payload.petPhotoUrl,
        physicalTraits: payload.physicalTraits,
        habitualClinic: payload.habitualClinic,
        emergencyContactLine: payload.emergencyContactLine,
        allergiesSummary: payload.allergiesSummary,
        createdByName: payload.createdByName,
      };

      const queueQrOffline = () => {
        setCloudQrTokens((prev) => [optimisticToken, ...prev]);
        queueOfflineOperation({
          opId: createOfflineOperationId('qr'),
          createdAtIso: new Date().toISOString(),
          kind: 'create_qr_token',
          tokenId,
          payload: syncPayload,
        });
      };

      if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        queueQrOffline();
      } else {
        try {
          await setDoc(doc(db, 'qrAccessTokens', tokenId), {
            ...syncPayload,
            ownerId: user.uid,
            revoked: false,
            expiresAt: Timestamp.fromDate(expiresAtDate),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          if (isNetworkOfflineError(err)) {
            queueQrOffline();
          } else {
            throw err;
          }
        }
      }

      return { ok: true, tokenId };
    }

    return {
      ok: false,
      message: `No encontramos un enlace público activo para ${normalized}. Si la placa pertenece a otro tutor, escanea el QR de la placa o pega el enlace completo (?passport=qr_...).`,
    };
  };

  const handleRevokeQrToken = async (tok: QrAccessToken) => {
    if (!currentPetSummary) return;
    if (!isCloudMode || !user) {
      const next = localQrTokens.map((item) =>
        item.tokenId === tok.tokenId ? { ...item, revoked: true } : item
      );
      setLocalQrTokens(next);
      saveLocalQrTokens(next);
      await appendAuditLog(
        currentPetSummary.id,
        'revocar_enlace_qr',
        `QR revocado (${tok.recipientLabel})`,
        'Acceso revocado por el propietario.'
      );
      return;
    }

    const queueRevokeOffline = () => {
      setCloudQrTokens((prev) =>
        prev.map((item) =>
          item.tokenId === tok.tokenId ? { ...item, revoked: true } : item
        )
      );
      queueOfflineOperation({
        opId: createOfflineOperationId('revqr'),
        createdAtIso: new Date().toISOString(),
        kind: 'revoke_qr_token',
        tokenId: tok.tokenId,
      });
    };

    if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      queueRevokeOffline();
    } else {
      try {
        await updateDoc(doc(db, 'qrAccessTokens', tok.tokenId), {
          revoked: true,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        if (isNetworkOfflineError(err)) {
          queueRevokeOffline();
        } else {
          throw err;
        }
      }
    }
    await appendAuditLog(
      currentPetSummary.id,
      'revocar_enlace_qr',
      `QR revocado (${tok.recipientLabel})`,
      'Acceso revocado por el propietario.'
    );
  };

  const handleLogTimelineEvent = async (
    draft: ClinicalEventDraft,
    targetPetIdOverride?: string
  ) => {
    const targetPetId = targetPetIdOverride || currentPetSummary?.id || '';
    if (!targetPetId) return;
    if (!visitClinicalPermission.allowed) {
      setStatusMessage(visitClinicalPermission.message);
      throw new Error(visitClinicalPermission.message);
    }
    const clinicCombined = [draft.clinicName.trim(), draft.professionalName.trim()]
      .filter(Boolean)
      .join(' · ')
      .slice(0, 100);
    if (draft.weightInPrimaryRecord && draft.weightKg.trim() && !weightWritePermission.allowed) {
      throw new Error(weightWritePermission.message);
    }
    const parsedWeight = weightWritePermission.allowed
      ? parseOptionalWeightKg(draft.weightKg)
      : { valid: true, value: null as number | null };
    if (draft.weightInPrimaryRecord && !parsedWeight.valid) throw new Error('El peso registrado no es válido.');
    const weightVal = parsedWeight.valid && parsedWeight.value !== null ? parsedWeight.value : undefined;

    if (!isCloudMode || !user) {
      const localType: DocCategoryLabel | 'Consulta' =
        draft.category === 'vacuna'
          ? 'Vacuna'
          : draft.category === 'examen' || draft.category === 'resultado'
          ? 'Examen'
          : draft.category === 'medicamento'
          ? 'Fórmula'
          : draft.category === 'consulta' || draft.category === 'control'
          ? 'Consulta'
          : 'Historia clínica';
      const baseLocalNotes = [
        draft.severityOrDose ? `Dosis/detalle: ${draft.severityOrDose}` : '',
        draft.notes.trim(),
      ]
        .filter(Boolean)
        .join(' · ');
      const taggedLocalNotes = applyVetFacilityTypeTag(
        baseLocalNotes,
        draft.facilityType,
        FIELD_LIMITS.RECORD_NOTES_MAX
      );
      const entry: LocalEntry = {
        id: crypto.randomUUID(),
        ...(localType === 'Consulta' ? { kind: 'visit' as const } : {}),
        type: localType,
        title: draft.title.trim(),
        date: draft.date,
        clinic: clinicCombined,
        ...(weightVal ? { weightKg: weightVal } : {}),
        notes: taggedLocalNotes,
        ...(draft.nextDueDate ? { followUp: draft.nextDueDate } : {}),
      };
      const nextPets = localPets.map((p) =>
        p.id === targetPetId
          ? { ...p, weightKg: weightVal ?? p.weightKg, docs: [entry, ...p.docs] }
          : p
      );
      setLocalPets(nextPets);
      saveLocalPets(nextPets);
      await appendAuditLog(
        targetPetId,
        'registro_clinico',
        draft.title.trim(),
        `Evento agregado en el historial de salud (${draft.date}).`
      );
      setStatusMessage('Evento guardado en el historial de salud.');
      return;
    }

    const targetCloudPet =
      cloudPets.find((p) => p.id === targetPetId) ||
      grantedCloudPets.find((p) => p.id === targetPetId) ||
      null;
    if (draft.weightInPrimaryRecord && !targetCloudPet) throw new Error('El paciente no está disponible para finalizar la consulta.');
    const petOwnerUid = targetCloudPet?.ownerId || user.uid;
    const nowIso = new Date().toISOString();
    const recId = sanitizeDocId('rec');
    const recPayload = {
      category: draft.category,
      title: draft.title.trim().slice(0, FIELD_LIMITS.RECORD_TITLE_MAX),
      date: draft.date,
      clinicOrVet: clinicCombined,
      severityOrDose: (
        (draft.weightInPrimaryRecord && weightVal ? formatWeightKg(weightVal) : draft.severityOrDose.trim()) ||
        (weightVal ? formatWeightKg(weightVal) : '')
      ).slice(0, 100),
      nextDueDate: draft.nextDueDate.trim().slice(0, 20),
      status: (draft.nextDueDate ? 'vigente' : 'completado') as RecordStatus,
      notes: applyVetFacilityTypeTag(
        draft.notes.trim(),
        draft.facilityType,
        FIELD_LIMITS.RECORD_NOTES_MAX
      ),
      clinicId: (activeVetClinic?.id || '').slice(0, 128),
      clinicOwnerId: effectiveClinicOwnerUid || user.uid,
      professionalId: draft.professionalName.trim().slice(0, 120),
      creatorUid: user.uid,
      sourceType: 'clinic_emr' as const,
      verificationStatus: 'registro_clinico_verificado' as const,
      verifiedByUid: user.uid,
      verifiedAtIso: nowIso,
    };

    // Clinical finalization uses the health audit collection (not the owner-only passport audit).
    // All writes succeed or fail together; retain the local draft when connectivity is unavailable.
    if (draft.weightInPrimaryRecord) {
      if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        throw new Error('Sin conexión. Conserva el borrador local y finaliza la consulta cuando se restablezca la conexión.');
      }
      const batch = writeBatch(db);
      batch.set(doc(db, 'pets', targetPetId, 'records', recId), {
        petId: targetPetId, ownerId: petOwnerUid, ...recPayload,
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'healthAuditLogs', sanitizeDocId('hlog')), {
        petId: targetPetId, ownerId: petOwnerUid, actorUid: user.uid,
        actorName: (activeVetClinic?.name || user.displayName || 'Usuario Zoovio Pet').slice(0, 80),
        actorRole: 'vet', action: 'finalizar_consulta_vet', targetType: 'record', targetId: recId,
        summary: ('Consulta clínica finalizada: ' + recPayload.title).slice(0, 240),
        createdAtIso: nowIso, createdAt: serverTimestamp(),
      });
      if (weightVal && targetCloudPet && targetCloudPet.ownerId === user.uid) {
        batch.update(doc(db, 'pets', targetPetId), {
          weightKg: weightVal, notes: targetCloudPet.notes === NO_WEIGHT_MARKER ? '' : targetCloudPet.notes,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      setStatusMessage('Consulta e historial de auditoría guardados.');
      return;
    }

    const queueTimelineOffline = () => {
      const petId = targetPetId;
      const optimisticRec: MedicalRecord = {
        id: recId,
        petId,
        ownerId: petOwnerUid,
        ...recPayload,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      };
      setCloudDataByPet((prev) => ({
        ...prev,
        [petId]: {
          docs: prev[petId]?.docs || [],
          records: [optimisticRec, ...(prev[petId]?.records || [])],
        },
      }));
      queueOfflineOperation({
        opId: createOfflineOperationId('rec'),
        createdAtIso: nowIso,
        kind: 'upsert_record',
        petId,
        recordId: recId,
        isUpdate: false,
        payload: recPayload,
      });

      if (weightVal && targetCloudPet && targetCloudPet.ownerId === user.uid) {
        const nextNotes =
          targetCloudPet.notes === NO_WEIGHT_MARKER ? '' : targetCloudPet.notes;
        setCloudPets((prev) =>
          prev.map((p) => (p.id === petId ? { ...p, weightKg: weightVal, notes: nextNotes } : p))
        );
        queueOfflineOperation({
          opId: createOfflineOperationId('petwt'),
          createdAtIso: nowIso,
          kind: 'update_pet_fields',
          petId,
          payload: { weightKg: weightVal, notes: nextNotes },
        });
      }
    };

    if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      queueTimelineOffline();
      await appendAuditLog(
        targetPetId,
        'registro_clinico',
        draft.title.trim(),
        `Evento guardado sin conexión (${draft.date}).`
      );
      setStatusMessage('Evento guardado en caché local. Se sincronizará al reconectar.');
      return;
    }

    try {
      await runFirestoreWriteWithOfflineFallback(() =>
        setDoc(doc(db, 'pets', targetPetId, 'records', recId), {
          petId: targetPetId,
          ownerId: petOwnerUid,
          ...recPayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      if (weightVal && targetCloudPet && targetCloudPet.ownerId === user.uid) {
        await runFirestoreWriteWithOfflineFallback(() =>
          updateDoc(doc(db, 'pets', targetPetId), {
            weightKg: weightVal,
            notes: targetCloudPet.notes === NO_WEIGHT_MARKER ? '' : targetCloudPet.notes,
            updatedAt: serverTimestamp(),
          })
        );
      }
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        queueTimelineOffline();
        await appendAuditLog(
          targetPetId,
          'registro_clinico',
          draft.title.trim(),
          `Evento guardado sin conexión (${draft.date}).`
        );
        setStatusMessage('Evento guardado en caché local. Se sincronizará al reconectar.');
        return;
      }
      throw err;
    }

    await appendAuditLog(
      targetPetId,
      'registro_clinico',
      draft.title.trim(),
      `Evento agregado en el historial de salud (${draft.date}).`
    );
    setStatusMessage('Evento guardado en el historial de salud.');
  };

  const openPublicPassportPreview = (tokenId: string) => {
    setPublicLostReportId('');
    setPublicPassportTokenId(tokenId);
    if (typeof window !== 'undefined') {
      const nextUrl = `${window.location.pathname}?passport=${encodeURIComponent(tokenId)}`;
      window.history.pushState({}, '', nextUrl);
    }
  };

  const exitPublicPassportPreview = () => {
    setPublicPassportTokenId('');
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', window.location.pathname);
    }
  };

  const requestPublicPassportSignIn = () => {
    setPublicPassportTokenId('');
  };

  const openLostReportPublicPreview = (reportId: string) => {
    setPublicPassportTokenId('');
    setPublicLostReportId(reportId);
    if (typeof window !== 'undefined') {
      const nextUrl = `${window.location.pathname}?lost=${encodeURIComponent(reportId)}`;
      window.history.pushState({}, '', nextUrl);
    }
  };

  const exitLostReportPublicPreview = () => {
    setPublicLostReportId('');
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', window.location.pathname);
    }
  };

  // Handlers for modals
  const openPetDialog = () => {
    openProgressiveWizard('create', 1);
  };

  const openDocumentDialog = (
    entry: UnifiedEntry | null = null,
    overrideCategory?: DocCategoryLabel,
    explicitPetId?: string
  ) => {
    if (!documentsClinicalPermission.allowed) {
      setStatusMessage(documentsClinicalPermission.message);
      return;
    }
    const nextCategory: DocCategoryLabel =
      overrideCategory || (entry && entry.typeLabel !== 'Consulta' ? entry.typeLabel : 'Vacuna');
    const todayIso = new Date().toISOString().slice(0, 10);
    const nextDate = entry ? entry.date : todayIso;
    const inferredProto = inferVaccineProtocolId(
      entry ? entry.title : '',
      currentPetSummary?.species
    );

    setEditingEntry(entry);
    setDocTargetPetId(entry?.petId || explicitPetId || '');
    setDocError('');
    setDocTitle(entry ? entry.title : '');
    setDocCategory(nextCategory);
    setDocDate(nextDate);
    setDocClinic(entry ? entry.clinic : '');
    setDocFacilityType(
      extractVetFacilityTypeTag(entry?.rawDoc?.notes || entry?.rawLocal?.notes) || 'auto'
    );
    setDocVaccineProtocolId(inferredProto);
    setDocVaccineRegimen('estandar');

    if (entry) {
      setDocManualNextVaccine(Boolean(entry.followUp));
      setDocNextVaccineDate(entry.followUp || '');
    } else if (nextCategory === 'Vacuna') {
      setDocManualNextVaccine(false);
      const sug = suggestNextVaccineDose({
        protocolId: inferredProto,
        applicationDate: nextDate,
        regimen: 'estandar',
      });
      setDocNextVaccineDate(sug.suggestedDate);
    } else {
      setDocManualNextVaccine(false);
      setDocNextVaccineDate('');
    }

    setDocumentDraftFile(null);
    if (docFileInputRef.current) {
      docFileInputRef.current.value = '';
    }
    docDialogRef.current?.showModal();
  };

  const handleSaveDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    const release = criticalWrites.tryAcquire('document');
    if (!release) {
      setStatusMessage('Hay un guardado en curso. Espera a que finalice.');
      return;
    }
    try {
    setDocError('');
    if (!documentsClinicalPermission.allowed) {
      setDocError(documentsClinicalPermission.message);
      return;
    }
    const title = docTitle.trim().slice(0, FIELD_LIMITS.DOC_TITLE_MAX);
    if (!title) {
      setDocError('Escribe un nombre para el documento.');
      return;
    }

    const nextVaccineTrimmed = docCategory === 'Vacuna' ? docNextVaccineDate.trim() : '';
    if (nextVaccineTrimmed && docDate && nextVaccineTrimmed < docDate) {
      setDocError('La próxima vacuna debe ser en la fecha del documento o después.');
      return;
    }

    const file = docFileInputRef.current?.files?.[0];
    if (
      file &&
      (!['application/pdf', 'image/png', 'image/jpeg'].includes(file.type) ||
        file.size > 2_000_000)
    ) {
      setDocError('Elige un PDF, JPG o PNG de hasta 2 MB.');
      return;
    }

    setSavingDoc(true);
    try {
      let fileName = editingEntry?.fileName || '';
      let mimeType = editingEntry?.rawDoc?.mimeType || '';
      let fileDataUrl = editingEntry?.fileDataUrl || '';

      if (file) {
        const processed = await processUploadedFile(file);
        fileName = processed.fileName;
        mimeType = processed.mimeType;
        fileDataUrl = processed.fileDataUrl;
      }

      const targetPetId =
        editingEntry?.petId ||
        docTargetPetId ||
        (effectiveHistoryPetFilter !== 'all'
          ? effectiveHistoryPetFilter
          : isCloudMode
          ? activeCloudPet?.id || ''
          : activeLocalPet.id);

      if (!isCloudMode) {
        const localDocNotes = applyVetFacilityTypeTag(
          editingEntry?.rawLocal?.notes || '',
          docFacilityType,
          FIELD_LIMITS.NOTES_MAX
        );
        const nextEntry: LocalEntry = {
          id: editingEntry?.id || crypto.randomUUID(),
          title,
          type: docCategory,
          date: docDate || new Date().toISOString().slice(0, 10),
          clinic: docClinic.trim(),
          ...(nextVaccineTrimmed ? { followUp: nextVaccineTrimmed } : {}),
          ...(localDocNotes ? { notes: localDocNotes } : {}),
          ...(fileDataUrl ? { file: { name: fileName || 'archivo', data: fileDataUrl } } : {}),
        };
        const nextPets = localPets.map((p) =>
          p.id === targetPetId
            ? {
                ...p,
                docs: [...p.docs.filter((d) => d.id !== nextEntry.id), nextEntry],
              }
            : p
        );
        setLocalPets(nextPets);
        saveLocalPets(nextPets);
        docDialogRef.current?.close();
        setStatusMessage('Documento guardado.');
        return;
      }

      if (!user || !targetPetId) return;
      const rawExistingDocNotes =
        editingEntry?.rawDoc?.notes === '__sample__' ? '' : editingEntry?.rawDoc?.notes || '';
      const existingWithoutFacility = stripVetFacilityTypeTag(rawExistingDocNotes);
      const existingDocNotes = existingWithoutFacility.startsWith(NEXT_VACCINE_PREFIX)
        ? existingWithoutFacility.replace(/^__next_vaccine__:\d{4}-\d{2}-\d{2}\s*/, '').trim()
        : existingWithoutFacility;
      const baseDocNotes = nextVaccineTrimmed
        ? `${NEXT_VACCINE_PREFIX}${nextVaccineTrimmed}${existingDocNotes ? ` ${existingDocNotes}` : ''}`
        : existingDocNotes;
      const finalDocNotes = applyVetFacilityTypeTag(
        baseDocNotes,
        docFacilityType,
        FIELD_LIMITS.NOTES_MAX
      );
      const isEditingDoc = Boolean(editingEntry?.rawDoc);
      const targetDocId = editingEntry?.rawDoc?.id || sanitizeDocId('doc');
      const targetCloudPet =
        cloudPets.find((p) => p.id === targetPetId) ||
        grantedCloudPets.find((p) => p.id === targetPetId) ||
        null;
      const petOwnerUid = editingEntry?.rawDoc?.ownerId || targetCloudPet?.ownerId || user.uid;
      const nowIso = new Date().toISOString();
      const availabilityValue: DocumentAvailability = fileDataUrl
        ? 'disponible'
        : 'pendiente_recibir';
      const docPayload = {
        title,
        docType: LABEL_TO_DOCTYPE[docCategory],
        availability: availabilityValue,
        date: docDate || nowIso.slice(0, 10),
        clinicSource: docClinic.trim().slice(0, 100),
        fileName: fileName.slice(0, 160),
        mimeType: mimeType.slice(0, 80),
        fileDataUrl: fileDataUrl.slice(0, FIELD_LIMITS.DOC_DATA_URL_MAX),
        notes: finalDocNotes,
        verificationStatus: 'registro_clinico_verificado' as const,
        verifiedByUid: user.uid,
        verifiedAtIso: nowIso,
      };
      const docCreateProvenance = {
        clinicId: (activeVetClinic?.id || '').slice(0, 128),
        clinicOwnerId: effectiveClinicOwnerUid || user.uid,
        creatorUid: user.uid,
        sourceType: 'clinic_emr' as const,
      };

      const queueDocOffline = () => {
        const optimisticDoc: PetDocument = {
          id: targetDocId,
          petId: targetPetId,
          ownerId: petOwnerUid,
          ...(isEditingDoc ? {} : docCreateProvenance),
          ...docPayload,
          createdAt: editingEntry?.rawDoc?.createdAt || Timestamp.now(),
          updatedAt: Timestamp.now(),
        };
        setCloudDataByPet((prev) => {
          const currentBucket = prev[targetPetId] || { docs: [], records: [] };
          const nextDocs = isEditingDoc
            ? currentBucket.docs.map((d) => (d.id === targetDocId ? optimisticDoc : d))
            : [optimisticDoc, ...currentBucket.docs];
          return {
            ...prev,
            [targetPetId]: {
              ...currentBucket,
              docs: nextDocs,
            },
          };
        });
        queueOfflineOperation({
          opId: createOfflineOperationId('doc'),
          createdAtIso: nowIso,
          kind: 'upsert_document',
          petId: targetPetId,
          documentId: targetDocId,
          isUpdate: isEditingDoc,
          payload: docPayload,
        });
      };

      if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        queueDocOffline();
        docDialogRef.current?.close();
        setStatusMessage('Documento guardado en caché local. Se sincronizará automáticamente al reconectar.');
        return;
      }

      try {
        if (isEditingDoc) {
          await runFirestoreWriteWithOfflineFallback(() =>
            updateDoc(doc(db, 'pets', targetPetId, 'documents', targetDocId), {
              ...docPayload,
              updatedAt: serverTimestamp(),
            })
          );
        } else {
          await runFirestoreWriteWithOfflineFallback(() =>
            setDoc(doc(db, 'pets', targetPetId, 'documents', targetDocId), {
              ...docPayload,
              ...docCreateProvenance,
              petId: targetPetId,
              ownerId: petOwnerUid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        }
      } catch (err) {
        if (isNetworkOfflineError(err)) {
          queueDocOffline();
          docDialogRef.current?.close();
          setStatusMessage('Documento guardado en caché local. Se sincronizará automáticamente al reconectar.');
          return;
        }
        throw err;
      }

      docDialogRef.current?.close();
      setStatusMessage('Documento guardado.');
    } catch (err) {
      setDocError(presentWorkspaceError(err).message);
    } finally {
      setSavingDoc(false);
    }
    } finally { release(); }
  };

  const openVisitDialog = (entry: UnifiedEntry | null = null) => {
    if (entry?.rawRecord) {
      const canonical = normalizeVerificationStatus({
        explicitStatus: entry.rawRecord.verificationStatus,
        notes: entry.rawRecord.notes,
        addendaCount: addendaCountByRecordId[entry.rawRecord.id] ?? entry.rawRecord.addendaCount,
      });
      if (isClinicVerifiedStatus(canonical)) {
        if (visitClinicalPermission.allowed) {
          setAddendumTarget({
            id: entry.rawRecord.id,
            petId: entry.rawRecord.petId,
            ownerId: entry.rawRecord.ownerId,
            title: entry.rawRecord.title,
            date: entry.rawRecord.date,
            category: entry.rawRecord.category,
            severityOrDose: entry.rawRecord.severityOrDose,
            nextDueDate: entry.rawRecord.nextDueDate,
            status: entry.rawRecord.status,
            notes: entry.rawRecord.notes,
            clinicOrVet: entry.rawRecord.clinicOrVet,
            verificationLabel: CANONICAL_VERIFICATION_META[canonical].label,
          });
        } else {
          setStatusMessage(
            'Este registro clínico verificado es inmutable. Solo la veterinaria puede emitir una adenda clínica.'
          );
        }
        return;
      }
    }
    const rawVisitNotes = entry?.rawRecord?.notes ?? entry?.rawLocal?.notes ?? entry?.notes ?? '';
    setEditingVisitEntry(entry);
    setVisitError('');
    setVisitDate(entry ? entry.date : '');
    setVisitTitle(entry ? entry.title : '');
    setVisitClinic(entry ? entry.clinic : '');
    setVisitWeight(entry?.weightKg !== undefined ? String(entry.weightKg) : '');
    setVisitNotes(stripVetFacilityTypeTag(rawVisitNotes));
    setVisitFacilityType(extractVetFacilityTypeTag(rawVisitNotes) || 'auto');
    setVisitFollowUp(entry ? entry.followUp || '' : '');
    visitDialogRef.current?.showModal();
  };

  const handleSaveVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    const release = criticalWrites.tryAcquire('visit');
    if (!release) {
      setStatusMessage('Hay un guardado en curso. Espera a que finalice.');
      return;
    }
    try {
    setVisitError('');
    if (!visitClinicalPermission.allowed) {
      setVisitError(visitClinicalPermission.message);
      return;
    }
    const title = visitTitle.trim().slice(0, FIELD_LIMITS.RECORD_TITLE_MAX);
    if (!title) {
      setVisitError('Escribe el motivo de la consulta.');
      return;
    }
    if (visitFollowUp && visitDate && visitFollowUp < visitDate) {
      setVisitError('El próximo control debe ser en la fecha de la consulta o después.');
      return;
    }

    const canModifyWeight = weightWritePermission.allowed;
    const parsedWeight = canModifyWeight
      ? parseOptionalWeightKg(visitWeight)
      : { valid: true, value: editingVisitEntry?.weightKg ?? null };
    if (canModifyWeight && !parsedWeight.valid) {
      setVisitError('Ingresa un peso válido entre 0.01 y 250 kg.');
      return;
    }

    const finalVisitDate = visitDate || new Date().toISOString().slice(0, 10);
    const targetPetId =
      editingVisitEntry?.petId ||
      (effectiveHistoryPetFilter !== 'all'
        ? effectiveHistoryPetFilter
        : isCloudMode
        ? activeCloudPet?.id || ''
        : activeLocalPet.id);

    const taggedVisitNotes = applyVetFacilityTypeTag(
      visitNotes,
      visitFacilityType,
      FIELD_LIMITS.RECORD_NOTES_MAX
    );

    if (!isCloudMode) {
      const nextVisit: LocalEntry = {
        id: editingVisitEntry?.id || crypto.randomUUID(),
        kind: 'visit',
        type: 'Consulta',
        title,
        date: finalVisitDate,
        clinic: visitClinic.trim(),
        ...(parsedWeight.value !== null ? { weightKg: parsedWeight.value } : {}),
        notes: taggedVisitNotes,
        followUp: visitFollowUp.trim(),
      };
      const nextPets = localPets.map((p) => {
        if (p.id !== targetPetId) return p;
        const nextDocs = [...p.docs.filter((d) => d.id !== nextVisit.id), nextVisit];
        const latestWeightedVisit = nextDocs
          .filter((d) => (d.kind === 'visit' || d.type === 'Consulta') && typeof d.weightKg === 'number')
          .sort((a, b) => b.date.localeCompare(a.date))[0];
        return {
          ...p,
          weightKg: canModifyWeight ? (latestWeightedVisit?.weightKg ?? p.weightKg) : p.weightKg,
          docs: nextDocs,
        };
      });
      setLocalPets(nextPets);
      saveLocalPets(nextPets);
      visitDialogRef.current?.close();
      setStatusMessage('Consulta guardada.');
      return;
    }

    const targetCloudPet =
      cloudPets.find((p) => p.id === targetPetId) ||
      grantedCloudPets.find((p) => p.id === targetPetId);
    if (!user || !targetCloudPet) return;
    if (editingVisitEntry?.rawRecord) {
      const canonical = normalizeVerificationStatus({
        explicitStatus: editingVisitEntry.rawRecord.verificationStatus,
        notes: editingVisitEntry.rawRecord.notes,
        addendaCount:
          addendaCountByRecordId[editingVisitEntry.rawRecord.id] ??
          editingVisitEntry.rawRecord.addendaCount,
      });
      if (isClinicVerifiedStatus(canonical)) {
        setVisitError(
          'Este registro clínico verificado es inmutable. Usa la opción "Agregar adenda clínica".'
        );
        return;
      }
    }
    setSavingVisit(true);
    try {
      const isEditingVisit = Boolean(editingVisitEntry?.rawRecord);
      const targetRecId = editingVisitEntry?.rawRecord?.id || sanitizeDocId('rec');
      const nowIso = new Date().toISOString();
      const preservedDoseOrWeight =
        parsedWeight.value !== null
          ? formatWeightKg(parsedWeight.value)
          : editingVisitEntry?.rawRecord?.severityOrDose || '';
      const recPayload = {
        category: (editingVisitEntry?.rawRecord?.category || 'consulta') as RecordCategory,
        title,
        date: finalVisitDate,
        clinicOrVet: visitClinic.trim().slice(0, 100),
        severityOrDose: preservedDoseOrWeight.slice(0, 100),
        nextDueDate: visitFollowUp.trim().slice(0, 20),
        status: 'completado' as const,
        notes: taggedVisitNotes,
        verificationStatus: 'registro_clinico_verificado' as const,
        verifiedByUid: user.uid,
        verifiedAtIso: nowIso,
      };
      const createProvenance = {
        clinicId: (activeVetClinic?.id || '').slice(0, 128),
        clinicOwnerId: effectiveClinicOwnerUid || user.uid,
        creatorUid: user.uid,
        sourceType: 'clinic_emr' as const,
      };

      const targetBucket = vetCombinedDataByPet[targetCloudPet.id];
      const targetEntries = buildCloudUnifiedEntries(
        targetCloudPet.id,
        targetCloudPet.name,
        targetBucket?.docs || [],
        targetBucket?.records || []
      );
      const targetVisitWeights = targetEntries
        .filter((entry) => entry.typeLabel === 'Consulta' && typeof entry.weightKg === 'number')
        .sort((a, b) => a.date.localeCompare(b.date));
      const shouldUpdatePetWeight =
        targetCloudPet.ownerId === user.uid &&
        canModifyWeight &&
        parsedWeight.value !== null &&
        (targetCloudPet.notes === NO_WEIGHT_MARKER ||
          targetVisitWeights.length === 0 ||
          finalVisitDate >= targetVisitWeights[targetVisitWeights.length - 1].date);

      const queueVisitOffline = () => {
        const optimisticRec: MedicalRecord = {
          id: targetRecId,
          petId: targetCloudPet.id,
          ownerId: targetCloudPet.ownerId,
          ...(isEditingVisit ? {} : createProvenance),
          ...recPayload,
          createdAt: editingVisitEntry?.rawRecord?.createdAt || Timestamp.now(),
          updatedAt: Timestamp.now(),
        };
        setCloudDataByPet((prev) => {
          const currentBucket = prev[targetCloudPet.id] || { docs: [], records: [] };
          const nextRecs = isEditingVisit
            ? currentBucket.records.map((r) => (r.id === targetRecId ? optimisticRec : r))
            : [optimisticRec, ...currentBucket.records];
          return {
            ...prev,
            [targetCloudPet.id]: {
              ...currentBucket,
              records: nextRecs,
            },
          };
        });
        queueOfflineOperation({
          opId: createOfflineOperationId('visit'),
          createdAtIso: nowIso,
          kind: 'upsert_record',
          petId: targetCloudPet.id,
          recordId: targetRecId,
          isUpdate: isEditingVisit,
          payload: recPayload,
        });

        if (shouldUpdatePetWeight && parsedWeight.value !== null) {
          const nextNotes =
            targetCloudPet.notes === NO_WEIGHT_MARKER ? '' : targetCloudPet.notes;
          setCloudPets((prev) =>
            prev.map((p) =>
              p.id === targetCloudPet.id
                ? { ...p, weightKg: parsedWeight.value!, notes: nextNotes }
                : p
            )
          );
          queueOfflineOperation({
            opId: createOfflineOperationId('petwt'),
            createdAtIso: nowIso,
            kind: 'update_pet_fields',
            petId: targetCloudPet.id,
            payload: { weightKg: parsedWeight.value, notes: nextNotes },
          });
        }
      };

      if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        queueVisitOffline();
        visitDialogRef.current?.close();
        setStatusMessage('Consulta guardada en caché local. Se sincronizará automáticamente al reconectar.');
        return;
      }

      try {
        if (isEditingVisit) {
          await runFirestoreWriteWithOfflineFallback(() =>
            updateDoc(doc(db, 'pets', targetCloudPet.id, 'records', targetRecId), {
              ...recPayload,
              updatedAt: serverTimestamp(),
            })
          );
        } else {
          await runFirestoreWriteWithOfflineFallback(() =>
            setDoc(doc(db, 'pets', targetCloudPet.id, 'records', targetRecId), {
              ...recPayload,
              ...createProvenance,
              petId: targetCloudPet.id,
              ownerId: targetCloudPet.ownerId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        }

        if (shouldUpdatePetWeight && parsedWeight.value !== null) {
          await runFirestoreWriteWithOfflineFallback(() =>
            updateDoc(doc(db, 'pets', targetCloudPet.id), {
              weightKg: parsedWeight.value,
              notes: targetCloudPet.notes === NO_WEIGHT_MARKER ? '' : targetCloudPet.notes,
              updatedAt: serverTimestamp(),
            })
          );
        }
      } catch (err) {
        if (isNetworkOfflineError(err)) {
          queueVisitOffline();
          visitDialogRef.current?.close();
          setStatusMessage('Consulta guardada en caché local. Se sincronizará automáticamente al reconectar.');
          return;
        }
        throw err;
      }

      visitDialogRef.current?.close();
      setStatusMessage('Consulta guardada.');
    } catch (err) {
      setVisitError('No se pudo guardar la consulta. Intenta de nuevo.');
      handleFirestoreError(err, OperationType.WRITE, `pets/${targetCloudPet.id}/records`);
    } finally {
      setSavingVisit(false);
    }
    } finally { release(); }
  };

  const handleAddManualWeightCheckpoint = async (input: {
    petId?: string;
    date: string;
    weightKg: number;
    notes?: string;
  }) => {
    const release = criticalWrites.tryAcquire('weight');
    if (!release) {
      setStatusMessage('Hay un guardado en curso. Espera a que finalice.');
      return;
    }
    try {
    if (!weightWritePermission.allowed) {
      setStatusMessage(weightWritePermission.message);
      return;
    }
    const targetPetId = input.petId || currentPetSummary?.id || '';
    const targetCloudPet = isCloudMode
      ? cloudPets.find((p) => p.id === targetPetId) ||
        grantedCloudPets.find((p) => p.id === targetPetId)
      : null;
    const targetSummary =
      displayedPets.find((p) => p.id === targetPetId) ||
      (targetCloudPet
        ? { id: targetCloudPet.id, name: targetCloudPet.name }
        : currentPetSummary);
    if (!targetPetId || !targetSummary) return;

    const roundedWeight = Math.round(input.weightKg * 100) / 100;
    const finalDate = input.date || new Date().toISOString().slice(0, 10);
    const cleanNote = (input.notes || '').trim().slice(0, FIELD_LIMITS.RECORD_NOTES_MAX);
    const clinicLabel = (
      activeVetClinic?.name ||
      user?.displayName ||
      'Clínica Veterinaria'
    ).slice(0, 100);

    if (!isCloudMode) {
      const checkpointId = crypto.randomUUID();
      const checkpointKey = `local_${targetPetId}_${checkpointId}`;
      const nextEntry: LocalEntry = {
        id: checkpointId,
        kind: 'visit',
        type: 'Consulta',
        title: 'Control de peso clínico',
        date: finalDate,
        clinic: clinicLabel,
        weightKg: roundedWeight,
        notes: cleanNote,
        followUp: '',
      };
      const nextPets = localPets.map((p) => {
        if (p.id !== targetPetId) return p;
        const nextDocs = [...p.docs, nextEntry];
        const latestWeighted = nextDocs
          .filter((d) => typeof d.weightKg === 'number' && d.weightKg > 0)
          .sort((a, b) => b.date.localeCompare(a.date))[0];
        return {
          ...p,
          weightKg: latestWeighted?.weightKg ?? roundedWeight,
          docs: nextDocs,
        };
      });
      setLocalPets(nextPets);
      saveLocalPets(nextPets);
      setSelectedWeightPointKey(checkpointKey);
      setStatusMessage(
        `Peso de ${formatWeightKg(roundedWeight)} registrado para ${targetSummary.name} (${finalDate}).`
      );
      return;
    }

    if (!user || !targetCloudPet) return;

    setSavingManualWeight(true);
    try {
      const targetRecId = sanitizeDocId('weight');
      const nowIso = new Date().toISOString();
      const checkpointKey = `rec_${targetCloudPet.id}_${targetRecId}`;
      const recPayload = {
        category: 'control' as const,
        title: 'Control de peso clínico',
        date: finalDate,
        clinicOrVet: clinicLabel,
        severityOrDose: formatWeightKg(roundedWeight),
        nextDueDate: '',
        status: 'completado' as const,
        notes: cleanNote
          ? `[Emitido por veterinaria] ${cleanNote}`.slice(0, FIELD_LIMITS.RECORD_NOTES_MAX)
          : '[Emitido por veterinaria]',
        clinicId: (activeVetClinic?.id || '').slice(0, 128),
        clinicOwnerId: effectiveClinicOwnerUid || user.uid,
        creatorUid: user.uid,
        sourceType: 'clinic_emr' as const,
        verificationStatus: 'registro_clinico_verificado' as const,
        verifiedByUid: user.uid,
        verifiedAtIso: nowIso,
      };

      const targetBucket = vetCombinedDataByPet[targetCloudPet.id];
      const targetEntries = buildCloudUnifiedEntries(
        targetCloudPet.id,
        targetCloudPet.name,
        targetBucket?.docs || [],
        targetBucket?.records || []
      );
      const targetWeights = targetEntries
        .filter((entry) => typeof entry.weightKg === 'number' && entry.weightKg > 0)
        .sort((a, b) => a.date.localeCompare(b.date));
      const shouldUpdatePetWeight =
        targetCloudPet.ownerId === user.uid &&
        (targetCloudPet.notes === NO_WEIGHT_MARKER ||
          targetWeights.length === 0 ||
          finalDate >= targetWeights[targetWeights.length - 1].date);

      const queueManualWeightOffline = () => {
        const optimisticRec: MedicalRecord = {
          id: targetRecId,
          petId: targetCloudPet.id,
          ownerId: targetCloudPet.ownerId,
          ...recPayload,
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        };
        setCloudDataByPet((prev) => {
          const currentBucket = prev[targetCloudPet.id] || { docs: [], records: [] };
          return {
            ...prev,
            [targetCloudPet.id]: {
              ...currentBucket,
              records: [optimisticRec, ...currentBucket.records],
            },
          };
        });
        queueOfflineOperation({
          opId: createOfflineOperationId('weight'),
          createdAtIso: nowIso,
          kind: 'upsert_record',
          petId: targetCloudPet.id,
          recordId: targetRecId,
          isUpdate: false,
          payload: recPayload,
        });

        if (shouldUpdatePetWeight) {
          const nextNotes =
            targetCloudPet.notes === NO_WEIGHT_MARKER ? '' : targetCloudPet.notes;
          setCloudPets((prev) =>
            prev.map((p) =>
              p.id === targetCloudPet.id
                ? { ...p, weightKg: roundedWeight, notes: nextNotes }
                : p
            )
          );
          queueOfflineOperation({
            opId: createOfflineOperationId('petwt'),
            createdAtIso: nowIso,
            kind: 'update_pet_fields',
            petId: targetCloudPet.id,
            payload: { weightKg: roundedWeight, notes: nextNotes },
          });
        }
      };

      if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        queueManualWeightOffline();
        setSelectedWeightPointKey(checkpointKey);
        setStatusMessage(
          `Peso de ${formatWeightKg(roundedWeight)} guardado en caché local. Se sincronizará automáticamente al reconectar.`
        );
        return;
      }

      try {
        await runFirestoreWriteWithOfflineFallback(() =>
          setDoc(doc(db, 'pets', targetCloudPet.id, 'records', targetRecId), {
            ...recPayload,
            petId: targetCloudPet.id,
            ownerId: targetCloudPet.ownerId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );

        if (shouldUpdatePetWeight) {
          await runFirestoreWriteWithOfflineFallback(() =>
            updateDoc(doc(db, 'pets', targetCloudPet.id), {
              weightKg: roundedWeight,
              notes: targetCloudPet.notes === NO_WEIGHT_MARKER ? '' : targetCloudPet.notes,
              updatedAt: serverTimestamp(),
            })
          );
        }
      } catch (err) {
        if (isNetworkOfflineError(err)) {
          queueManualWeightOffline();
          setSelectedWeightPointKey(checkpointKey);
          setStatusMessage(
            `Peso de ${formatWeightKg(roundedWeight)} guardado en caché local. Se sincronizará automáticamente al reconectar.`
          );
          return;
        }
        throw err;
      }

      setSelectedWeightPointKey(checkpointKey);
      setStatusMessage(
        `Peso de ${formatWeightKg(roundedWeight)} registrado para ${targetCloudPet.name} (${finalDate}).`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `pets/${targetCloudPet.id}/records`);
      throw err;
    } finally {
      setSavingManualWeight(false);
    }
    } finally { release(); }
  };

  const handleDeleteEntry = async (entry: UnifiedEntry) => {
    setConfirmDeleteKey(null);
    const isClinicalRecord =
      entry.source === 'record' || entry.rawLocal?.kind === 'visit' || entry.typeLabel === 'Consulta';
    if (isClinicalRecord && !visitClinicalPermission.allowed) {
      setStatusMessage(visitClinicalPermission.message);
      return;
    }
    if (!isClinicalRecord && !documentsClinicalPermission.allowed) {
      setStatusMessage(documentsClinicalPermission.message);
      return;
    }
    if (!isCloudMode) {
      const nextPets = localPets.map((p) =>
        p.id === entry.petId
          ? { ...p, docs: p.docs.filter((d) => d.id !== entry.id) }
          : p
      );
      setLocalPets(nextPets);
      saveLocalPets(nextPets);
      setStatusMessage('');
      return;
    }

    if (!entry.petId) return;
    const subcol = entry.source === 'document' ? 'documents' : 'records';
    const path = `pets/${entry.petId}/${subcol}/${entry.id}`;

    const queueDeleteOffline = () => {
      const petId = entry.petId!;
      setCloudDataByPet((prev) => {
        const currentBucket = prev[petId];
        if (!currentBucket) return prev;
        return {
          ...prev,
          [petId]: {
            docs:
              entry.source === 'document'
                ? currentBucket.docs.filter((d) => d.id !== entry.id)
                : currentBucket.docs,
            records:
              entry.source === 'record'
                ? currentBucket.records.filter((r) => r.id !== entry.id)
                : currentBucket.records,
          },
        };
      });
      queueOfflineOperation(
        entry.source === 'document'
          ? {
              opId: createOfflineOperationId('deldoc'),
              createdAtIso: new Date().toISOString(),
              kind: 'delete_document',
              petId,
              documentId: entry.id,
            }
          : {
              opId: createOfflineOperationId('delrec'),
              createdAtIso: new Date().toISOString(),
              kind: 'delete_record',
              petId,
              recordId: entry.id,
            }
      );
      setStatusMessage('Eliminación en cola. Se aplicará en Firestore al reconectar.');
    };

    if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      queueDeleteOffline();
      return;
    }

    try {
      await deleteDoc(doc(db, 'pets', entry.petId, subcol, entry.id));
      setStatusMessage('');
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        queueDeleteOffline();
        return;
      }
      setStatusMessage('No se pudo eliminar el registro.');
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const handleShareEntry = async (entry: UnifiedEntry) => {
    if (!entry.fileDataUrl || !entry.fileName) return;
    try {
      const blob = await (await fetch(entry.fileDataUrl)).blob();
      const file = new File([blob], entry.fileName, { type: blob.type });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file] });
      } else {
        triggerDownload(entry.fileDataUrl, entry.fileName);
      }
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setStatusMessage('No se pudo compartir. Puedes descargar el archivo.');
      }
    }
  };

  const quickPetSummaryText = useMemo(() => {
    if (!currentPetSummary) return '';
    const ageLabel = calculateAgeLabel(currentPetSummary.birth);
    const ageLine =
      currentPetSummary.birth && ageLabel !== currentPetSummary.birth
        ? `${ageLabel} (${currentPetSummary.birth})`
        : ageLabel;
    const weightLabel = formatWeightKg(growthHistory.latestWeightKg) || 'No registrado';
    return [
      `Perfil de ${currentPetSummary.name}`,
      `Nombre: ${currentPetSummary.name}`,
      `Especie: ${displaySpecies(currentPetSummary.species)}`,
      `Edad: ${ageLine}`,
      `Peso actual: ${weightLabel}`,
    ].join('\n');
  }, [currentPetSummary, growthHistory.latestWeightKg]);

  const handleCopyQuickSummary = async () => {
    if (!quickPetSummaryText) return false;
    const copied = await copyPlainTextToClipboard(quickPetSummaryText);
    setQuickSummaryCopyStatus(
      copied
        ? 'Copiado al portapapeles. Ya puedes pegarlo en el chat.'
        : 'No se pudo copiar automáticamente; selecciona y copia el texto.'
    );
    return copied;
  };

  const handleOpenQuickSummary = async () => {
    if (!quickPetSummaryText) return;
    setQuickSummaryCopyStatus('');
    quickSummaryDialogRef.current?.showModal();
    await handleCopyQuickSummary();
  };

  const buildActivePdfMedications = useCallback(
    (petId: string, passport: PetPassport) => {
      const medPlansSource = isCloudMode ? cloudMedPlans : localMedPlans;
      const activePlans = medPlansSource
        .filter((plan) => plan.petId === petId && plan.status === 'activo')
        .map((plan) => ({
          name: plan.medicationName,
          dosage: plan.dosage,
          schedule: plan.dailyTimes.length > 0 ? plan.dailyTimes.join(', ') : `${plan.timesPerDay} vez/día`,
          prescribedBy: plan.prescribedBy,
          instructions: plan.instructions,
          status: 'Plan activo',
          source: 'Tratamiento programado',
        }));

      const permanentMeds = (passport.permanentMedications || []).map((med) => ({
        name: med,
        dosage: 'Uso continuo / permanente',
        schedule: 'Según indicación',
        prescribedBy: passport.habitualClinicName || 'Pasaporte clínico',
        instructions: 'Medicación permanente',
        status: 'Activo',
        source: 'Pasaporte',
      }));

      return [...activePlans, ...permanentMeds];
    },
    [isCloudMode, cloudMedPlans, localMedPlans]
  );

  const handleExportFullPetHistoryPdf = async () => {
    if (!currentPetSummary) return;
    const passport = activePassport || getPetPassportResolved(currentPetSummary.id);
    const emergencyLine = [
      passport.emergencyContactName,
      passport.emergencyContactRelation ? `(${passport.emergencyContactRelation})` : '',
      passport.emergencyContactPhone,
    ]
      .filter(Boolean)
      .join(' ');
    const clinicLine = [passport.habitualClinicName, passport.habitualClinicPhone]
      .filter(Boolean)
      .join(' · ');

    setGeneratingPdf(true);
    try {
      const uidAtStart = auth.currentUser?.uid;
      const { buildPetClinicalPdf } = await import('./lib/pdfExport');
      if (auth.currentUser?.uid !== uidAtStart) return;
      const { blob, filename } = buildPetClinicalPdf({
        petName: currentPetSummary.name,
        speciesLabel: displaySpecies(currentPetSummary.species),
        breed: activePetFullMeta?.breed,
        sex: activePetFullMeta?.sex,
        birthDate: currentPetSummary.birth,
        latestWeightKg: growthHistory.latestWeightKg,
        microchip: activePetFullMeta?.microchip,
        neutered: activePetFullMeta?.neutered,
        passportCode: passport.passportCode,
        ownerDisplayName: passport.ownerDisplayName || user?.displayName || 'Tutor Zoovio Pet',
        authorizedContactNote: passport.authorizedContactNote,
        habitualClinicLine: clinicLine,
        emergencyContactLine: emergencyLine,
        allergies: passport.allergies,
        noKnownAllergies: passport.noKnownAllergies,
        chronicConditions: passport.chronicConditions,
        permanentMedications: passport.permanentMedications,
        activeMedications: buildActivePdfMedications(currentPetSummary.id, passport),
        photoUrl: currentPetSummary.photoUrl,
        growthPoints: growthHistory.points,
        growthDeltaKg: growthHistory.deltaKg,
        entries: allEntries.map((entry) => ({
          title: entry.title,
          typeLabel: entry.typeLabel,
          date: entry.date,
          clinic: entry.clinic,
          statusLabel: entry.statusLabel,
          weightKg: entry.weightKg,
          notes: entry.notes,
          followUp: entry.followUp,
          fileName: entry.fileName,
          sample: entry.sample,
        })),
      });
      const url = URL.createObjectURL(blob);
      triggerDownload(url, filename);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      setStatusMessage(
        `Historial médico completo de ${currentPetSummary.name} exportado (${filename}) con portada, medicamentos activos, gráfico de peso y tabla de vacunas.`
      );
    } catch {
      setStatusMessage('No se pudo generar el PDF del historial médico. Intenta de nuevo.');
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleInspectWeightInTimeline = (point: WeightChartPoint) => {
    setTimelineExternalSearch({
      query: point.label || point.date,
      nonce: Date.now(),
    });
    navigateOwnerTab('timeline');
    scrollElementIntoViewCleanly('timelineHeading');
  };

  const handleDownloadClinicalPdf = async () => {
    if (!currentPetSummary) return;
    const isSpecificHistoryPet = effectiveHistoryPetFilter !== 'all';
    const historyPetMeta = isSpecificHistoryPet
      ? isCloudMode
        ? cloudPets.find((p) => p.id === effectiveHistoryPetFilter)
        : localPets.find((p) => p.id === effectiveHistoryPetFilter)
      : null;

    if (!isSpecificHistoryPet || effectiveHistoryPetFilter === currentPetSummary.id) {
      await handleExportFullPetHistoryPdf();
      return;
    }

    const targetPetId =
      isSpecificHistoryPet && historyPetMeta ? historyPetMeta.id : currentPetSummary.id;
    const targetPassport = getPetPassportResolved(targetPetId);
    const targetEmergencyLine = [
      targetPassport.emergencyContactName,
      targetPassport.emergencyContactRelation
        ? `(${targetPassport.emergencyContactRelation})`
        : '',
      targetPassport.emergencyContactPhone,
    ]
      .filter(Boolean)
      .join(' ');
    const targetClinicLine = [
      targetPassport.habitualClinicName,
      targetPassport.habitualClinicPhone,
    ]
      .filter(Boolean)
      .join(' · ');

    const targetPet =
      isSpecificHistoryPet && historyPetMeta
        ? isCloudMode
          ? {
              name: (historyPetMeta as Pet).name,
              speciesLabel: displaySpecies((historyPetMeta as Pet).species),
              breed: (historyPetMeta as Pet).breed,
              sex: (historyPetMeta as Pet).sex,
              microchip: (historyPetMeta as Pet).microchip,
              neutered: (historyPetMeta as Pet).neutered,
              birthDate: displayBirth((historyPetMeta as Pet).birthDate),
              weightKg:
                (historyPetMeta as Pet).notes !== NO_WEIGHT_MARKER &&
                (historyPetMeta as Pet).weightKg > 0
                  ? (historyPetMeta as Pet).weightKg
                  : undefined,
              photoUrl: (historyPetMeta as Pet).photoUrl || '',
            }
          : {
              name: (historyPetMeta as LocalPet).name,
              speciesLabel: displaySpecies((historyPetMeta as LocalPet).species),
              breed: 'No especificada',
              sex: 'No especificado',
              microchip: '',
              neutered: undefined,
              birthDate: (historyPetMeta as LocalPet).birth,
              weightKg: (historyPetMeta as LocalPet).weightKg,
              photoUrl: (historyPetMeta as LocalPet).photoUrl || '',
            }
        : {
            name: currentPetSummary.name,
            speciesLabel: displaySpecies(currentPetSummary.species),
            breed: activePetFullMeta?.breed,
            sex: activePetFullMeta?.sex,
            microchip: activePetFullMeta?.microchip,
            neutered: activePetFullMeta?.neutered,
            birthDate: currentPetSummary.birth,
            weightKg: currentPetSummary.weightKg,
            photoUrl: currentPetSummary.photoUrl,
          };

    const sourceEntries = isSpecificHistoryPet ? historyEntries : allEntries;
    const targetGrowthPoints = sourceEntries
      .filter((entry) => !entry.sample && typeof entry.weightKg === 'number')
      .map((entry) => ({
        key: entry.key,
        date: entry.date,
        weightKg: entry.weightKg as number,
        label: entry.title,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
    const targetLatestWeight =
      targetGrowthPoints.length > 0
        ? targetGrowthPoints[targetGrowthPoints.length - 1].weightKg
        : targetPet.weightKg;
    const targetDeltaKg =
      targetGrowthPoints.length >= 2
        ? Math.round(
            (targetGrowthPoints[targetGrowthPoints.length - 1].weightKg -
              targetGrowthPoints[0].weightKg) *
              100
          ) / 100
        : null;

    setGeneratingPdf(true);
    try {
      const uidAtStart = auth.currentUser?.uid;
      const { buildPetClinicalPdf } = await import('./lib/pdfExport');
      if (auth.currentUser?.uid !== uidAtStart) return;
      const { blob, filename } = buildPetClinicalPdf({
        petName: targetPet.name,
        speciesLabel: targetPet.speciesLabel,
        breed: targetPet.breed,
        sex: targetPet.sex,
        birthDate: targetPet.birthDate,
        latestWeightKg: targetLatestWeight,
        microchip: targetPet.microchip,
        neutered: targetPet.neutered,
        passportCode: targetPassport.passportCode,
        ownerDisplayName:
          targetPassport.ownerDisplayName || user?.displayName || 'Tutor Zoovio Pet',
        authorizedContactNote: targetPassport.authorizedContactNote,
        habitualClinicLine: targetClinicLine,
        emergencyContactLine: targetEmergencyLine,
        allergies: targetPassport.allergies,
        noKnownAllergies: targetPassport.noKnownAllergies,
        chronicConditions: targetPassport.chronicConditions,
        permanentMedications: targetPassport.permanentMedications,
        activeMedications: buildActivePdfMedications(targetPetId, targetPassport),
        photoUrl: targetPet.photoUrl,
        growthPoints: targetGrowthPoints,
        growthDeltaKg: targetDeltaKg,
        entries: sourceEntries.map((entry) => ({
          title: entry.title,
          typeLabel: entry.typeLabel,
          date: entry.date,
          clinic: entry.clinic,
          statusLabel: entry.statusLabel,
          weightKg: entry.weightKg,
          notes: entry.notes,
          followUp: entry.followUp,
          fileName: entry.fileName,
          sample: entry.sample,
        })),
      });
      const url = URL.createObjectURL(blob);
      triggerDownload(url, filename);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      setStatusMessage(
        `PDF clínico generado (${filename}). Listo para imprimir o adjuntar por correo electrónico.`
      );
    } catch {
      setStatusMessage('No se pudo generar el PDF del historial. Intenta de nuevo.');
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleEmailClinicalPdf = async () => {
    if (!currentPetSummary) return;
    const passport = activePassport || getPetPassportResolved(currentPetSummary.id);
    const emergencyLine = [
      passport.emergencyContactName,
      passport.emergencyContactRelation ? `(${passport.emergencyContactRelation})` : '',
      passport.emergencyContactPhone,
    ]
      .filter(Boolean)
      .join(' ');
    const clinicLine = [passport.habitualClinicName, passport.habitualClinicPhone]
      .filter(Boolean)
      .join(' · ');

    setGeneratingPdf(true);
    try {
      const uidAtStart = auth.currentUser?.uid;
      const { buildPetClinicalPdf } = await import('./lib/pdfExport');
      if (auth.currentUser?.uid !== uidAtStart) return;
      const { blob, filename } = buildPetClinicalPdf({
        petName: currentPetSummary.name,
        speciesLabel: displaySpecies(currentPetSummary.species),
        breed: activePetFullMeta?.breed,
        sex: activePetFullMeta?.sex,
        birthDate: currentPetSummary.birth,
        latestWeightKg: growthHistory.latestWeightKg,
        microchip: activePetFullMeta?.microchip,
        neutered: activePetFullMeta?.neutered,
        passportCode: passport.passportCode,
        ownerDisplayName: passport.ownerDisplayName || user?.displayName || 'Tutor Zoovio Pet',
        authorizedContactNote: passport.authorizedContactNote,
        habitualClinicLine: clinicLine,
        emergencyContactLine: emergencyLine,
        allergies: passport.allergies,
        noKnownAllergies: passport.noKnownAllergies,
        chronicConditions: passport.chronicConditions,
        permanentMedications: passport.permanentMedications,
        activeMedications: buildActivePdfMedications(currentPetSummary.id, passport),
        photoUrl: currentPetSummary.photoUrl,
        growthPoints: growthHistory.points,
        growthDeltaKg: growthHistory.deltaKg,
        entries: allEntries.map((entry) => ({
          title: entry.title,
          typeLabel: entry.typeLabel,
          date: entry.date,
          clinic: entry.clinic,
          statusLabel: entry.statusLabel,
          weightKg: entry.weightKg,
          notes: entry.notes,
          followUp: entry.followUp,
          fileName: entry.fileName,
          sample: entry.sample,
        })),
      });

      const pdfFile = new File([blob], filename, { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [pdfFile] }) && navigator.share) {
        await navigator.share({
          title: `Historial clínico de ${currentPetSummary.name} · Zoovio Pet`,
          text: quickPetSummaryText,
          files: [pdfFile],
        });
        setStatusMessage('Historial PDF compartido.');
        return;
      }

      const url = URL.createObjectURL(blob);
      triggerDownload(url, filename);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);

      const subject = encodeURIComponent(
        `Historial clínico y médico de ${currentPetSummary.name} - Zoovio Pet`
      );
      const body = encodeURIComponent(
        `${quickPetSummaryText}\n\nAdjunto el documento PDF (${filename}) con el historial clínico completo.`
      );
      const mailLink = document.createElement('a');
      mailLink.href = `mailto:?subject=${subject}&body=${body}`;
      mailLink.click();

      setStatusMessage(
        `Se descargó ${filename} y se preparó el borrador de correo para adjuntarlo.`
      );
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setStatusMessage('No se pudo preparar el envío por correo.');
      }
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleExportCalendarIcs = (entry: UnifiedEntry) => {
    if (!currentPetSummary) return;
    const targetDate = entry.followUp || (entry.typeLabel === 'Vacuna' ? entry.date : '');
    if (!targetDate) return;

    const entryPet = displayedPets.find((p) => p.id === entry.petId);
    const result = buildCalendarIcs({
      id: entry.id,
      kind: entry.typeLabel === 'Vacuna' ? 'vacuna' : 'control',
      petName: entry.petName || currentPetSummary.name,
      speciesLabel: displaySpecies(entryPet?.species || currentPetSummary.species),
      eventTitle: entry.title,
      dateStr: targetDate,
      clinic: entry.clinic,
      notes: entry.notes,
    });

    if (!result) {
      setStatusMessage('La fecha seleccionada no es válida para exportar al calendario.');
      return;
    }

    const url = URL.createObjectURL(result.blob);
    triggerDownload(url, result.filename);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    setStatusMessage(
      `Evento de calendario (${result.filename}) descargado. Ábrelo para añadirlo a Google Calendar o Apple Calendar.`
    );
  };

  const handleExportVisitDraftIcs = () => {
    if (!currentPetSummary || !visitFollowUp) return;
    const result = buildCalendarIcs({
      id: editingVisitEntry?.id || 'control',
      kind: 'control',
      petName: currentPetSummary.name,
      speciesLabel: displaySpecies(currentPetSummary.species),
      eventTitle: visitTitle.trim() || 'Control veterinario',
      dateStr: visitFollowUp,
      clinic: visitClinic.trim(),
      notes: visitNotes.trim(),
    });
    if (!result) return;
    const url = URL.createObjectURL(result.blob);
    triggerDownload(url, result.filename);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    setStatusMessage(
      `Evento de calendario (${result.filename}) descargado para Google Calendar o Apple Calendar.`
    );
  };

  // ==========================================================
  // Features C, D, E: Unified Derived Data & Handlers
  // ==========================================================

  const effectiveOwnerClinics = useMemo<Clinic[]>(() => {
    if (!isCloudMode) return localClinics;
    if (directoryClinics.length > 0) return directoryClinics;
    return clinics;
  }, [isCloudMode, localClinics, directoryClinics, clinics]);

  const effectiveOwnerServices = useMemo<ClinicService[]>(() => {
    if (!isCloudMode) return localServices;
    return cloudActiveServices;
  }, [isCloudMode, localServices, cloudActiveServices]);

  const effectiveVetServices = useMemo<ClinicService[]>(() => {
    if (!isCloudMode) return localServices;
    return vetOwnedServices;
  }, [isCloudMode, localServices, vetOwnedServices]);

  const effectiveOwnerAppointments = useMemo<Appointment[]>(() => {
    if (!isCloudMode) return localAppointments;
    return ownerAppointments;
  }, [isCloudMode, localAppointments, ownerAppointments]);

  const effectiveMedPlans = useMemo<MedicationPlan[]>(() => {
    if (!isCloudMode) return localMedPlans;
    return cloudMedPlans;
  }, [isCloudMode, localMedPlans, cloudMedPlans]);

  const effectiveDoseLogs = useMemo<MedicationDoseLog[]>(() => {
    if (!isCloudMode) return localDoseLogs;
    return Object.values(cloudDoseLogsByPlan).flat();
  }, [isCloudMode, localDoseLogs, cloudDoseLogsByPlan]);

  const vetCombinedMedPlans = useMemo<MedicationPlan[]>(() => {
    if (!isCloudMode) return localMedPlans;
    const byId = new Map<string, MedicationPlan>();
    for (const p of vetMedPlans) byId.set(p.id, p);
    for (const p of cloudMedPlans) {
      if (!byId.has(p.id)) byId.set(p.id, p);
    }
    return Array.from(byId.values()).sort((a, b) => b.startDate.localeCompare(a.startDate));
  }, [isCloudMode, localMedPlans, vetMedPlans, cloudMedPlans]);

  const vetCombinedDoseLogs = useMemo<MedicationDoseLog[]>(() => {
    if (!isCloudMode) return localDoseLogs;
    const byId = new Map<string, MedicationDoseLog>();
    for (const list of Object.values(vetDoseLogsByPlan)) {
      for (const l of list) byId.set(l.id, l);
    }
    for (const list of Object.values(cloudDoseLogsByPlan)) {
      for (const l of list) {
        if (!byId.has(l.id)) byId.set(l.id, l);
      }
    }
    return Array.from(byId.values());
  }, [isCloudMode, localDoseLogs, vetDoseLogsByPlan, cloudDoseLogsByPlan]);

  const allRecordsForTreatmentsCalendar = useMemo<SourceRecordForCalendar[]>(() => {
    if (!isCloudMode) {
      const list: SourceRecordForCalendar[] = [];
      for (const p of localPets) {
        for (const d of p.docs) {
          if (d.sample) continue;
          const mappedCategory =
            d.type === 'Vacuna'
              ? 'vacuna'
              : d.type === 'Fórmula'
              ? 'medicamento'
              : d.type === 'Consulta'
              ? 'control'
              : 'otro';
          list.push({
            id: d.id,
            petId: p.id,
            petName: p.name,
            category: mappedCategory,
            title: d.title,
            date: d.date,
            nextDueDate: d.followUp,
            clinic: d.clinic,
            status: !d.file ? 'pendiente' : 'vigente',
          });
        }
      }
      return list;
    }

    const list: SourceRecordForCalendar[] = [];
    for (const pet of cloudPets) {
      const data = cloudDataByPet[pet.id];
      if (!data) continue;
      for (const r of data.records) {
        list.push({
          id: r.id,
          petId: pet.id,
          petName: pet.name,
          category: r.category,
          title: r.title,
          date: r.date,
          nextDueDate: r.nextDueDate,
          clinic: r.clinicOrVet,
          status: r.status,
        });
      }
      for (const d of data.docs) {
        if (d.notes === '__sample__') continue;
        const mappedCategory =
          d.docType === 'carne_vacunas'
            ? 'vacuna'
            : d.docType === 'formula'
            ? 'medicamento'
            : 'otro';
        list.push({
          id: d.id,
          petId: pet.id,
          petName: pet.name,
          category: mappedCategory,
          title: d.title,
          date: d.date,
          nextDueDate: extractNextVaccineFromNotes(d.notes),
          clinic: d.clinicSource,
          status:
            d.availability === 'pendiente_recibir' || d.availability === 'pendiente_solicitar'
              ? 'pendiente'
              : 'vigente',
        });
      }
    }
    return list;
  }, [isCloudMode, localPets, cloudPets, cloudDataByPet]);

  const unifiedTreatmentEvents = useMemo(
    () =>
      buildUnifiedTreatmentEvents({
        records: allRecordsForTreatmentsCalendar,
        appointments: effectiveOwnerAppointments,
        medicationPlans: effectiveMedPlans,
        doseLogs: effectiveDoseLogs,
      }),
    [
      allRecordsForTreatmentsCalendar,
      effectiveOwnerAppointments,
      effectiveMedPlans,
      effectiveDoseLogs,
    ]
  );

  const effectiveOwnerChatThreads = useMemo(() => {
    if (!isCloudMode || !user) return ownerChatThreads;
    const merged = new Map<string, ChatThread>();
    for (const t of ownerChatThreads) merged.set(t.id, t);
    for (const t of ownerAdoptionPublisherThreads) merged.set(t.id, t);
    for (const pt of pendingChatThreads) {
      if (pt.ownerId === user.uid && !merged.has(pt.id)) {
        merged.set(pt.id, pt);
      }
    }
    for (const op of syncOutbox) {
      if (op.kind === 'send_chat_message' && merged.has(op.threadId)) {
        const existing = merged.get(op.threadId)!;
        merged.set(op.threadId, {
          ...existing,
          lastMessage: op.message.text.slice(0, 300),
          lastSenderRole: op.message.senderRole,
        });
      }
    }
    return Array.from(merged.values()).sort((a, b) => {
      const ta = a.lastMessageAt && typeof a.lastMessageAt.toMillis === 'function' ? a.lastMessageAt.toMillis() : 0;
      const tb = b.lastMessageAt && typeof b.lastMessageAt.toMillis === 'function' ? b.lastMessageAt.toMillis() : 0;
      return tb - ta;
    });
  }, [isCloudMode, user, ownerChatThreads, ownerAdoptionPublisherThreads, pendingChatThreads, syncOutbox]);

  const effectiveVetThreads = useMemo(() => {
    if (!isCloudMode || !user) return vetThreads;
    const merged = new Map<string, ChatThread>();
    for (const t of vetThreads) {
      if (t.clinicOwnerId === (effectiveClinicOwnerUid || user.uid)) merged.set(t.id, t);
    }
    for (const t of vetAdoptionInquirerThreads) {
      if (t.threadContext === 'adoption' && t.ownerId === user.uid) merged.set(t.id, t);
    }
    for (const pt of pendingChatThreads) {
      if (
        (pt.clinicOwnerId === (effectiveClinicOwnerUid || user.uid)
          || (pt.threadContext === 'adoption' && pt.ownerId === user.uid))
        && !merged.has(pt.id)
      ) {
        merged.set(pt.id, pt);
      }
    }
    for (const op of syncOutbox) {
      if (op.kind === 'send_chat_message' && merged.has(op.threadId)) {
        const existing = merged.get(op.threadId)!;
        merged.set(op.threadId, {
          ...existing,
          lastMessage: op.message.text.slice(0, 300),
          lastSenderRole: op.message.senderRole,
        });
      }
    }
    return Array.from(merged.values()).sort((a, b) => {
      const ta = a.lastMessageAt && typeof a.lastMessageAt.toMillis === 'function' ? a.lastMessageAt.toMillis() : 0;
      const tb = b.lastMessageAt && typeof b.lastMessageAt.toMillis === 'function' ? b.lastMessageAt.toMillis() : 0;
      return tb - ta;
    });
  }, [isCloudMode, user, vetThreads, vetAdoptionInquirerThreads, pendingChatThreads, syncOutbox, effectiveClinicOwnerUid]);

  const effectiveOwnerThreadId = useMemo(() => {
    const list = isCloudMode ? effectiveOwnerChatThreads : localChatThreads;
    if (selectedOwnerThreadId && list.some((t) => t.id === selectedOwnerThreadId)) {
      return selectedOwnerThreadId;
    }
    return list[0]?.id || '';
  }, [isCloudMode, effectiveOwnerChatThreads, localChatThreads, selectedOwnerThreadId]);

  const effectiveVetThreadId = useMemo(() => {
    const list = isCloudMode ? effectiveVetThreads : localChatThreads;
    if (selectedVetThreadId && list.some((t) => t.id === selectedVetThreadId)) {
      return selectedVetThreadId;
    }
    return list[0]?.id || '';
  }, [isCloudMode, effectiveVetThreads, localChatThreads, selectedVetThreadId]);

  const getMsgMillis = (m: ChatMessage & { createdAtIso?: string }): number => {
    if (m.createdAt && typeof m.createdAt.toMillis === 'function') {
      return m.createdAt.toMillis();
    }
    if (m.createdAt && typeof m.createdAt.seconds === 'number') {
      return m.createdAt.seconds * 1000;
    }
    if (m.createdAtIso) {
      const t = Date.parse(m.createdAtIso);
      if (!Number.isNaN(t)) return t;
    }
    return 0;
  };

  const mergeThreadMessagesWithCacheAndPending = (
    threadId: string,
    liveList: ChatMessage[],
    cachedList: ChatMessage[] | undefined
  ) => {
    if (!threadId) return [];
    const byId = new Map<string, ChatMessage>();
    for (const msg of cachedList || []) {
      if (msg.threadId === threadId) byId.set(msg.id, msg);
    }
    for (const msg of liveList) {
      if (msg.threadId === threadId) byId.set(msg.id, msg);
    }
    const base = Array.from(byId.values()).sort((a, b) => getMsgMillis(a) - getMsgMillis(b));
    const pending = getPendingMessagesForThread(syncOutbox, threadId).messages;
    if (pending.length === 0) return base;
    const seen = new Set(base.map((m) => m.id));
    return [...base, ...pending.filter((m) => !seen.has(m.id))];
  };

  const mergeThreadAttachmentsWithCacheAndPending = (
    threadId: string,
    liveList: ChatAttachment[],
    cachedList: ChatAttachment[] | undefined
  ) => {
    if (!threadId) return [];
    const byId = new Map<string, ChatAttachment>();
    for (const att of cachedList || []) {
      if (att.threadId === threadId) byId.set(att.id, att);
    }
    for (const att of liveList) {
      if (att.threadId === threadId) byId.set(att.id, att);
    }
    const base = Array.from(byId.values());
    const pending = getPendingMessagesForThread(syncOutbox, threadId).attachments;
    if (pending.length === 0) return base;
    const seen = new Set(base.map((a) => a.id));
    return [...base, ...pending.filter((a) => !seen.has(a.id))];
  };

  const effectiveOwnerMessages = useMemo(() => {
    if (!isCloudMode) {
      return localChatMessages.filter((m) => m.threadId === effectiveOwnerThreadId);
    }
    return mergeThreadMessagesWithCacheAndPending(
      effectiveOwnerThreadId,
      ownerThreadMessages,
      cachedMessagesByThread[effectiveOwnerThreadId]
    );
  }, [
    isCloudMode,
    ownerThreadMessages,
    cachedMessagesByThread,
    syncOutbox,
    localChatMessages,
    effectiveOwnerThreadId,
  ]);

  const effectiveOwnerAttachments = useMemo(() => {
    if (!isCloudMode) {
      return localChatAttachments.filter((a) => a.threadId === effectiveOwnerThreadId);
    }
    return mergeThreadAttachmentsWithCacheAndPending(
      effectiveOwnerThreadId,
      ownerThreadAttachments,
      cachedAttachmentsByThread[effectiveOwnerThreadId]
    );
  }, [
    isCloudMode,
    ownerThreadAttachments,
    cachedAttachmentsByThread,
    syncOutbox,
    localChatAttachments,
    effectiveOwnerThreadId,
  ]);

  const effectiveVetMessages = useMemo(() => {
    if (!isCloudMode) {
      return localChatMessages.filter((m) => m.threadId === effectiveVetThreadId);
    }
    return mergeThreadMessagesWithCacheAndPending(
      effectiveVetThreadId,
      vetThreadMessages,
      cachedMessagesByThread[effectiveVetThreadId]
    );
  }, [
    isCloudMode,
    vetThreadMessages,
    cachedMessagesByThread,
    syncOutbox,
    localChatMessages,
    effectiveVetThreadId,
  ]);

  const effectiveVetAttachments = useMemo(() => {
    if (!isCloudMode) {
      return localChatAttachments.filter((a) => a.threadId === effectiveVetThreadId);
    }
    return mergeThreadAttachmentsWithCacheAndPending(
      effectiveVetThreadId,
      vetThreadAttachments,
      cachedAttachmentsByThread[effectiveVetThreadId]
    );
  }, [
    isCloudMode,
    vetThreadAttachments,
    cachedAttachmentsByThread,
    syncOutbox,
    localChatAttachments,
    effectiveVetThreadId,
  ]);

  const ownerMessagesByThread = useMemo(() => {
    const map: Record<string, ChatMessage[]> = {};
    const list = isCloudMode ? effectiveOwnerChatThreads : localChatThreads;
    for (const thr of list) {
      if (!isCloudMode) {
        map[thr.id] = localChatMessages.filter((m) => m.threadId === thr.id);
      } else {
        map[thr.id] = mergeThreadMessagesWithCacheAndPending(
          thr.id,
          thr.id === effectiveOwnerThreadId ? ownerThreadMessages : [],
          cachedMessagesByThread[thr.id]
        );
      }
    }
    return map;
  }, [
    isCloudMode,
    effectiveOwnerChatThreads,
    localChatThreads,
    localChatMessages,
    effectiveOwnerThreadId,
    ownerThreadMessages,
    cachedMessagesByThread,
    syncOutbox,
  ]);

  const vetMessagesByThread = useMemo(() => {
    const map: Record<string, ChatMessage[]> = {};
    const list = isCloudMode ? effectiveVetThreads : localChatThreads;
    for (const thr of list) {
      if (!isCloudMode) {
        map[thr.id] = localChatMessages.filter((m) => m.threadId === thr.id);
      } else {
        map[thr.id] = mergeThreadMessagesWithCacheAndPending(
          thr.id,
          thr.id === effectiveVetThreadId ? vetThreadMessages : [],
          cachedMessagesByThread[thr.id]
        );
      }
    }
    return map;
  }, [
    isCloudMode,
    effectiveVetThreads,
    localChatThreads,
    localChatMessages,
    effectiveVetThreadId,
    vetThreadMessages,
    cachedMessagesByThread,
    syncOutbox,
  ]);

  const ownerUnreadChatCount = useMemo(() => {
    const readStateMap = loadChatReadState(`owner_${user?.uid || 'guest'}`);
    return countTotalUnreadForThreads({
      threads: isCloudMode ? effectiveOwnerChatThreads : localChatThreads,
      viewerRole: 'owner',
      currentUserUid: user?.uid,
      messagesByThread: ownerMessagesByThread,
      readStateMap,
      includeArchived: false,
    });
  }, [
    isCloudMode,
    effectiveOwnerChatThreads,
    localChatThreads,
    ownerMessagesByThread,
    user?.uid,
    chatReadVersion,
  ]);

  const handleSaveOwnerProfile = useCallback(async (nextDisplayName: string) => {
    const activeUser = auth.currentUser;
    const normalizedName = nextDisplayName.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!user || !activeUser || activeUser.uid !== user.uid || cloudUserProfile?.accountType !== 'owner') {
      throw new Error('La sesión no corresponde a un perfil propietario autorizado.');
    }
    if (normalizedName.length < 2) throw new Error('El nombre debe tener al menos dos caracteres.');
    setSavingOwnerProfile(true);
    const previousAuthName = activeUser.displayName || '';
    try {
      await updateProfile(activeUser, { displayName: normalizedName });
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          displayName: normalizedName,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        await updateProfile(activeUser, { displayName: previousAuthName }).catch(() => {});
        throw error;
      }
      setCloudUserProfile((previous) => previous ? { ...previous, displayName: normalizedName } : previous);
      setStatusMessage('Perfil actualizado correctamente.');
    } finally {
      setSavingOwnerProfile(false);
    }
  }, [user, cloudUserProfile?.accountType]);

  const getAuthIdToken = useCallback(async (forceRefresh = false) => {
    if (!user || auth.currentUser?.uid !== user.uid) return undefined;
    return getCurrentAuthIdToken(forceRefresh);
  }, [user]);

  const handleTranscribeChatAttachment = useCallback(
    async (threadId: string, attachment: ChatAttachment): Promise<string> => {
      const idToken = await getAuthIdToken();
      const cleanTranscript = await transcribeVoiceNoteAudio({
        fileDataUrl: attachment.fileDataUrl,
        idToken,
        language: 'es',
      });

      if (!isCloudMode || !user) {
        setLocalChatAttachments((prev) => {
          const next = prev.map((att) =>
            att.id === attachment.id ? { ...att, transcription: cleanTranscript } : att
          );
          saveLocalChatAttachments(next);
          return next;
        });
        return cleanTranscript;
      }

      if (isOnline && (typeof navigator === 'undefined' || navigator.onLine)) {
        try {
          await runFirestoreWriteWithOfflineFallback(() =>
            updateDoc(doc(db, 'chatThreads', threadId, 'attachments', attachment.id), {
              transcription: cleanTranscript,
            })
          );
        } catch (err) {
          if (!isNetworkOfflineError(err)) {
            console.warn('No se pudo actualizar la transcripción en Firestore:', err);
          }
        }
      }

      await withOutboxFlushLock(user.uid, async () => {
        for (const op of loadSyncOutbox(user.uid)) {
          if (op.kind === 'send_chat_message' && op.attachment?.attachmentId === attachment.id) {
            persistJournalOperation(user.uid, { ...op, attachment: { ...op.attachment, transcription: cleanTranscript } });
          }
        }
        if (hydratedUidRef.current === user.uid) setSyncOutbox([...new Map([...loadSyncOutbox(user.uid), ...(unsavedOutboxRef.current.get(user.uid)?.values() || [])].map(item => [item.opId, item])).values()]);
      });

      setCachedAttachmentsByThread((prev) => ({
        ...prev,
        [threadId]: (prev[threadId] || []).map((att) =>
          att.id === attachment.id ? { ...att, transcription: cleanTranscript } : att
        ),
      }));
      if (threadId === effectiveOwnerThreadId) {
        setOwnerThreadAttachments((prev) =>
          prev.map((att) =>
            att.id === attachment.id ? { ...att, transcription: cleanTranscript } : att
          )
        );
      }
      if (threadId === effectiveVetThreadId) {
        setVetThreadAttachments((prev) =>
          prev.map((att) =>
            att.id === attachment.id ? { ...att, transcription: cleanTranscript } : att
          )
        );
      }
      return cleanTranscript;
    },
    [
      getAuthIdToken,
      isCloudMode,
      user,
      isOnline,
      effectiveOwnerThreadId,
      effectiveVetThreadId,
    ]
  );

  const ensureDirectChatThread = async (
    clinic: Clinic,
    petId: string,
    petName: string,
    initialSenderRole: ChatRole = 'owner',
    initialMessage = 'Canal directo abierto en Zoovio Pet.',
    isSelectionCurrent = () => true
  ): Promise<string> => {
    const existingList = isCloudMode
      ? (initialSenderRole === 'owner' ? effectiveOwnerChatThreads : effectiveVetThreads)
      : localChatThreads;
    const matched = existingList.find(
      (t) => t.clinicId === clinic.id && t.petId === petId
    );
    if (matched) {
      const archiveField = initialSenderRole === 'vet' ? 'archivedByVet' : 'archivedByOwner';
      if (matched[archiveField]) {
        if (!isCloudMode || !user) {
          const next = localChatThreads.map((t) =>
            t.id === matched.id ? { ...t, [archiveField]: false } : t
          );
          setLocalChatThreads(next);
          saveLocalThreads(next);
        } else if (isOnline && (typeof navigator === 'undefined' || navigator.onLine)) {
          try {
            await runFirestoreWriteWithOfflineFallback(() =>
              updateDoc(doc(db, 'chatThreads', matched.id), {
                [archiveField]: false,
                updatedAt: serverTimestamp(),
              })
            );
          } catch {
            // ignore unarchive error if offline
          }
        }
      }
      if (initialSenderRole === 'owner') {
        if (isSelectionCurrent()) setSelectedOwnerThreadId(matched.id);
      } else setSelectedVetThreadId(matched.id);
      return matched.id;
    }

    const threadId = sanitizeDocId('thr');
    const ownerName = (user?.displayName || activePassport?.ownerDisplayName || 'Tutor Zoovio Pet').slice(
      0,
      80
    );
    const preview = initialMessage.slice(0, 300);

    if (!isCloudMode || !user) {
      const nextThread: ChatThread = {
        id: threadId,
        ownerId: 'guest',
        ownerName,
        petId,
        petName: petName.slice(0, 60),
        clinicId: clinic.id,
        clinicName: clinic.name.slice(0, 100),
        clinicOwnerId: clinic.ownerId,
        lastMessage: preview,
        lastSenderRole: initialSenderRole,
        archivedByOwner: false,
        archivedByVet: false,
        unreadOwnerCount: initialSenderRole === 'vet' ? 1 : 0,
        unreadVetCount: initialSenderRole === 'owner' ? 1 : 0,
      };
      const next = [nextThread, ...localChatThreads];
      setLocalChatThreads(next);
      saveLocalThreads(next);
      if (isSelectionCurrent()) setSelectedOwnerThreadId(threadId);
      setSelectedVetThreadId(threadId);
      return threadId;
    }

    const threadFields: Omit<ChatThread, 'id' | 'lastMessageAt' | 'createdAt' | 'updatedAt'> = {
      ownerId: user.uid,
      ownerName,
      petId,
      petName: petName.slice(0, 60),
      clinicId: clinic.id,
      clinicName: clinic.name.slice(0, 100),
      clinicOwnerId: clinic.ownerId,
      lastMessage: preview,
      lastSenderRole: initialSenderRole,
      archivedByOwner: false,
      archivedByVet: false,
      unreadOwnerCount: initialSenderRole === 'vet' ? 1 : 0,
      unreadVetCount: initialSenderRole === 'owner' ? 1 : 0,
    };

    const queueThreadOffline = () => {
      const optimisticThread: ChatThread = {
        id: threadId,
        ...threadFields,
        lastMessageAt: Timestamp.now(),
      };
      setOwnerChatThreads((prev) =>
        prev.some((t) => t.id === threadId) ? prev : [optimisticThread, ...prev]
      );
      queueOfflineOperation({
        opId: createOfflineOperationId('thr'),
        createdAtIso: new Date().toISOString(),
        kind: 'create_chat_thread',
        threadId,
        thread: threadFields,
      });
    };

    if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      queueThreadOffline();
    } else {
      try {
        const now = serverTimestamp();
        await runFirestoreWriteWithOfflineFallback(() =>
          setDoc(doc(db, 'chatThreads', threadId), {
            ...threadFields,
            lastMessageAt: now,
            createdAt: now,
            updatedAt: now,
          })
        );
      } catch (err) {
        if (isNetworkOfflineError(err)) {
          queueThreadOffline();
        } else {
          throw err;
        }
      }
    }

    if (!isCurrentAccountSession(user.uid)) return threadId;
    if (initialSenderRole === 'owner') {
      // The snapshot can arrive after navigation; retain the exact verified new thread.
      setOwnerChatThreads((previous) => previous.some((thread) => thread.id === threadId)
        ? previous
        : [{ id: threadId, ...threadFields, lastMessageAt: Timestamp.now() }, ...previous]);
      if (isSelectionCurrent()) setSelectedOwnerThreadId(threadId);
    } else setSelectedVetThreadId(threadId);
    return threadId;
  };

  const handleSendDirectChatMessage = async (params: {
    thread: ChatThread;
    text: string;
    messageType: ChatMessageType;
    healthStatus: ChatHealthStatus;
    attachmentPacketId?: string;
    attachmentTitle?: string;
    uploadedFile?: ProcessedFileResult;
    senderRoleOverride?: ChatRole;
    onConfirmed?: () => void;
  }) => {
    const isOwnerAdoptionPublisher =
      params.thread.threadContext === 'adoption'
      && params.thread.clinicOwnerId === user?.uid
      && params.thread.ownerId !== user?.uid;
    const isVetAdoptionInquirer =
      params.thread.threadContext === 'adoption'
      && params.thread.ownerId === user?.uid
      && params.thread.clinicOwnerId !== user?.uid;
    const senderRole: ChatRole = isOwnerAdoptionPublisher
      ? 'vet'
      : isVetAdoptionInquirer
        ? 'owner'
        : (params.senderRoleOverride || (portalMode === 'vet' ? 'vet' : 'owner'));
    const safeText = params.text.trim().slice(0, FIELD_LIMITS.CHAT_TEXT_MAX);
    if (!safeText) return;

    const senderName =
      senderRole === 'vet'
        ? (activeVetClinic?.vetName || user?.displayName || params.thread.clinicName).slice(0, 80)
        : (user?.displayName || params.thread.ownerName || 'Tutor Zoovio Pet').slice(0, 80);

    const msgId = sanitizeDocId('msg');
    const safeAttTitle = (
      params.uploadedFile?.fileName ||
      params.attachmentTitle ||
      ''
    ).slice(0, 120);
    const safeHealth: ChatHealthStatus =
      params.messageType === 'confirmacion_salud' && !params.healthStatus
        ? 'estable'
        : params.healthStatus || '';

    if (params.uploadedFile && params.uploadedFile.fileDataUrl.length > 690000) {
      throw new Error('El archivo adjunto es demasiado grande para guardarse en el chat (máx. ~500 KB comprimido).');
    }

    const resolvedAttType: ChatAttachmentType = params.uploadedFile
      ? params.uploadedFile.attachmentType ||
        (params.uploadedFile.mimeType?.toLowerCase().startsWith('audio/') ||
        params.uploadedFile.fileDataUrl?.startsWith('data:audio/')
          ? 'nota_voz'
          : 'archivo')
      : 'archivo';
    const resolvedDurationSeconds =
      params.uploadedFile && typeof params.uploadedFile.durationSeconds === 'number'
        ? Math.max(0, Math.min(300, Math.round(params.uploadedFile.durationSeconds)))
        : 0;
    const resolvedTranscription = (params.uploadedFile?.transcription || '')
      .trim()
      .slice(0, FIELD_LIMITS.CHAT_TRANSCRIPTION_MAX);

    if (!isCloudMode || !user) {
      const createdAtIso = new Date().toISOString();
      const newMsg = {
        id: msgId,
        threadId: params.thread.id,
        ownerId: params.thread.ownerId,
        clinicOwnerId: params.thread.clinicOwnerId,
        senderId: senderRole === 'vet' ? params.thread.clinicOwnerId : params.thread.ownerId,
        senderName,
        senderRole,
        messageType: params.messageType,
        healthStatus: safeHealth,
        text: safeText,
        attachmentPacketId: (params.attachmentPacketId || '').slice(0, 128),
        attachmentTitle: safeAttTitle,
        createdAtIso,
      } as unknown as LocalChatMessage;

      const nextMsgs = [...localChatMessages, newMsg];
      setLocalChatMessages(nextMsgs);
      saveLocalMessages(nextMsgs);

      if (params.uploadedFile) {
        const newAtt: ChatAttachment = {
          id: sanitizeDocId('att'),
          threadId: params.thread.id,
          messageId: msgId,
          ownerId: params.thread.ownerId,
          clinicOwnerId: params.thread.clinicOwnerId,
          senderId: senderRole === 'vet' ? params.thread.clinicOwnerId : params.thread.ownerId,
          attachmentType: resolvedAttType,
          durationSeconds: resolvedDurationSeconds,
          transcription: resolvedTranscription,
          fileName: params.uploadedFile.fileName.slice(0, 160),
          mimeType: (params.uploadedFile.mimeType || 'application/octet-stream').slice(0, 80),
          fileDataUrl: params.uploadedFile.fileDataUrl,
        };
        const nextAtts = [...localChatAttachments, newAtt];
        setLocalChatAttachments(nextAtts);
        saveLocalChatAttachments(nextAtts);
      }

      const isVetSender = senderRole === 'vet';
      const nextThreads = localChatThreads.map((t) =>
        t.id === params.thread.id
          ? {
              ...t,
              lastMessage: safeText.slice(0, 300),
              lastSenderRole: senderRole,
              ...(isVetSender
                ? {
                    unreadOwnerCount: Math.max(1, Math.min(999, (t.unreadOwnerCount || 0) + 1)),
                    unreadVetCount: 0,
                    archivedByOwner: false,
                  }
                : {
                    unreadVetCount: Math.max(1, Math.min(999, (t.unreadVetCount || 0) + 1)),
                    unreadOwnerCount: 0,
                    archivedByVet: false,
                  }),
            }
          : t
      );
      setLocalChatThreads(nextThreads);
      saveLocalThreads(nextThreads);
      setChatReadVersion((v) => v + 1);
      params.onConfirmed?.();
      return;
    }

    const attId = params.uploadedFile ? sanitizeDocId('att') : '';
    const messagePayload = {
      ownerId: params.thread.ownerId,
      clinicOwnerId: params.thread.clinicOwnerId,
      senderId: user.uid,
      senderName,
      senderRole,
      messageType: params.messageType,
      healthStatus: safeHealth,
      text: safeText,
      attachmentPacketId: (params.attachmentPacketId || '').slice(0, 128),
      attachmentTitle: safeAttTitle,
    };

    const operation: SyncOperation = {
        opId: createOfflineOperationId('msg'),
        createdAtIso: new Date().toISOString(),
        kind: 'send_chat_message',
        threadId: params.thread.id,
        messageId: msgId,
        message: messagePayload,
        ...(params.uploadedFile
          ? {
              attachment: {
                attachmentId: attId,
                attachmentType: resolvedAttType,
                durationSeconds: resolvedDurationSeconds,
                transcription: resolvedTranscription,
                fileName: params.uploadedFile.fileName.slice(0, 160),
                mimeType: (params.uploadedFile.mimeType || 'application/octet-stream').slice(0, 80),
                fileDataUrl: params.uploadedFile.fileDataUrl,
              },
            }
          : {}),
    };
    const queueChatOffline = () => {
      if (!queueOfflineOperation(operation, true)) {
        throw new Error(
          mobileOwnerShellActive
            ? 'El envío sin conexión aún no está disponible en la aplicación móvil. Tu borrador se conserva; vuelve a intentarlo cuando recuperes la conexión.'
            : 'No pudimos guardar el mensaje de forma segura. Tu borrador se conserva; inténtalo de nuevo.'
        );
      }
      setStatusMessage('Mensaje guardado sin conexión. Se enviará automáticamente al reconectar.');
    };

    if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      queueChatOffline();
      return;
    }

    try {
      await runFirestoreWriteWithOfflineFallback(() => executeSyncOperationToFirestore(db, user.uid, operation));
      setChatReadVersion((v) => v + 1);
      params.onConfirmed?.();
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        queueChatOffline();
        return;
      }
      throw err;
    }
  };

  const handleToggleArchiveChatThread = async (
    thread: ChatThread,
    archived: boolean,
    roleOverride?: ChatRole
  ) => {
    const isOwnerAdoptionPublisher =
      thread.threadContext === 'adoption'
      && thread.clinicOwnerId === user?.uid
      && thread.ownerId !== user?.uid;
    const isVetAdoptionInquirer =
      thread.threadContext === 'adoption'
      && thread.ownerId === user?.uid
      && thread.clinicOwnerId !== user?.uid;
    const role: ChatRole = isOwnerAdoptionPublisher
      ? 'vet'
      : isVetAdoptionInquirer
        ? 'owner'
        : (roleOverride || (portalMode === 'vet' ? 'vet' : 'owner'));
    const archiveField = role === 'vet' ? 'archivedByVet' : 'archivedByOwner';

    if (!isCloudMode || !user) {
      const next = localChatThreads.map((t) =>
        t.id === thread.id ? { ...t, [archiveField]: archived } : t
      );
      setLocalChatThreads(next);
      saveLocalThreads(next);
      setChatReadVersion((v) => v + 1);
      setStatusMessage(
        archived
          ? 'Conversación archivada sin eliminar el historial.'
          : 'Conversación restaurada a tu vista activa.'
      );
      return;
    }

    const applyOptimistic = (prev: ChatThread[]) =>
      prev.map((t) => (t.id === thread.id ? { ...t, [archiveField]: archived } : t));
    setOwnerChatThreads(applyOptimistic);
    setOwnerAdoptionPublisherThreads(applyOptimistic);
    setVetThreads(applyOptimistic);
    setVetAdoptionInquirerThreads(applyOptimistic);
    setChatReadVersion((v) => v + 1);

    try {
      await runFirestoreWriteWithOfflineFallback(() =>
        updateDoc(doc(db, 'chatThreads', thread.id), {
          [archiveField]: archived,
          updatedAt: serverTimestamp(),
        })
      );
      setStatusMessage(
        archived
          ? 'Conversación archivada sin eliminar el historial.'
          : 'Conversación restaurada a tu vista activa.'
      );
    } catch (err) {
      if (!isNetworkOfflineError(err)) {
        const revert = (prev: ChatThread[]) =>
          prev.map((t) => (t.id === thread.id ? { ...t, [archiveField]: !archived } : t));
        setOwnerChatThreads(revert);
        setOwnerAdoptionPublisherThreads(revert);
        setVetThreads(revert);
        setVetAdoptionInquirerThreads(revert);
        setStatusMessage('No se pudo actualizar el estado archivado de la conversación.');
      }
    }
  };

  const handleOpenAdoptionChat = async (
    listing: AdoptionListing
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!user || !isCloudMode) {
      return { ok: false, error: 'Inicia sesión para contactar por el chat interno de Zoovio PET.' };
    }
    if (
      listing.publisherUid === user.uid
      || (listing.publisherType === 'clinic' && Boolean(listing.clinicOwnerUid) && listing.clinicOwnerUid === user.uid)
    ) {
      if (portalMode === 'vet') {
        setVetChatOpenRequest((n) => n + 1);
      } else {
        handleSelectZoovioPetSection('reservas_chat');
      }
      return { ok: true };
    }
    const threadId = buildAdoptionThreadId(listing.id, user.uid);
    const known = [
      ...ownerChatThreads,
      ...ownerAdoptionPublisherThreads,
      ...vetThreads,
      ...vetAdoptionInquirerThreads,
    ].find((t) => t.id === threadId);

    const targetClinicOwnerId =
      listing.publisherType === 'clinic' && listing.clinicOwnerUid
        ? listing.clinicOwnerUid
        : listing.publisherUid;
    const targetClinicId =
      listing.publisherType === 'clinic' && listing.clinicId
        ? listing.clinicId
        : `adoption_${listing.id}`;
    const displayOwnerName = (
      cloudUserProfile?.displayName
      || user.displayName
      || 'Propietario Zoovio'
    ).slice(0, 80);
    const displayClinicName = (listing.publisherName || 'Responsable de adopción').slice(0, 100);
    const displayPetName = (listing.petName || 'Mascota en adopción').slice(0, 60);
    const routeVetOnlyInquirer = portalMode === 'vet' && !accessDecision.canAccessOwnerWorkspace;

    try {
      if (!known) {
        const threadRef = doc(db, 'chatThreads', threadId);
        const now = serverTimestamp();
        const threadData = {
          ownerId: user.uid,
          ownerName: displayOwnerName,
          petId: `adoption_${listing.id}`,
          petName: displayPetName,
          clinicId: targetClinicId,
          clinicName: displayClinicName,
          clinicOwnerId: targetClinicOwnerId,
          threadContext: 'adoption' as const,
          adoptionListingId: listing.id,
          lastMessage: `Consulta de adopción sobre ${displayPetName}`.slice(0, 300),
          lastSenderRole: 'owner' as const,
          archivedByOwner: false,
          archivedByVet: false,
          unreadOwnerCount: 0,
          unreadVetCount: 1,
          lastMessageAt: now,
          createdAt: now,
          updatedAt: now,
        };
        let resolvedThread: ChatThread = {
          id: threadId,
          ownerId: user.uid,
          ownerName: displayOwnerName,
          petId: `adoption_${listing.id}`,
          petName: displayPetName,
          clinicId: targetClinicId,
          clinicName: displayClinicName,
          clinicOwnerId: targetClinicOwnerId,
          threadContext: 'adoption',
          adoptionListingId: listing.id,
          lastMessage: `Consulta de adopción sobre ${displayPetName}`.slice(0, 300),
          lastSenderRole: 'owner',
          archivedByOwner: false,
          archivedByVet: false,
          unreadOwnerCount: 0,
          unreadVetCount: 1,
        };
        try {
          await setDoc(threadRef, threadData);
        } catch (err) {
          const code = (err as { code?: string })?.code;
          if (code !== 'permission-denied' && code !== 'already-exists') throw err;
          // Verify the existing thread really belongs to this user; never inject a fake local thread if denied.
          const existingSnap = await getDoc(threadRef);
          if (!existingSnap.exists()) {
            return {
              ok: false,
              error: 'No tienes permisos para iniciar este chat. Verifica que la publicación siga activa y tu cuenta esté verificada.',
            };
          }
          const existingData = existingSnap.data() as Omit<ChatThread, 'id'>;
          if (existingData.ownerId !== user.uid && existingData.clinicOwnerId !== user.uid) {
            return { ok: false, error: 'No tienes permisos para acceder a esta conversación.' };
          }
          resolvedThread = { id: existingSnap.id, ...existingData };
        }
        if (routeVetOnlyInquirer) {
          setVetAdoptionInquirerThreads((prev) => (prev.some((t) => t.id === threadId) ? prev : [resolvedThread, ...prev]));
        } else {
          setOwnerChatThreads((prev) => (prev.some((t) => t.id === threadId) ? prev : [resolvedThread, ...prev]));
        }
      }
      if (portalMode === 'vet') {
        if (accessDecision.canAccessOwnerWorkspace) {
          setSelectedOwnerThreadId(threadId);
          setPortalMode('owner');
          handleSelectZoovioPetSection('reservas_chat');
        } else {
          setSelectedVetThreadId(threadId);
          setStatusMessage('Conversación iniciada en tu bandeja de mensajes.');
          setVetChatOpenRequest((n) => n + 1);
        }
      } else {
        setSelectedOwnerThreadId(threadId);
        handleSelectZoovioPetSection('reservas_chat');
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'No fue posible abrir el chat interno. Verifica tu sesión e inténtalo de nuevo.' };
    }
  };

  const handleMarkChatThreadRead = async (
    thread: ChatThread,
    roleOverride?: ChatRole
  ) => {
    const isOwnerAdoptionPublisher =
      thread.threadContext === 'adoption'
      && thread.clinicOwnerId === user?.uid
      && thread.ownerId !== user?.uid;
    const isVetAdoptionInquirer =
      thread.threadContext === 'adoption'
      && thread.ownerId === user?.uid
      && thread.clinicOwnerId !== user?.uid;
    const role: ChatRole = isOwnerAdoptionPublisher
      ? 'vet'
      : isVetAdoptionInquirer
        ? 'owner'
        : (roleOverride || (portalMode === 'vet' ? 'vet' : 'owner'));
    const unreadField = role === 'vet' ? 'unreadVetCount' : 'unreadOwnerCount';
    setChatReadVersion((v) => v + 1);

    if (!isCloudMode || !user) {
      if (thread[unreadField] !== 0) {
        const next = localChatThreads.map((t) =>
          t.id === thread.id ? { ...t, [unreadField]: 0 } : t
        );
        setLocalChatThreads(next);
        saveLocalThreads(next);
      }
      return;
    }

    const applyZero = (prev: ChatThread[]) => prev.map((t) =>
      t.id === thread.id && (role !== 'vet' || sameChatThreadReceiptHead(t, thread))
        ? { ...t, [unreadField]: 0 } : t
    );
    setOwnerChatThreads(applyZero);
    setOwnerAdoptionPublisherThreads(applyZero);
    setVetThreads(applyZero);
    setVetAdoptionInquirerThreads(applyZero);

    if (thread[unreadField] !== 0 && isOnline && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        const threadRef = doc(db, 'chatThreads', thread.id);
        if (role === 'vet') {
          await runTransaction(db, async (tx) => {
            const current = await tx.get(threadRef);
            const newest = current.data() as ChatThread | undefined;
            if (newest && newest.unreadVetCount !== 0 && sameChatThreadReceiptHead(newest, thread)) {
              tx.update(threadRef, { unreadVetCount: 0, updatedAt: serverTimestamp() });
            }
          });
        } else {
          await updateDoc(threadRef, { [unreadField]: 0, updatedAt: serverTimestamp() });
        }
      } catch {
        // Preserve the locally observed read marker if offline or if a write cannot sync.
      }
    }
  };

  const emitAppointmentNoticeToChat = async (
    appt: Appointment,
    noticeText: string,
    actorRole: PortalMode
  ) => {
    const matchedClinic =
      effectiveOwnerClinics.find((c) => c.id === appt.clinicId) ||
      effectiveVetClinics.find((c) => c.id === appt.clinicId) ||
      ({
        id: appt.clinicId,
        ownerId: appt.clinicOwnerId,
        name: appt.clinicName,
        specialty: 'Clínica veterinaria',
        address: '',
        city: '',
        hours: '',
        clinicContact: '',
        vetName: appt.clinicName,
        avatarUrl: '',
        isActive: true,
      } as Clinic);

    const safeRole: ChatRole =
      actorRole === 'vet' && (!isCloudMode || appt.clinicOwnerId === (effectiveClinicOwnerUid || user?.uid))
        ? 'vet'
        : 'owner';

    const threadId = await ensureDirectChatThread(
      matchedClinic,
      appt.petId,
      appt.petName,
      safeRole,
      noticeText
    );

    const allKnownThreads = isCloudMode
      ? [...effectiveOwnerChatThreads, ...effectiveVetThreads]
      : localChatThreads;
    const threadObj: ChatThread =
      allKnownThreads.find((t) => t.id === threadId) || {
        id: threadId,
        ownerId: appt.ownerId,
        ownerName: appt.ownerName,
        petId: appt.petId,
        petName: appt.petName,
        clinicId: appt.clinicId,
        clinicName: appt.clinicName,
        clinicOwnerId: appt.clinicOwnerId,
        lastMessage: noticeText.slice(0, 300),
        lastSenderRole: safeRole,
      };

    await handleSendDirectChatMessage({
      thread: threadObj,
      text: noticeText,
      messageType: 'aviso_cita',
      healthStatus: '',
      attachmentPacketId: appt.packetId || '',
      attachmentTitle: appt.packetId ? 'Ficha médica vinculada' : '',
      senderRoleOverride: safeRole,
    });
  };

  const handleCreateAppointment = async (params: {
    clinic: Clinic;
    service: ClinicService | null;
    requestedDate: string;
    requestedTime: string;
    reason: string;
    ownerNotes: string;
    packetId?: string;
  }) => {
    if (!currentPetSummary) return;
    const apptId = sanitizeDocId('appt');
    const ownerName = (user?.displayName || activePassport?.ownerDisplayName || 'Tutor Zoovio Pet').slice(
      0,
      80
    );
    const reason = params.reason.trim().slice(0, 200);
    const ownerNotes = params.ownerNotes.trim().slice(0, 600);
    const packetId = (params.packetId || '').slice(0, 128);

    const newAppt: Appointment = {
      id: apptId,
      ownerId: user?.uid || 'guest',
      ownerName,
      petId: currentPetSummary.id,
      petName: currentPetSummary.name.slice(0, 60),
      petSpecies: currentPetSummary.species,
      clinicId: params.clinic.id,
      clinicName: params.clinic.name.slice(0, 100),
      clinicOwnerId: params.clinic.ownerId,
      packetId,
      reason,
      requestedDate: params.requestedDate,
      requestedTime: params.requestedTime,
      status: 'solicitada',
      clinicNotes: '',
      ownerNotes,
    };

    if (!isCloudMode || !user) {
      const next = [newAppt, ...localAppointments];
      setLocalAppointments(next);
      saveLocalAppointments(next);
    } else {
      const apptFields: Omit<Appointment, 'id' | 'createdAt' | 'updatedAt'> = {
        ownerId: user.uid,
        ownerName: newAppt.ownerName,
        petId: newAppt.petId,
        petName: newAppt.petName,
        petSpecies: newAppt.petSpecies,
        clinicId: newAppt.clinicId,
        clinicName: newAppt.clinicName,
        clinicOwnerId: newAppt.clinicOwnerId,
        packetId: newAppt.packetId,
        reason: newAppt.reason,
        requestedDate: newAppt.requestedDate,
        requestedTime: newAppt.requestedTime,
        status: 'solicitada',
        clinicNotes: '',
        ownerNotes: newAppt.ownerNotes,
      };

      const queueApptOffline = () => {
        setOwnerAppointments((prev) => [{ ...newAppt, createdAt: Timestamp.now() }, ...prev]);
        queueOfflineOperation({
          opId: createOfflineOperationId('appt'),
          createdAtIso: new Date().toISOString(),
          kind: 'create_appointment',
          appointmentId: apptId,
          payload: apptFields,
        });
      };

      if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        queueApptOffline();
      } else {
        try {
          const now = serverTimestamp();
          await runFirestoreWriteWithOfflineFallback(() => setDoc(doc(db, 'appointments', apptId), {
            ...apptFields,
            createdAt: now,
            updatedAt: now,
          }));
        } catch (err) {
          if (isNetworkOfflineError(err)) {
            queueApptOffline();
          } else {
            throw err;
          }
        }
      }
    }

    void emitAppointmentNoticeToChat(
      newAppt,
      `Aviso de cita solicitada: ${newAppt.reason} para ${newAppt.petName} el ${newAppt.requestedDate} a las ${newAppt.requestedTime}.`,
      'owner'
    ).catch(() => setStatusMessage('La cita quedó registrada. No se pudo enviar el aviso al chat; consulta la agenda.'));
  };

  class AgendaChangeError extends Error {}

  const clinicSlotFor = (appt: Appointment, date = appt.requestedDate, time = appt.requestedTime): ClinicSlotIdentity => ({
    clinicId: appt.clinicId,
    clinicOwnerId: appt.clinicOwnerId,
    branchId: appt.branchId || 'main',
    professionalId: (appt.assignedProfessionalId || 'general').slice(0, 128),
    date,
    time,
  });

  const requireCurrentAgendaAppointment = (fresh: Appointment | undefined, displayed: Appointment) => {
    if (!fresh) throw new AgendaChangeError('La cita ya no se encuentra disponible.');
    if (fresh.status === 'cancelada' || fresh.status === 'completada') {
      throw new AgendaChangeError('La cita ya está cerrada.');
    }
    if (fresh.status !== displayed.status || fresh.ownerId !== displayed.ownerId ||
        fresh.petId !== displayed.petId || !clinicSlotMatches(clinicSlotFor(fresh), clinicSlotFor(displayed))) {
      throw new AgendaChangeError('La cita cambió. Actualiza la agenda e inténtalo de nuevo.');
    }
    return fresh;
  };

  const requireAgendaConnection = () => {
    if (!user || auth.currentUser?.uid !== user.uid) {
      throw new AgendaChangeError('Vuelve a iniciar sesión para actualizar la cita.');
    }
    if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      throw new AgendaChangeError('Necesitas conexión para guardar el cambio. La cita aún no se ha modificado.');
    }
    return user.uid;
  };

  const agendaFailure = (err: unknown, action: string) => {
    if (err instanceof AgendaChangeError) return err;
    if (isNetworkOfflineError(err)) {
      return new AgendaChangeError('No se pudo confirmar el cambio. Revisa tu conexión y el estado de la cita antes de reintentar.');
    }
    return new AgendaChangeError(`No se pudo ${action} la cita. Actualiza la agenda e inténtalo de nuevo.`);
  };

  const requireClearClinicSlot = (appt: Appointment, date: string, time: string) => {
    const conflict = detectScheduleConflict({
      appointmentIdToIgnore: appt.id,
      clinicId: appt.clinicId,
      branchId: appt.branchId,
      professionalId: appt.assignedProfessionalId,
      date, startTime: time,
      durationMinutes: appt.durationMinutes || 30,
    }, isCloudMode ? vetAppointments : localAppointments, effectiveVetScheduleBlocks);
    if (conflict.hasConflict) throw new AgendaChangeError(conflict.reason);
  };

  const handleConfirmAppointment = async (appt: Appointment) => {
    requireClearClinicSlot(appt, appt.requestedDate, appt.requestedTime);
    const clinicNotes = (appt.clinicNotes || 'Cita confirmada en agenda clínica.').slice(0, 600);
    if (!isCloudMode) {
      const fresh = requireCurrentAgendaAppointment(localAppointments.find((item) => item.id === appt.id), appt);
      const next = localAppointments.map((a) => a.id === fresh.id
        ? { ...a, status: 'confirmada' as const, clinicNotes } : a);
      setLocalAppointments(next);
      saveLocalAppointments(next);
    } else {
      const uid = requireAgendaConnection();
      const slot = clinicSlotFor(appt);
      const slotId = buildScheduleSlotLockId(slot);
      const slotRef = doc(db, 'vetSlotLocks', slotId);
      const apptRef = doc(db, 'appointments', appt.id);
      try {
        await releaseRetiredClinicSlot(db, slotId, slot, appt.id);
        await runTransaction(db, async (tx) => {
          const fresh = requireCurrentAgendaAppointment((await tx.get(apptRef)).data() as Appointment | undefined, appt);
          const existing = await tx.get(slotRef);
          if (existing.exists() && (existing.data().appointmentId !== appt.id || !clinicSlotMatches(existing.data(), slot))) {
            throw new AgendaChangeError('Este horario ya está ocupado. Elige otra franja.');
          }
          if (!existing.exists()) {
            tx.set(slotRef, { ...slot, appointmentId: appt.id, lockedByUid: uid,
              lockedAtIso: new Date().toISOString(), createdAt: serverTimestamp() });
          }
          tx.update(apptRef, { status: 'confirmada', clinicNotes: (fresh.clinicNotes || clinicNotes).slice(0, 600),
            updatedAt: serverTimestamp() });
        });
      } catch (err) {
        throw agendaFailure(err, 'confirmar');
      }
    }
    void emitAppointmentNoticeToChat(
      { ...appt, status: 'confirmada', clinicNotes },
      `Aviso de cita confirmada: ${appt.reason} para ${appt.petName} el ${appt.requestedDate} a las ${appt.requestedTime}.`,
      'vet'
    ).catch(() => setStatusMessage('La cita quedó confirmada, pero no se pudo enviar el aviso al chat.'));
  };

  const handleRescheduleAppointment = async (appt: Appointment, newDate: string, newTime: string, note: string) => {
    const isVetActor =
      portalMode === 'vet' && (!isCloudMode || appt.clinicOwnerId === (effectiveClinicOwnerUid || user?.uid));
    if (!isFutureBookingSlot(newDate, newTime)) {
      throw new AgendaChangeError('Elige una fecha y una hora futuras para reprogramar.');
    }
    if (newDate === appt.requestedDate && newTime === appt.requestedTime) {
      throw new AgendaChangeError('Elige una fecha u hora distinta de la cita actual.');
    }
    if (isVetActor) requireClearClinicSlot(appt, newDate, newTime);
    const trimmedNote = note.trim().slice(0, 600);

    const patchFor = (fresh: Appointment) => ({
      status: 'reprogramada' as const, requestedDate: newDate, requestedTime: newTime,
      ...(isVetActor ? { clinicNotes: trimmedNote || fresh.clinicNotes || '' }
        : { ownerNotes: trimmedNote || fresh.ownerNotes || '' }),
    });
    if (!isCloudMode) {
      const fresh = requireCurrentAgendaAppointment(localAppointments.find((item) => item.id === appt.id), appt);
      const next = localAppointments.map((a) => a.id === fresh.id ? { ...a, ...patchFor(fresh) } : a);
      setLocalAppointments(next);
      saveLocalAppointments(next);
    } else {
      const uid = requireAgendaConnection();
      const oldSlot = clinicSlotFor(appt);
      const newSlot = clinicSlotFor(appt, newDate, newTime);
      const oldSlotId = buildScheduleSlotLockId(oldSlot);
      const newSlotId = buildScheduleSlotLockId(newSlot);
      if (isVetActor && oldSlotId === newSlotId) {
        throw new AgendaChangeError('No se pudo distinguir el nuevo horario en la agenda. Elige otra franja.');
      }
      const apptRef = doc(db, 'appointments', appt.id);
      const oldSlotRef = doc(db, 'vetSlotLocks', oldSlotId);
      const newSlotRef = doc(db, 'vetSlotLocks', newSlotId);
      try {
        if (isVetActor) await releaseRetiredClinicSlot(db, newSlotId, newSlot, appt.id);
        await runTransaction(db, async (tx) => {
          const fresh = requireCurrentAgendaAppointment((await tx.get(apptRef)).data() as Appointment | undefined, appt);
          if (isVetActor) {
            const destination = await tx.get(newSlotRef);
            const origin = await tx.get(oldSlotRef);
            if (destination.exists() &&
                (destination.data().appointmentId !== appt.id || !clinicSlotMatches(destination.data(), newSlot))) {
              throw new AgendaChangeError('El nuevo horario ya está ocupado. La cita anterior no se modificó.');
            }
            if (origin.exists() && origin.data().appointmentId === appt.id && clinicSlotMatches(origin.data(), oldSlot)) {
              tx.delete(oldSlotRef);
            }
            if (!destination.exists()) {
              tx.set(newSlotRef, { ...newSlot, appointmentId: appt.id, lockedByUid: uid,
                lockedAtIso: new Date().toISOString(), createdAt: serverTimestamp() });
            }
          }
          tx.update(apptRef, { ...patchFor(fresh), updatedAt: serverTimestamp() });
        });
      } catch (err) {
        throw agendaFailure(err, 'reprogramar');
      }
    }
    void emitAppointmentNoticeToChat(
      { ...appt, status: 'reprogramada', requestedDate: newDate, requestedTime: newTime },
      `${isVetActor ? 'Aviso de cita reprogramada' : 'Solicitud de reprogramación'}: ${appt.reason} de ${appt.petName} para el ${newDate} a las ${newTime}.${trimmedNote ? ` Nota: ${trimmedNote}` : ''}`,
      isVetActor ? 'vet' : 'owner'
    ).catch(() => setStatusMessage('El cambio de horario se guardó, pero no se pudo enviar el aviso al chat.'));
  };

  const handleCancelAppointment = async (appt: Appointment, note: string) => {
    const isVetActor =
      portalMode === 'vet' && (!isCloudMode || appt.clinicOwnerId === (effectiveClinicOwnerUid || user?.uid));
    const trimmedNote = note.trim().slice(0, 600);
    const patchFor = (fresh: Appointment) => ({
      status: 'cancelada' as const,
      ...(isVetActor ? { clinicNotes: trimmedNote || fresh.clinicNotes || '' }
        : { ownerNotes: trimmedNote || fresh.ownerNotes || '' }),
    });
    if (!isCloudMode) {
      const fresh = requireCurrentAgendaAppointment(localAppointments.find((item) => item.id === appt.id), appt);
      const next = localAppointments.map((a) => a.id === fresh.id ? { ...a, ...patchFor(fresh) } : a);
      setLocalAppointments(next);
      saveLocalAppointments(next);
    } else {
      requireAgendaConnection();
      const apptRef = doc(db, 'appointments', appt.id);
      const slot = clinicSlotFor(appt);
      const slotRef = doc(db, 'vetSlotLocks', buildScheduleSlotLockId(slot));
      try {
        await runTransaction(db, async (tx) => {
          const fresh = requireCurrentAgendaAppointment((await tx.get(apptRef)).data() as Appointment | undefined, appt);
          if (isVetActor) {
            const lock = await tx.get(slotRef);
            if (lock.exists() && lock.data().appointmentId === appt.id && clinicSlotMatches(lock.data(), slot)) {
              tx.delete(slotRef);
            }
          }
          tx.update(apptRef, { ...patchFor(fresh), updatedAt: serverTimestamp() });
        });
      } catch (err) {
        throw agendaFailure(err, 'cancelar');
      }
    }
    void emitAppointmentNoticeToChat(
      { ...appt, status: 'cancelada' },
      `Aviso de cita cancelada: ${appt.reason} de ${appt.petName} (${appt.requestedDate} ${appt.requestedTime}).${trimmedNote ? ` Motivo: ${trimmedNote}` : ''}`,
      isVetActor ? 'vet' : 'owner'
    ).catch(() => setStatusMessage('La cita se canceló, pero no se pudo enviar el aviso al chat.'));
  };

  const handleCompleteAppointment = async (appt: Appointment, note: string) => {
    const clinicNotes = note.trim().slice(0, 600) || 'Atención completada.';
    if (!isCloudMode || !user) {
      const next = localAppointments.map((a) =>
        a.id === appt.id ? { ...a, status: 'completada' as const, clinicNotes } : a
      );
      setLocalAppointments(next);
      saveLocalAppointments(next);
    } else {
      const patch = {
        status: 'completada' as const,
        requestedDate: appt.requestedDate,
        requestedTime: appt.requestedTime,
        clinicNotes,
      };
      const queuePatch = () => {
        const applyPatch = (list: Appointment[]) =>
          list.map((a) => (a.id === appt.id ? { ...a, ...patch } : a));
        setOwnerAppointments(applyPatch);
        setVetAppointments(applyPatch);
        queueOfflineOperation({
          opId: createOfflineOperationId('apptcomp'),
          createdAtIso: new Date().toISOString(),
          kind: 'update_appointment',
          appointmentId: appt.id,
          patch,
        });
      };
      if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        queuePatch();
      } else {
        try {
          await updateDoc(doc(db, 'appointments', appt.id), {
            ...patch,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          if (isNetworkOfflineError(err)) queuePatch();
          else throw err;
        }
      }
    }
    await emitAppointmentNoticeToChat(
      { ...appt, status: 'completada', clinicNotes },
      `Seguimiento post-consulta: la cita "${appt.reason}" de ${appt.petName} fue completada. ${clinicNotes}`,
      'vet'
    );
  };

  const handleCreateService = async (draft: {
    clinic: Clinic;
    category: ServiceCategory;
    name: string;
    description: string;
    durationMinutes: number;
    priceCop: number;
  }) => {
    const srvId = sanitizeDocId('srv');
    const safeDuration = Math.max(10, Math.min(480, Math.round(draft.durationMinutes || 30)));
    const safePrice = Math.max(0, Math.min(50_000_000, Number(draft.priceCop) || 0));

    if (!isCloudMode || !user) {
      const nextSrv: ClinicService = {
        id: srvId,
        clinicId: draft.clinic.id,
        ownerId: draft.clinic.ownerId,
        category: draft.category,
        name: draft.name.trim().slice(0, 100),
        description: draft.description.trim().slice(0, 300),
        durationMinutes: safeDuration,
        priceCop: safePrice,
        isActive: true,
      };
      const existingDefaults = localServices.some((s) => s.clinicId === draft.clinic.id)
        ? []
        : getDefaultClinicServices(draft.clinic).map((d) => ({ ...d, isDefaultFallback: false }));
      const next = [nextSrv, ...existingDefaults, ...localServices];
      setLocalServices(next);
      saveLocalServices(next);
      return;
    }

    const now = serverTimestamp();
    const batch = writeBatch(db);
    batch.set(doc(db, 'clinicServices', srvId), {
      clinicId: draft.clinic.id,
      ownerId: draft.clinic.ownerId,
      category: draft.category,
      name: draft.name.trim().slice(0, 100),
      description: draft.description.trim().slice(0, 300),
      durationMinutes: safeDuration,
      priceCop: safePrice,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    batch.update(doc(db, 'clinics', draft.clinic.id), { catalogConfigured: true, updatedAt: now });
    await batch.commit();
  };

  type CatalogServiceChanges = Partial<Pick<ClinicService, 'category' | 'name' | 'description' | 'durationMinutes' | 'priceCop' | 'isActive' | 'isArchived'>>;
  const handleCatalogMutation = async (service: ClinicService, changes: CatalogServiceChanges) => {
    if (!isCloudMode || !user) {
      const clinic = localClinics.find((c) => c.id === service.clinicId);
      const current = localServices.filter((s) => s.clinicId === service.clinicId);
      const materialized = current.length === 0 && clinic ? getDefaultClinicServices(clinic).map(s => ({ ...s, isDefaultFallback: false })) : current;
      if (!materialized.some(s => s.id === service.id && !s.isArchived)) throw new Error('SERVICE_NOT_AVAILABLE');
      const next = [...localServices.filter(s => s.clinicId !== service.clinicId), ...materialized.map(s => s.id === service.id ? { ...s, ...changes } : s)];
      setLocalServices(next);
      saveLocalServices(next);
      return;
    }
    await runTransaction(db, async tx => {
      const clinicRef = doc(db, 'clinics', service.clinicId);
      const clinicSnap = await tx.get(clinicRef);
      if (!clinicSnap.exists() || clinicSnap.data().ownerId !== service.ownerId || clinicSnap.data().isActive !== true) throw new Error('CLINIC_NOT_AVAILABLE');
      const clinic = { id: clinicSnap.id, ...clinicSnap.data() } as Clinic;
      const now = serverTimestamp();
      if (service.isDefaultFallback) {
        // First mutation materializes the displayed defaults atomically; never resurrect an already configured catalogue.
        if (clinic.catalogConfigured || vetOwnedServices.some(s => s.clinicId === clinic.id)) throw new Error('CATALOG_CHANGED');
        const defaults = getDefaultClinicServices(clinic);
        if (!defaults.some(s => s.id === service.id)) throw new Error('SERVICE_NOT_AVAILABLE');
        for (const { id, isDefaultFallback, ...data } of defaults) {
          tx.set(doc(db, 'clinicServices', id), { ...data, ...(id === service.id ? changes : {}), createdAt: now, updatedAt: now });
        }
      } else {
        const ref = doc(db, 'clinicServices', service.id);
        const snap = await tx.get(ref);
        if (!snap.exists() || snap.data().clinicId !== clinic.id || snap.data().ownerId !== clinic.ownerId || snap.data().isArchived === true) throw new Error('SERVICE_NOT_AVAILABLE');
        if (changes.isActive !== undefined && snap.data().isActive !== service.isActive) throw new Error('CATALOG_CHANGED');
        tx.update(ref, { ...changes, updatedAt: now });
      }
      tx.update(clinicRef, { catalogConfigured: true, updatedAt: now });
    });
  };
  const handleToggleServiceActive = async (service: ClinicService) => handleCatalogMutation(service, { isActive: !service.isActive });
  const handleEditService = async (service: ClinicService, changes: Pick<ClinicService, 'category' | 'name' | 'description' | 'durationMinutes' | 'priceCop'>) => handleCatalogMutation(service, changes);
  const handleDeleteService = async (service: ClinicService) => handleCatalogMutation(service, { isActive: false, isArchived: true });

  const handleCreateMedicationPlan = async (draft: {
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
  }) => {
    if (portalMode !== 'vet') {
      setStatusMessage('Solo las clínicas veterinarias pueden prescribir tratamientos.');
      return;
    }
    const planId = sanitizeDocId('plan');
    const safeTimesPerDay = Math.max(1, Math.min(4, Math.round(draft.timesPerDay || 1)));
    const safeDurationDays = Math.max(1, Math.min(365, Math.round(draft.durationDays || 1)));
    const sanitizedMeta: StructuredMedicationMeta | undefined = draft.medicationMeta
      ? {
          activeIngredient: (draft.medicationMeta.activeIngredient || '').trim().slice(0, 120),
          presentation: (draft.medicationMeta.presentation || '').trim().slice(0, 80),
          concentration: (draft.medicationMeta.concentration || '').trim().slice(0, 80),
          route: (draft.medicationMeta.route || '').trim().slice(0, 80),
        }
      : undefined;

    if (draft.petId.startsWith('prov_')) {
      await handleSaveVetOp({
        id: planId,
        opType: 'clinical_config',
        opDate: draft.startDate || new Date().toISOString().slice(0, 10),
        title: `Rx provisional: ${draft.medicationName.trim().slice(0, 80)}`,
        status: 'activo',
        branchId: draft.branchId,
        petId: draft.petId,
        payload: {
          kind: 'provisional_prescription',
          ...draft,
          medicationMeta: sanitizedMeta,
        },
      });
      setStatusMessage(`Receta clínica provisional emitida para ${draft.petName}.`);
      return;
    }

    if (!isCloudMode || !user) {
      const newPlan: MedicationPlan = {
        id: planId,
        ownerId: draft.ownerId || 'guest',
        clinicOwnerId: draft.clinicOwnerId || 'guest',
        ...(draft.clinicId ? { clinicId: draft.clinicId } : {}),
        ...(draft.branchId ? { branchId: draft.branchId } : {}),
        petId: draft.petId,
        petName: draft.petName.slice(0, 60),
        medicationName: draft.medicationName.trim().slice(0, FIELD_LIMITS.MED_NAME_MAX),
        dosage: draft.dosage.trim().slice(0, FIELD_LIMITS.MED_DOSAGE_MAX),
        timesPerDay: safeTimesPerDay,
        dailyTimes: draft.dailyTimes.slice(0, 4),
        startDate: draft.startDate,
        durationDays: safeDurationDays,
        instructions: draft.instructions.trim().slice(0, FIELD_LIMITS.MED_INSTRUCTIONS_MAX),
        prescribedBy: draft.prescribedBy.trim().slice(0, 100),
        ...(sanitizedMeta ? { medicationMeta: sanitizedMeta } : {}),
        status: 'activo',
      };
      const next = [newPlan, ...localMedPlans];
      setLocalMedPlans(next);
      saveLocalMedPlans(next);
      return;
    }

    const planFields: Omit<MedicationPlan, 'id' | 'createdAt' | 'updatedAt'> = {
      ownerId: draft.ownerId || user.uid,
      clinicOwnerId: draft.clinicOwnerId || effectiveClinicOwnerUid || user.uid,
      ...((draft.clinicId || activeVetClinic?.id)
        ? { clinicId: (draft.clinicId || activeVetClinic?.id || '').slice(0, 128) }
        : {}),
      ...(draft.branchId ? { branchId: draft.branchId.slice(0, 128) } : {}),
      petId: draft.petId,
      petName: draft.petName.slice(0, 60),
      medicationName: draft.medicationName.trim().slice(0, FIELD_LIMITS.MED_NAME_MAX),
      dosage: draft.dosage.trim().slice(0, FIELD_LIMITS.MED_DOSAGE_MAX),
      timesPerDay: safeTimesPerDay,
      dailyTimes: draft.dailyTimes.slice(0, 4),
      startDate: draft.startDate,
      durationDays: safeDurationDays,
      instructions: draft.instructions.trim().slice(0, FIELD_LIMITS.MED_INSTRUCTIONS_MAX),
      prescribedBy: draft.prescribedBy.trim().slice(0, 100),
      ...(sanitizedMeta ? { medicationMeta: sanitizedMeta } : {}),
      status: 'activo',
    };

    const queuePlanOffline = () => {
      if (planFields.ownerId === user.uid) {
        setCloudMedPlans((prev) => [{ id: planId, ...planFields, createdAt: Timestamp.now() }, ...prev]);
      }
      setVetMedPlans((prev) => [{ id: planId, ...planFields, createdAt: Timestamp.now() }, ...prev]);
      queueOfflineOperation({
        opId: createOfflineOperationId('plan'),
        createdAtIso: new Date().toISOString(),
        kind: 'create_med_plan',
        planId,
        payload: planFields,
      });
    };

    if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      queuePlanOffline();
      return;
    }

    try {
      const now = serverTimestamp();
      await setDoc(doc(db, 'medicationPlans', planId), {
        ...planFields,
        createdAt: now,
        updatedAt: now,
      });
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        queuePlanOffline();
        return;
      }
      throw err;
    }
  };

  const handleUpdateMedicationPlanStatus = async (
    plan: MedicationPlan,
    status: MedicationPlanStatus
  ) => {
    if (portalMode !== 'vet') {
      setStatusMessage('Solo las clínicas veterinarias pueden actualizar el estado de los tratamientos.');
      return;
    }
    if (!isCloudMode || !user) {
      const next = localMedPlans.map((p) => (p.id === plan.id ? { ...p, status } : p));
      setLocalMedPlans(next);
      saveLocalMedPlans(next);
      return;
    }

    const queuePlanStatusOffline = () => {
      setCloudMedPlans((prev) => prev.map((p) => (p.id === plan.id ? { ...p, status } : p)));
      setVetMedPlans((prev) => prev.map((p) => (p.id === plan.id ? { ...p, status } : p)));
      queueOfflineOperation({
        opId: createOfflineOperationId('planst'),
        createdAtIso: new Date().toISOString(),
        kind: 'update_med_plan_status',
        planId: plan.id,
        status,
      });
    };

    if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      queuePlanStatusOffline();
      return;
    }

    try {
      await updateDoc(doc(db, 'medicationPlans', plan.id), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        queuePlanStatusOffline();
        return;
      }
      throw err;
    }
  };

  const handleToggleDoseTaken = async (params: {
    plan: MedicationPlan;
    doseDate: string;
    slotIndex: number;
    scheduledTime: string;
    taken: boolean;
  }) => {
    if (portalMode !== 'vet') {
      setStatusMessage('Solo las clínicas veterinarias pueden registrar el cumplimiento de dosis.');
      return;
    }
    const safeSlot = Math.max(0, Math.min(3, Math.round(params.slotIndex)));
    const administeredAtIso = params.taken ? new Date().toISOString().slice(0, 19) : '';
    const deterministicLogId = `dose_${params.doseDate}_${safeSlot}`;

    if (!isCloudMode || !user) {
      const existingIdx = localDoseLogs.findIndex(
        (l) =>
          l.planId === params.plan.id &&
          l.doseDate === params.doseDate &&
          l.slotIndex === safeSlot
      );
      let next: MedicationDoseLog[];
      if (existingIdx >= 0) {
        next = localDoseLogs.map((l, idx) =>
          idx === existingIdx
            ? { ...l, taken: params.taken, administeredAtIso }
            : l
        );
      } else {
        next = [
          ...localDoseLogs,
          {
            id: deterministicLogId,
            planId: params.plan.id,
            ownerId: params.plan.ownerId || 'guest',
            clinicOwnerId: params.plan.clinicOwnerId || 'guest',
            petId: params.plan.petId,
            doseDate: params.doseDate,
            slotIndex: safeSlot,
            scheduledTime: params.scheduledTime.slice(0, 10),
            taken: params.taken,
            administeredAtIso,
            notes: '',
          },
        ];
      }
      setLocalDoseLogs(next);
      saveLocalDoseLogs(next);
      return;
    }

    const existingCloud =
      (vetDoseLogsByPlan[params.plan.id] || []).find(
        (l) => l.doseDate === params.doseDate && l.slotIndex === safeSlot
      ) ||
      (cloudDoseLogsByPlan[params.plan.id] || []).find(
        (l) => l.doseDate === params.doseDate && l.slotIndex === safeSlot
      );
    const targetDoseLogId = existingCloud?.id || deterministicLogId;
    const dosePayload = {
      petId: params.plan.petId,
      doseDate: params.doseDate,
      slotIndex: safeSlot,
      scheduledTime: params.scheduledTime.slice(0, 10),
      taken: params.taken,
      administeredAtIso,
      notes: '',
    };

    const queueDoseOffline = () => {
      const updatedLog: MedicationDoseLog = {
        id: targetDoseLogId,
        planId: params.plan.id,
        ownerId: params.plan.ownerId || user.uid,
        clinicOwnerId: params.plan.clinicOwnerId || effectiveClinicOwnerUid || user.uid,
        ...dosePayload,
      };
      const mergeInto = (prev: Record<string, MedicationDoseLog[]>) => {
        const list = prev[params.plan.id] || [];
        const exists = list.some((l) => l.id === targetDoseLogId);
        return {
          ...prev,
          [params.plan.id]: exists
            ? list.map((l) => (l.id === targetDoseLogId ? { ...l, ...updatedLog } : l))
            : [...list, updatedLog],
        };
      };
      if (params.plan.ownerId === user.uid) {
        setCloudDoseLogsByPlan(mergeInto);
      }
      setVetDoseLogsByPlan(mergeInto);
      queueOfflineOperation({
        opId: createOfflineOperationId('dose'),
        createdAtIso: new Date().toISOString(),
        kind: 'upsert_dose_log',
        planId: params.plan.id,
        doseLogId: targetDoseLogId,
        payload: dosePayload,
      });
    };

    if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      queueDoseOffline();
      return;
    }

    try {
      const now = serverTimestamp();
      if (existingCloud) {
        await updateDoc(
          doc(db, 'medicationPlans', params.plan.id, 'doseLogs', existingCloud.id),
          {
            taken: params.taken,
            administeredAtIso,
            notes: '',
            updatedAt: now,
          }
        );
      } else {
        await setDoc(
          doc(db, 'medicationPlans', params.plan.id, 'doseLogs', deterministicLogId),
          {
            planId: params.plan.id,
            ownerId: params.plan.ownerId || user.uid,
            clinicOwnerId: params.plan.clinicOwnerId || effectiveClinicOwnerUid || user.uid,
            ...dosePayload,
            createdAt: now,
            updatedAt: now,
          }
        );
      }
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        queueDoseOffline();
        return;
      }
      throw err;
    }
  };

  const handleExportAppointmentIcs = (appt: Appointment) => {
    const result = buildBatchCalendarIcs(
      [
        {
          id: `appt-${appt.id}`,
          category: 'cita',
          petId: appt.petId,
          petName: appt.petName,
          title: `Cita veterinaria: ${appt.reason} (${appt.petName})`,
          dateStr: appt.requestedDate,
          timeStr: appt.requestedTime,
          durationMinutes: 60,
          location: appt.clinicName,
          description: [
            `Mascota: ${appt.petName} (${appt.petSpecies === 'Otro' ? 'Otra' : appt.petSpecies || 'Mascota'})`,
            `Clínica: ${appt.clinicName}`,
            `Motivo: ${appt.reason}`,
            appt.clinicNotes ? `Notas clínicas: ${appt.clinicNotes}` : '',
            appt.ownerNotes ? `Notas del tutor: ${appt.ownerNotes}` : '',
            'Generado desde Zoovio Pet.',
          ]
            .filter(Boolean)
            .join('\n'),
          status: appt.status === 'cancelada' ? 'TENTATIVE' : 'CONFIRMED',
        },
      ],
      {
        calendarName: `Cita ${appt.petName} · Zoovio Pet`,
        filenameLabel: `cita-${appt.petName}`,
      }
    );
    if (!result) return;
    const url = URL.createObjectURL(result.blob);
    triggerDownload(url, result.filename);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    setStatusMessage(
      `Cita exportada (${result.filename}) para añadir a Google Calendar o Apple Calendar.`
    );
  };

  const allSyncableCalendarEvents = useMemo(
    () =>
      collectMedicalCalendarEvents({
        pets: displayedPets.map((p) => ({
          id: p.id,
          name: p.name,
          speciesLabel: displaySpecies(p.species),
        })),
        appointments: effectiveOwnerAppointments,
        entries: allOwnerMedicalEntries,
        medicationPlans: effectiveMedPlans,
      }),
    [displayedPets, effectiveOwnerAppointments, allOwnerMedicalEntries, effectiveMedPlans]
  );

  const activePetSyncableCalendarEvents = useMemo(() => {
    if (!currentPetSummary) return [];
    return allSyncableCalendarEvents.filter((evt) => evt.petId === currentPetSummary.id);
  }, [allSyncableCalendarEvents, currentPetSummary]);

  const handleSyncAllCalendarEvents = (scope: 'all' | 'active') => {
    const targetEvents =
      scope === 'active' ? activePetSyncableCalendarEvents : allSyncableCalendarEvents;
    const result = buildBatchCalendarIcs(targetEvents, {
      calendarName:
        scope === 'active' && currentPetSummary
          ? `Zoovio Pet · ${currentPetSummary.name}`
          : 'Zoovio Pet · Eventos Médicos',
      filenameLabel:
        scope === 'active' && currentPetSummary ? currentPetSummary.name : 'eventos-medicos',
    });
    if (!result) {
      setStatusMessage('No hay eventos médicos con fecha válida para sincronizar.');
      return null;
    }
    const url = URL.createObjectURL(result.blob);
    triggerDownload(url, result.filename);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    setStatusMessage(
      `Calendario sincronizado (${result.filename} · ${result.eventCount} eventos) listo para Google Calendar y Apple Calendar.`
    );
    return { exportedCount: result.eventCount, filename: result.filename };
  };

  const syncText = !authReady
    ? 'Cargando historial…'
    : user && !isEmailVerified
    ? 'Acceso clínico restringido hasta verificar tu correo electrónico.'
    : user && !cloudPetsLoaded
    ? 'Cargando historial…'
    : user && !isOnline
    ? syncOutbox.length > 0
      ? `Sin conexión · ${syncOutbox.length} ${
          syncOutbox.length === 1 ? 'cambio pendiente' : 'cambios pendientes'
        } guardado(s) en caché local. Se sincronizarán automáticamente al volver en línea.`
      : 'Sin conexión · Mostrando copia en caché local de tu cuenta.'
    : user && isSyncingOutbox
    ? `Sincronizando ${syncOutbox.length} ${
        syncOutbox.length === 1 ? 'cambio pendiente' : 'cambios pendientes'
      } con Firestore…`
    : user && syncOutbox.length > 0
    ? `${syncOutbox.length} ${
        syncOutbox.length === 1 ? 'cambio pendiente' : 'cambios pendientes'
      } por sincronizar con Firestore.`
    : user
    ? lastSyncedAtIso
      ? 'Historial y cambios sincronizados con Firestore.'
      : 'Historial disponible · Sin cambios locales pendientes.'
    : 'Inicia sesión para sincronizar tu historial en la nube.';

  const canShareFiles =
    typeof navigator !== 'undefined' && Boolean(navigator.canShare) && Boolean(navigator.share);

  const handleSavePetBotOcrRecord = async (draft: PetBotOcrSaveDraft) => {
    if (draft.suggestedSaveType === 'consulta' && !visitClinicalPermission.allowed) {
      throw new Error(visitClinicalPermission.message);
    }
    if (draft.suggestedSaveType !== 'consulta' && !documentsClinicalPermission.allowed) {
      throw new Error(documentsClinicalPermission.message);
    }
    const targetPetId = draft.petId || currentPetSummary?.id || '';
    if (!targetPetId) {
      throw new Error('Selecciona una mascota antes de guardar.');
    }
    const cleanTitle = draft.title.trim().slice(0, FIELD_LIMITS.DOC_TITLE_MAX) || 'Documento digitalizado';
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(draft.date)
      ? draft.date
      : new Date().toISOString().slice(0, 10);
    const cleanNext = /^\d{4}-\d{2}-\d{2}$/.test(draft.nextDueDate) ? draft.nextDueDate : '';
    const cleanClinic = draft.clinic.trim().slice(0, 100);
    const parsedWeight = parseOptionalWeightKg(draft.weightKg);
    const validWeight = parsedWeight.valid && parsedWeight.value !== null ? parsedWeight.value : undefined;

    const provenanceLines = [
      draft.summary.trim(),
      draft.medicationsOrVaccines.length > 0
        ? `Elementos detectados: ${draft.medicationsOrVaccines.join(', ')}`
        : '',
      '[Digitalizado con OCR de PetBot · pendiente revisión profesional]',
    ]
      .filter(Boolean)
      .join(' · ');

    if (!isCloudMode || !user) {
      const localType: DocCategoryLabel | 'Consulta' =
        draft.suggestedSaveType === 'consulta' || draft.docCategory === 'Consulta'
          ? 'Consulta'
          : draft.docCategory;
      const nextEntry: LocalEntry = {
        id: crypto.randomUUID(),
        ...(localType === 'Consulta' ? { kind: 'visit' as const } : {}),
        title: cleanTitle,
        type: localType,
        date: cleanDate,
        clinic: cleanClinic,
        ...(validWeight ? { weightKg: validWeight } : {}),
        ...(cleanNext ? { followUp: cleanNext } : {}),
        notes: provenanceLines.slice(0, FIELD_LIMITS.RECORD_NOTES_MAX),
        ...(draft.fileDataUrl
          ? { file: { name: draft.fileName || 'documento-ocr', data: draft.fileDataUrl } }
          : {}),
      };
      const nextPets = localPets.map((p) =>
        p.id === targetPetId
          ? {
              ...p,
              weightKg: validWeight ?? p.weightKg,
              docs: [nextEntry, ...p.docs],
            }
          : p
      );
      setLocalPets(nextPets);
      saveLocalPets(nextPets);
      await appendAuditLog(
        targetPetId,
        'registro_clinico',
        cleanTitle,
        `Documento OCR digitalizado (${cleanDate}, pendiente revisión profesional).`
      );
      setStatusMessage(`Registro OCR "${cleanTitle}" guardado como pendiente de revisión profesional.`);
      return;
    }

    const ocrProvenance = {
      creatorUid: user.uid,
      sourceType: 'petbot_ocr' as const,
      verificationStatus: 'ocr_pendiente_revision' as const,
    };

    const queueOcrOffline = () => {
      if (draft.suggestedSaveType === 'consulta') {
        const recId = sanitizeDocId('rec');
        const recPayload = {
          category: 'consulta' as const,
          title: cleanTitle.slice(0, FIELD_LIMITS.RECORD_TITLE_MAX),
          date: cleanDate,
          clinicOrVet: cleanClinic,
          severityOrDose: validWeight ? formatWeightKg(validWeight) : '',
          nextDueDate: cleanNext,
          status: (cleanNext ? 'vigente' : 'completado') as RecordStatus,
          notes: provenanceLines.slice(0, FIELD_LIMITS.RECORD_NOTES_MAX),
          ...ocrProvenance,
        };
        const optimisticRec: MedicalRecord = {
          id: recId,
          petId: targetPetId,
          ownerId: user.uid,
          ...recPayload,
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        };
        setCloudDataByPet((prev) => ({
          ...prev,
          [targetPetId]: {
            docs: prev[targetPetId]?.docs || [],
            records: [optimisticRec, ...(prev[targetPetId]?.records || [])],
          },
        }));
        queueOfflineOperation({
          opId: createOfflineOperationId('ocrrec'),
          createdAtIso: new Date().toISOString(),
          kind: 'upsert_record',
          petId: targetPetId,
          recordId: recId,
          isUpdate: false,
          payload: recPayload,
        });
      } else {
        const docType: DocumentType =
          draft.docCategory === 'Vacuna'
            ? 'carne_vacunas'
            : draft.docCategory === 'Fórmula'
            ? 'formula'
            : draft.docCategory === 'Examen'
            ? 'laboratorio'
            : 'resumen_atencion';
        const docId = sanitizeDocId('doc');
        const notesWithDue = cleanNext
          ? `${NEXT_VACCINE_PREFIX}${cleanNext} ${provenanceLines}`
          : provenanceLines;
        const docPayload = {
          title: cleanTitle,
          docType,
          availability: (draft.fileDataUrl ? 'disponible' : 'pendiente_recibir') as DocumentAvailability,
          date: cleanDate,
          clinicSource: cleanClinic,
          fileName: draft.fileName.slice(0, 160),
          mimeType: (draft.mimeType || 'image/jpeg').slice(0, 80),
          fileDataUrl: draft.fileDataUrl.slice(0, FIELD_LIMITS.DOC_DATA_URL_MAX),
          notes: notesWithDue.slice(0, FIELD_LIMITS.RECORD_NOTES_MAX),
          ...ocrProvenance,
        };
        const optimisticDoc: PetDocument = {
          id: docId,
          petId: targetPetId,
          ownerId: user.uid,
          ...docPayload,
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        };
        setCloudDataByPet((prev) => ({
          ...prev,
          [targetPetId]: {
            docs: [optimisticDoc, ...(prev[targetPetId]?.docs || [])],
            records: prev[targetPetId]?.records || [],
          },
        }));
        queueOfflineOperation({
          opId: createOfflineOperationId('ocrdoc'),
          createdAtIso: new Date().toISOString(),
          kind: 'upsert_document',
          petId: targetPetId,
          documentId: docId,
          isUpdate: false,
          payload: docPayload,
        });
      }

      if (validWeight) {
        const targetPet = cloudPets.find((p) => p.id === targetPetId);
        if (targetPet && (targetPet.notes === NO_WEIGHT_MARKER || !targetPet.weightKg)) {
          const nextNotes = targetPet.notes === NO_WEIGHT_MARKER ? '' : targetPet.notes;
          setCloudPets((prev) =>
            prev.map((p) =>
              p.id === targetPetId ? { ...p, weightKg: validWeight, notes: nextNotes } : p
            )
          );
          queueOfflineOperation({
            opId: createOfflineOperationId('ocrwt'),
            createdAtIso: new Date().toISOString(),
            kind: 'update_pet_fields',
            petId: targetPetId,
            payload: { weightKg: validWeight, notes: nextNotes },
          });
        }
      }
    };

    if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      queueOcrOffline();
    } else {
      try {
        if (draft.suggestedSaveType === 'consulta') {
          const recId = sanitizeDocId('rec');
          await setDoc(doc(db, 'pets', targetPetId, 'records', recId), {
            petId: targetPetId,
            ownerId: user.uid,
            category: 'consulta',
            title: cleanTitle.slice(0, FIELD_LIMITS.RECORD_TITLE_MAX),
            date: cleanDate,
            clinicOrVet: cleanClinic,
            severityOrDose: validWeight ? formatWeightKg(validWeight) : '',
            nextDueDate: cleanNext,
            status: cleanNext ? 'vigente' : 'completado',
            notes: provenanceLines.slice(0, FIELD_LIMITS.RECORD_NOTES_MAX),
            ...ocrProvenance,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const docType: DocumentType =
            draft.docCategory === 'Vacuna'
              ? 'carne_vacunas'
              : draft.docCategory === 'Fórmula'
              ? 'formula'
              : draft.docCategory === 'Examen'
              ? 'laboratorio'
              : 'resumen_atencion';
          const docId = sanitizeDocId('doc');
          const notesWithDue = cleanNext
            ? `${NEXT_VACCINE_PREFIX}${cleanNext} ${provenanceLines}`
            : provenanceLines;
          await setDoc(doc(db, 'pets', targetPetId, 'documents', docId), {
            petId: targetPetId,
            ownerId: user.uid,
            title: cleanTitle,
            docType,
            availability: draft.fileDataUrl ? 'disponible' : 'pendiente_recibir',
            date: cleanDate,
            clinicSource: cleanClinic,
            fileName: draft.fileName.slice(0, 160),
            mimeType: (draft.mimeType || 'image/jpeg').slice(0, 80),
            fileDataUrl: draft.fileDataUrl.slice(0, FIELD_LIMITS.DOC_DATA_URL_MAX),
            notes: notesWithDue.slice(0, FIELD_LIMITS.RECORD_NOTES_MAX),
            ...ocrProvenance,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (validWeight) {
          const targetPet = cloudPets.find((p) => p.id === targetPetId);
          if (targetPet && (targetPet.notes === NO_WEIGHT_MARKER || !targetPet.weightKg)) {
            await updateDoc(doc(db, 'pets', targetPetId), {
              weightKg: validWeight,
              notes: targetPet.notes === NO_WEIGHT_MARKER ? '' : targetPet.notes,
              updatedAt: serverTimestamp(),
            });
          }
        }
      } catch (err) {
        if (isNetworkOfflineError(err)) {
          queueOcrOffline();
        } else {
          throw err;
        }
      }
    }

    await appendAuditLog(
      targetPetId,
      'registro_clinico',
      cleanTitle,
      `Documento OCR digitalizado (${cleanDate}, pendiente revisión profesional).`
    );
    setStatusMessage(`Registro OCR "${cleanTitle}" guardado como pendiente de revisión profesional.`);
  };

  const handleAnalyzeDocumentForOcrReview = async (file: File) => {
    if (!currentPetSummary) return;
    if (!documentsClinicalPermission.allowed) {
      setStatusMessage(documentsClinicalPermission.message);
      return;
    }
    setOcrReviewOpen(true);
    setOcrAnalyzing(true);
    setOcrReviewError('');
    try {
      const processed = await processUploadedFile(file);
      const token = auth.currentUser ? await auth.currentUser.getIdToken() : null;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      const resp = await fetch('/api/petbot/analyze-document', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          fileDataUrl: processed.fileDataUrl,
          mimeType: processed.mimeType,
          fileName: processed.fileName,
          language: 'es',
          petName: currentPetSummary.name,
          petSpecies: displaySpecies(currentPetSummary.species),
        }),
      });
      const payload = (await resp.json().catch(() => ({}))) as {
        extraction?: PetBotOcrExtraction;
        error?: string;
      };
      if (!resp.ok || !payload.extraction) {
        throw new Error(payload.error || 'No se pudo analizar el documento con OCR.');
      }
      const targetPetId =
        effectiveHistoryPetFilter !== 'all' ? effectiveHistoryPetFilter : currentPetSummary.id;
      setOcrReviewDraft({
        ...payload.extraction,
        petId: targetPetId,
        fileName: processed.fileName,
        mimeType: processed.mimeType,
        fileDataUrl: processed.fileDataUrl,
      });
    } catch (err) {
      setOcrReviewError(
        err instanceof Error
          ? err.message
          : 'No pudimos leer este documento automáticamente. Intenta con una imagen más nítida.'
      );
    } finally {
      setOcrAnalyzing(false);
    }
  };

  const handleConfirmOcrReviewSave = async (draft: PetBotOcrSaveDraft) => {
    if (ocrSaving) return;
    setOcrSaving(true);
    setOcrReviewError('');
    try {
      await handleSavePetBotOcrRecord(draft);
      setOcrReviewOpen(false);
      setOcrReviewDraft(null);
    } catch (err) {
      setOcrReviewError(
        err instanceof Error ? err.message : 'No se pudo guardar el registro verificado.'
      );
    } finally {
      setOcrSaving(false);
    }
  };

  const handleSavePetBotReminder = async (draft: PetBotReminderDraft) => {
    const targetPetId = draft.petId || currentPetSummary?.id || '';
    if (!targetPetId) {
      throw new Error('Selecciona una mascota para programar el recordatorio.');
    }
    const cleanTitle = draft.title.trim().slice(0, FIELD_LIMITS.RECORD_TITLE_MAX);
    const cleanClinic = draft.clinic.trim().slice(0, 100);
    const cleanNotes = [draft.notes.trim(), '[Recordatorio creado con PetBot]']
      .filter(Boolean)
      .join(' · ')
      .slice(0, FIELD_LIMITS.RECORD_NOTES_MAX);
    const targetPetMeta = displayedPets.find((p) => p.id === targetPetId);
    const petName = targetPetMeta?.name || currentPetSummary?.name || 'Mascota';
    const speciesLabel = displaySpecies(targetPetMeta?.species || currentPetSummary?.species || 'Perro');

    let savedClinicalRecord = false;
    if (!isCloudMode || !user) {
      const localType: DocCategoryLabel | 'Consulta' =
        draft.category === 'vacuna'
          ? 'Vacuna'
          : draft.category === 'medicamento'
          ? 'Fórmula'
          : draft.category === 'cita' || draft.category === 'control'
          ? 'Consulta'
          : 'Historia clínica';
      const entry: LocalEntry = {
        id: crypto.randomUUID(),
        ...(localType === 'Consulta' ? { kind: 'visit' as const } : {}),
        title: cleanTitle,
        type: localType,
        date: draft.date,
        followUp: draft.date,
        clinic: cleanClinic,
        notes: cleanNotes,
      };
      const nextPets = localPets.map((p) =>
        p.id === targetPetId ? { ...p, docs: [entry, ...p.docs] } : p
      );
      setLocalPets(nextPets);
      saveLocalPets(nextPets);
      savedClinicalRecord = true;
    } else if (documentsClinicalPermission.allowed) {
      const recId = sanitizeDocId('rec');
      const mappedCategory: RecordCategory =
        draft.category === 'vacuna'
          ? 'vacuna'
          : draft.category === 'desparasitacion'
          ? 'desparasitacion'
          : draft.category === 'medicamento'
          ? 'medicamento'
          : 'control';
      const recPayload = {
        category: mappedCategory,
        title: cleanTitle,
        date: draft.date,
        clinicOrVet: cleanClinic,
        severityOrDose: '',
        nextDueDate: draft.date,
        status: 'pendiente' as const,
        notes: cleanNotes,
      };

      const queueReminderOffline = () => {
        const optimisticRec: MedicalRecord = {
          id: recId,
          petId: targetPetId,
          ownerId: user.uid,
          ...recPayload,
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        };
        setCloudDataByPet((prev) => ({
          ...prev,
          [targetPetId]: {
            docs: prev[targetPetId]?.docs || [],
            records: [optimisticRec, ...(prev[targetPetId]?.records || [])],
          },
        }));
        queueOfflineOperation({
          opId: createOfflineOperationId('rem'),
          createdAtIso: new Date().toISOString(),
          kind: 'upsert_record',
          petId: targetPetId,
          recordId: recId,
          isUpdate: false,
          payload: recPayload,
        });
      };

      if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        queueReminderOffline();
      } else {
        try {
          await setDoc(doc(db, 'pets', targetPetId, 'records', recId), {
            petId: targetPetId,
            ownerId: user.uid,
            ...recPayload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          if (isNetworkOfflineError(err)) {
            queueReminderOffline();
          } else {
            throw err;
          }
        }
      }
      savedClinicalRecord = true;
    }

    if (draft.exportIcs || !savedClinicalRecord) {
      const icsResult = buildCalendarIcs({
        id: `petbot_${Date.now()}`,
        kind: draft.category === 'vacuna' ? 'vacuna' : 'control',
        petName,
        speciesLabel,
        eventTitle: cleanTitle,
        dateStr: draft.date,
        clinic: cleanClinic,
        notes: cleanNotes,
      });
      if (icsResult) {
        const url = URL.createObjectURL(icsResult.blob);
        triggerDownload(url, icsResult.filename);
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      }
    }

    if (savedClinicalRecord) {
      await appendAuditLog(
        targetPetId,
        'registro_clinico',
        cleanTitle,
        `Recordatorio (${draft.category}) programado para ${draft.date}.`
      );
      setStatusMessage(`Recordatorio "${cleanTitle}" guardado para ${petName}.`);
    } else {
      setStatusMessage(
        `Recordatorio de calendario (.ics) "${cleanTitle}" descargado para ${petName}.`
      );
    }
  };

  // ==========================================================
  // Zoovio Health Longitudinal Core, Grants, Addenda & Interoperability
  // ==========================================================

  const effectiveOwnerHealthGrants = useMemo(
    () => (isCloudMode ? cloudHealthGrants : localHealthGrants),
    [isCloudMode, cloudHealthGrants, localHealthGrants]
  );

  const effectiveOwnerHealthRequests = useMemo(
    () => (isCloudMode ? cloudHealthRequests : localHealthRequests),
    [isCloudMode, cloudHealthRequests, localHealthRequests]
  );

  const effectiveOwnerHealthAuditLogs = useMemo(
    () => (isCloudMode ? cloudHealthAuditLogs : localHealthAuditLogs),
    [isCloudMode, cloudHealthAuditLogs, localHealthAuditLogs]
  );

  const effectiveVetAccessRequests = useMemo(
    () => (isCloudMode ? vetHealthRequests : localHealthRequests),
    [isCloudMode, vetHealthRequests, localHealthRequests]
  );

  const effectiveOwnerAdherenceLogs = useMemo(
    () =>
      isCloudMode
        ? Object.values(cloudOwnerAdherenceLogsByPlan).flat()
        : localOwnerAdherenceLogs,
    [isCloudMode, cloudOwnerAdherenceLogsByPlan, localOwnerAdherenceLogs]
  );

  const effectiveVetAdherenceLogs = useMemo(() => {
    if (!isCloudMode) return localOwnerAdherenceLogs;
    const byId = new Map<string, OwnerMedicationAdherenceLog>();
    for (const list of Object.values(vetOwnerAdherenceLogsByPlan)) {
      for (const item of list) byId.set(item.id, item);
    }
    for (const list of Object.values(cloudOwnerAdherenceLogsByPlan)) {
      for (const item of list) {
        if (!byId.has(item.id)) byId.set(item.id, item);
      }
    }
    return Array.from(byId.values());
  }, [isCloudMode, localOwnerAdherenceLogs, vetOwnerAdherenceLogsByPlan, cloudOwnerAdherenceLogsByPlan]);

  const effectiveVetOps = useMemo(
    () => (isCloudMode ? cloudVetOps : localVetOps),
    [isCloudMode, cloudVetOps, localVetOps]
  );

  const effectiveVetScheduleBlocks = useMemo<ScheduleBlockEntry[]>(() => {
    const out: ScheduleBlockEntry[] = [];
    for (const op of effectiveVetOps) {
      if (op.opType !== 'schedule_block') continue;
      try {
        out.push(JSON.parse(op.payloadJson) as ScheduleBlockEntry);
      } catch {
        // ignore malformed block payload
      }
    }
    return out;
  }, [effectiveVetOps]);

  const vetPassportsByPetId = useMemo<Record<string, PetPassport>>(() => {
    if (!isCloudMode) return localPassports;
    return {
      ...grantedCloudPassports,
      ...cloudPassports,
    };
  }, [isCloudMode, localPassports, grantedCloudPassports, cloudPassports]);

  const vetCombinedAuditLogs = useMemo<HealthAuditEvent[]>(() => {
    const combined = isCloudMode ? [...cloudHealthAuditLogs, ...localHealthAuditLogs] : localHealthAuditLogs;
    const byId = new Map<string, HealthAuditEvent>();
    for (const evt of combined) {
      if (!byId.has(evt.id)) byId.set(evt.id, evt);
    }
    return Array.from(byId.values()).sort((a, b) =>
      (b.createdAtIso || '').localeCompare(a.createdAtIso || '')
    );
  }, [isCloudMode, cloudHealthAuditLogs, localHealthAuditLogs]);

  const activePetAsPetObj = useMemo<Pet | null>(() => {
    if (!currentPetSummary) return null;
    if (isCloudMode && activeCloudPet) return activeCloudPet;
    const nowTs = Timestamp.now();
    return {
      id: activeLocalPet.id,
      ownerId: 'guest',
      name: activeLocalPet.name,
      species: activeLocalPet.species,
      breed: activeLocalPet.breed || 'No especificada',
      birthDate: activeLocalPet.birth || 'Sin fecha',
      weightKg: activeLocalPet.weightKg || 0,
      sex: activeLocalPet.sex || 'Hembra',
      microchip: activeLocalPet.microchip || '',
      neutered: Boolean(activeLocalPet.neutered),
      photoUrl: activeLocalPet.photoUrl || '',
      emergencyContact: '',
      notes: activeLocalPet.notes || '',
      createdAt: nowTs,
      updatedAt: nowTs,
    };
  }, [currentPetSummary, isCloudMode, activeCloudPet, activeLocalPet]);

  const activeLocalStructuredData = useMemo(() => {
    if (isCloudMode) return { records: [] as MedicalRecord[], docs: [] as PetDocument[] };
    const nowTs = Timestamp.now();
    const recs: MedicalRecord[] = [];
    const docsList: PetDocument[] = [];
    for (const d of activeLocalPet.docs) {
      if (d.kind === 'visit' || d.type === 'Consulta') {
        recs.push({
          id: d.id,
          petId: activeLocalPet.id,
          ownerId: 'guest',
          category: 'consulta',
          title: d.title,
          date: d.date,
          clinicOrVet: d.clinic,
          severityOrDose: typeof d.weightKg === 'number' ? formatWeightKg(d.weightKg) : '',
          nextDueDate: d.followUp || '',
          status: 'completado',
          notes: d.sample ? '__sample__' : d.notes || '',
          verificationStatus: d.sample ? 'ejemplo_prueba' : 'aportado_propietario',
          createdAt: nowTs,
          updatedAt: nowTs,
        });
      } else {
        docsList.push({
          id: d.id,
          petId: activeLocalPet.id,
          ownerId: 'guest',
          title: d.title,
          docType: LABEL_TO_DOCTYPE[d.type as DocCategoryLabel] || 'otro',
          availability: d.file ? 'disponible' : 'pendiente_recibir',
          date: d.date,
          clinicSource: d.clinic,
          fileName: d.file?.name || '',
          mimeType: '',
          fileDataUrl: d.file?.data || '',
          notes: d.sample
            ? '__sample__'
            : d.followUp && d.type === 'Vacuna'
            ? `${NEXT_VACCINE_PREFIX}${d.followUp} ${d.notes || ''}`.trim()
            : d.notes || '',
          verificationStatus: d.sample
            ? 'ejemplo_prueba'
            : d.file
            ? 'documento_importado'
            : 'pendiente_confirmacion',
          createdAt: nowTs,
          updatedAt: nowTs,
        });
      }
    }
    return { records: recs, docs: docsList };
  }, [isCloudMode, activeLocalPet]);

  const activePetRecordsResolved = useMemo(
    () => (isCloudMode ? records : activeLocalStructuredData.records),
    [isCloudMode, records, activeLocalStructuredData.records]
  );

  const activePetDocumentsResolved = useMemo(
    () => (isCloudMode ? documents : activeLocalStructuredData.docs),
    [isCloudMode, documents, activeLocalStructuredData.docs]
  );

  const activeZoovioHealthProfile = useMemo<ZoovioHealthProfile | null>(() => {
    if (!activePetAsPetObj) return null;
    const allPetsForCollision = isCloudMode
      ? cloudPets.map((p) => ({
          id: p.id,
          name: p.name,
          microchip: p.microchip,
          passportCode: cloudPassports[p.id]?.passportCode,
        }))
      : localPets.map((p) => ({
          id: p.id,
          name: p.name,
          microchip: p.microchip,
          passportCode: localPassports[p.id]?.passportCode,
        }));

    return buildLongitudinalHealthProfile({
      pet: activePetAsPetObj,
      passport: activePassport,
      records: activePetRecordsResolved,
      documents: activePetDocumentsResolved,
      medicationPlans: effectiveMedPlans,
      doseLogs: effectiveDoseLogs,
      ownerAdherenceLogs: effectiveOwnerAdherenceLogs,
      addenda: Object.values(mergedAddendaByRecordId).flat(),
      appointments: effectiveOwnerAppointments,
      grants: effectiveOwnerHealthGrants,
      accessRequests: effectiveOwnerHealthRequests,
      auditEvents: effectiveOwnerHealthAuditLogs,
      allPetsForCollisionCheck: allPetsForCollision,
    });
  }, [
    activePetAsPetObj,
    isCloudMode,
    cloudPets,
    cloudPassports,
    localPets,
    localPassports,
    activePassport,
    activePetRecordsResolved,
    activePetDocumentsResolved,
    effectiveMedPlans,
    effectiveDoseLogs,
    effectiveOwnerAdherenceLogs,
    mergedAddendaByRecordId,
    effectiveOwnerAppointments,
    effectiveOwnerHealthGrants,
    effectiveOwnerHealthRequests,
    effectiveOwnerHealthAuditLogs,
  ]);

  const ocrDuplicateMatches = useMemo<DuplicateClinicalMatch[]>(() => {
    if (!ocrReviewDraft) return [];
    const targetId = ocrReviewDraft.petId || currentPetSummary?.id || '';
    const candidateEntries = targetId
      ? allOwnerMedicalEntries.filter((e) => e.petId === targetId)
      : allEntries;
    return detectDuplicateClinicalImport(
      {
        title: ocrReviewDraft.title,
        date: ocrReviewDraft.date,
        fileName: ocrReviewDraft.fileName,
      },
      candidateEntries.map((e) => ({
        id: e.id,
        title: e.title,
        date: e.date,
        fileName: e.fileName,
        typeLabel: e.typeLabel,
        sample: e.sample,
      }))
    );
  }, [ocrReviewDraft, currentPetSummary?.id, allOwnerMedicalEntries, allEntries]);

  const appendHealthAuditEvent = async (params: {
    petId: string;
    ownerId?: string;
    actorRole: HealthAuditEvent['actorRole'];
    action: AuditActionType;
    targetType: HealthAuditEvent['targetType'];
    targetId: string;
    summary: string;
  }) => {
    const nowIso = new Date().toISOString();
    const actorName = (
      (portalMode === 'vet' ? activeVetClinic?.name : '') ||
      user?.displayName ||
      activePassport?.ownerDisplayName ||
      'Usuario Zoovio Pet'
    ).slice(0, 80);
    const id = sanitizeDocId('hlog');
    const eventOwnerId = params.ownerId || user?.uid || 'guest';

    if (!isCloudMode || !user) {
      const localEvt: HealthAuditEvent = {
        id,
        petId: params.petId,
        ownerId: eventOwnerId,
        actorUid: 'guest',
        actorName,
        actorRole: params.actorRole,
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId.slice(0, 128),
        summary: params.summary.slice(0, 240),
        createdAtIso: nowIso,
      };
      const next = [localEvt, ...localHealthAuditLogs].slice(0, 120);
      setLocalHealthAuditLogs(next);
      saveStoredJsonArray(ZOOVIO_HEALTH_AUDIT_KEY, next);
      return;
    }

    try {
      await setDoc(doc(db, 'healthAuditLogs', id), {
        petId: params.petId,
        ownerId: eventOwnerId,
        actorUid: user.uid,
        actorName,
        actorRole: params.actorRole,
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId.slice(0, 128),
        summary: params.summary.slice(0, 240),
        createdAtIso: nowIso,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Do not interrupt primary clinical flow if offline or non-critical audit write fails
    }
  };

  const handleSaveVetOp = async (input: VetOpUpsertInput): Promise<ClinicVetOp | null> => {
    const nowIso = new Date().toISOString();
    const currentClinic = activeVetClinic;
    const clinicOwnerId = currentClinic?.ownerId || effectiveClinicOwnerUid || user?.uid || 'guest';
    const clinicId = currentClinic?.id || 'pilot_clinic';
    const isLabOrder = input.opType === 'lab_order' && typeof input.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(input.id);
    const labWrite = isLabOrder ? resolveLabOrderWrite(input.id!, effectiveVetOps, {
      clinicId, clinicOwnerId, petId: input.petId, branchId: input.branchId,
    }) : null;
    const opId = labWrite?.id || sanitizeDocId(input.id || `vop_${input.opType}`);
    const existingOp = labWrite ? labWrite.existing : effectiveVetOps.find(o => o.id === opId);
    if (labWrite ? !labWrite.allowed : existingOp && input.immutable) {
      setStatusMessage('Este registro médico-legal es inmutable o corresponde a otro paciente.');
      return null;
    }
    const actorName = (
      currentClinic?.vetName ||
      currentClinic?.name ||
      user?.displayName ||
      'Establecimiento Zoovio Vet'
    ).slice(0, 80);
    const payloadJson = JSON.stringify(input.payload ?? {}).slice(0, 15950);

    const nextOp: ClinicVetOp = {
      id: opId,
      clinicOwnerId,
      clinicId,
      branchId: input.branchId || existingOp?.branchId || 'main',
      petId: input.petId || existingOp?.petId || '',
      ownerId: input.ownerId || existingOp?.ownerId || clinicOwnerId,
      ...(input.parentOpId ? { parentOpId: input.parentOpId } : {}),
      opType: input.opType,
      opDate: input.opDate.slice(0, 20),
      title: input.title.trim().slice(0, 140),
      status: input.status.trim().slice(0, 60),
      actorUid: user?.uid || 'guest',
      actorName,
      payloadJson,
      createdAtIso: existingOp?.createdAtIso || nowIso,
      updatedAtIso: nowIso,
    };

    if (!isCloudMode || !user || !currentClinic?.id) {
      const nextList = existingOp
        ? localVetOps.map((o) => (o.id === opId ? nextOp : o))
        : [nextOp, ...localVetOps];
      setLocalVetOps(nextList);
      saveStoredJsonArray(ZOOVIO_VET_OPS_KEY, nextList);
      return nextOp;
    }

    const opRef = doc(db, 'clinicVetOps', opId);
    if (input.idempotencyLock) {
      const lockRef = doc(db, 'vetIdempotencyLocks', input.idempotencyLock.lockKey);
      const lockSpec = input.idempotencyLock;
      await runTransaction(db, async (tx) => {
        const lockSnap = await tx.get(lockRef);
        const existingSnap = await tx.get(opRef);
        if (lockSnap.exists()) {
          throw new Error('Operación clínica crítica ya ejecutada previamente (lock de idempotencia).');
        }
        tx.set(lockRef, {
          clinicId: currentClinic.id,
          clinicOwnerId,
          operationType: lockSpec.operationType,
          targetId: lockSpec.targetId,
          createdByUid: user.uid,
          createdAtIso: nowIso,
          createdAt: serverTimestamp(),
        });
        if (existingSnap.exists()) {
          tx.update(opRef, {
            branchId: nextOp.branchId || '',
            petId: nextOp.petId || '',
            ownerId: nextOp.ownerId || '',
            ...(nextOp.parentOpId ? { parentOpId: nextOp.parentOpId } : {}),
            opDate: nextOp.opDate,
            title: nextOp.title,
            status: nextOp.status,
            actorUid: user.uid,
            actorName,
            payloadJson,
            updatedAtIso: nowIso,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(opRef, {
            clinicOwnerId,
            clinicId: currentClinic.id,
            branchId: nextOp.branchId || '',
            petId: nextOp.petId || '',
            ownerId: nextOp.ownerId || clinicOwnerId,
            ...(nextOp.parentOpId ? { parentOpId: nextOp.parentOpId } : {}),
            opType: nextOp.opType,
            opDate: nextOp.opDate,
            title: nextOp.title,
            status: nextOp.status,
            actorUid: user.uid,
            actorName,
            payloadJson,
            createdAtIso: nowIso,
            updatedAtIso: nowIso,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      });
      return nextOp;
    }

    if (existingOp) {
      await updateDoc(opRef, {
        branchId: nextOp.branchId || '',
        petId: nextOp.petId || '',
        ownerId: nextOp.ownerId || '',
        ...(nextOp.parentOpId ? { parentOpId: nextOp.parentOpId } : {}),
        opDate: nextOp.opDate,
        title: nextOp.title,
        status: nextOp.status,
        actorUid: user.uid,
        actorName,
        payloadJson,
        updatedAtIso: nowIso,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(opRef, {
        clinicOwnerId,
        clinicId: currentClinic.id,
        branchId: nextOp.branchId || '',
        petId: nextOp.petId || '',
        ownerId: nextOp.ownerId || clinicOwnerId,
        ...(nextOp.parentOpId ? { parentOpId: nextOp.parentOpId } : {}),
        opType: nextOp.opType,
        opDate: nextOp.opDate,
        title: nextOp.title,
        status: nextOp.status,
        actorUid: user.uid,
        actorName,
        payloadJson,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return nextOp;
  };

  const handleDeleteVetOp = async (opId: string) => {
    const existingOp = effectiveVetOps.find((o) => o.id === opId);
    if (
      existingOp &&
      (existingOp.opType === 'kardex_admin' ||
        existingOp.opType === 'consent' ||
        existingOp.opType === 'certificate')
    ) {
      setStatusMessage('Registro médico-legal protegido: no puede eliminarse.');
      return;
    }
    if (!isCloudMode || !user) {
      const next = localVetOps.filter((o) => o.id !== opId);
      setLocalVetOps(next);
      saveStoredJsonArray(ZOOVIO_VET_OPS_KEY, next);
      return;
    }
    await deleteDoc(doc(db, 'clinicVetOps', opId));
  };

  const handleRecordKardexAdmin = async (params: {
    hospCase: HospitalizationCase;
    orderId: string;
    doseDate: string;
    scheduledSlot: string;
    shift: 'manana' | 'tarde' | 'noche';
    notes: string;
  }) => {
    const localValidation = validateKardexAdministration(
      params.hospCase,
      params.orderId,
      params.doseDate,
      params.scheduledSlot
    );
    if (!localValidation.allowed) {
      setStatusMessage(localValidation.reason);
      return;
    }
    const order = params.hospCase.orders.find((o) => o.id === params.orderId);
    if (!order) return;

    const nowIso = new Date().toISOString();
    const slotToken = params.scheduledSlot.replace(/[^a-zA-Z0-9]/g, '');
    const adminId = sanitizeDocId(
      `kadm_${params.hospCase.id.slice(-14)}_${params.orderId.slice(-10)}_${params.doseDate}_${slotToken}`
    ).slice(0, 96);
    const currentClinic = activeVetClinic;
    const clinicOwnerId = currentClinic?.ownerId || effectiveClinicOwnerUid || user?.uid || 'guest';
    const actorName = (
      currentClinic?.vetName ||
      currentClinic?.name ||
      user?.displayName ||
      'Equipo de enfermería veterinaria'
    ).slice(0, 80);

    const adminLog: KardexAdministrationLog = {
      id: adminId,
      hospitalizationId: params.hospCase.id,
      orderId: params.orderId,
      doseDate: params.doseDate,
      scheduledSlot: params.scheduledSlot,
      shift: params.shift,
      administeredAtIso: nowIso,
      administeredByUid: user?.uid || 'guest',
      administeredByName: actorName,
      notes: params.notes.trim().slice(0, 200),
    };

    const existingHospOp = effectiveVetOps.find((o) => o.id === params.hospCase.id);
    if (!isCloudMode || !user || !currentClinic?.id || !isOnline) {
      const updatedHosp: HospitalizationCase = {
        ...params.hospCase,
        administrations: [...params.hospCase.administrations, adminLog],
      };
      await handleSaveVetOp({
        id: params.hospCase.id,
        opType: 'hospitalization',
        opDate: params.hospCase.admissionDate,
        title: `Hosp ${params.hospCase.petName}: ${params.hospCase.wardOrCage}`,
        status: updatedHosp.status,
        branchId: updatedHosp.branchId,
        petId: updatedHosp.petId,
        ownerId: existingHospOp?.ownerId || clinicOwnerId,
        payload: updatedHosp,
      });
      await handleSaveVetOp({
        id: adminId,
        opType: 'kardex_admin',
        parentOpId: params.hospCase.id,
        opDate: params.doseDate,
        title: `Kardex: ${order.medicationOrCare} (${params.scheduledSlot})`,
        status: 'administrado',
        branchId: updatedHosp.branchId,
        petId: updatedHosp.petId,
        ownerId: existingHospOp?.ownerId || clinicOwnerId,
        payload: adminLog,
        immutable: true,
      });
    } else {
      const hospRef = doc(db, 'clinicVetOps', params.hospCase.id);
      const adminRef = doc(db, 'clinicVetOps', adminId);
      const lockKey = buildIdempotencyLockId('kardex_admin', [
        params.hospCase.id,
        params.orderId,
        params.doseDate,
        slotToken,
      ]);
      const lockRef = doc(db, 'vetIdempotencyLocks', lockKey);
      await runTransaction(db, async (tx) => {
        const hospSnap = await tx.get(hospRef);
        const adminSnap = await tx.get(adminRef);
        const lockSnap = await tx.get(lockRef);
        if (!hospSnap.exists()) {
          throw new Error('Caso de hospitalización no encontrado.');
        }
        if (adminSnap.exists() || lockSnap.exists()) {
          throw new Error('Dosis duplicada bloqueada en Kardex (transacción).');
        }
        const hospData = hospSnap.data() as ClinicVetOp;
        const freshHosp = JSON.parse(hospData.payloadJson) as HospitalizationCase;
        const txGuard = validateKardexAdministration(
          freshHosp,
          params.orderId,
          params.doseDate,
          params.scheduledSlot
        );
        if (!txGuard.allowed) {
          throw new Error(txGuard.reason);
        }
        const updatedHosp: HospitalizationCase = {
          ...freshHosp,
          administrations: [...freshHosp.administrations, adminLog],
        };
        tx.set(lockRef, {
          clinicId: currentClinic.id,
          clinicOwnerId,
          operationType: 'kardex_admin',
          targetId: params.hospCase.id,
          createdByUid: user.uid,
          createdAtIso: nowIso,
          createdAt: serverTimestamp(),
        });
        tx.set(adminRef, {
          clinicOwnerId,
          clinicId: currentClinic.id,
          branchId: updatedHosp.branchId || '',
          petId: updatedHosp.petId,
          ownerId: hospData.ownerId || clinicOwnerId,
          parentOpId: params.hospCase.id,
          opType: 'kardex_admin',
          opDate: params.doseDate,
          title: `Kardex: ${order.medicationOrCare} (${params.scheduledSlot})`.slice(0, 140),
          status: 'administrado',
          actorUid: user.uid,
          actorName,
          payloadJson: JSON.stringify(adminLog).slice(0, 15950),
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tx.update(hospRef, {
          actorUid: user.uid,
          actorName,
          payloadJson: JSON.stringify(updatedHosp).slice(0, 15950),
          updatedAtIso: nowIso,
          updatedAt: serverTimestamp(),
        });
      });
    }

    await appendHealthAuditEvent({
      petId: params.hospCase.petId,
      ownerId: existingHospOp?.ownerId || clinicOwnerId,
      actorRole: 'vet',
      action: 'administrar_kardex_vet',
      targetType: 'vet_op',
      targetId: adminId,
      summary: `Kardex administrado: ${order.medicationOrCare} (${params.scheduledSlot}) para ${params.hospCase.petName}.`,
    });
    setStatusMessage(
      `Dosis de ${order.medicationOrCare} (${params.scheduledSlot}) registrada en Kardex inmutable.`
    );
  };

  const handleOpenAddendumModalForTimelineEvent = (ev: TimelineEvent) => {
    const allRecs = isCloudMode
      ? Object.values(vetCombinedDataByPet).flatMap((b) => b.records)
      : activeLocalStructuredData.records;
    const rec = allRecs.find((r) => r.id === ev.sourceId);
    if (!rec) {
      setStatusMessage(
        'Solo los eventos clínicos estructurados admiten adendas. Usa el registro clínico correspondiente.'
      );
      return;
    }
    const canonical = normalizeVerificationStatus({
      explicitStatus: rec.verificationStatus,
      notes: rec.notes,
      addendaCount: addendaCountByRecordId[rec.id] ?? rec.addendaCount,
    });
    setAddendumTarget({
      id: rec.id,
      petId: rec.petId,
      ownerId: rec.ownerId,
      title: rec.title,
      date: rec.date,
      category: rec.category,
      severityOrDose: rec.severityOrDose,
      nextDueDate: rec.nextDueDate,
      status: rec.status,
      notes: rec.notes,
      clinicOrVet: rec.clinicOrVet,
      verificationLabel: CANONICAL_VERIFICATION_META[canonical].label,
    });
  };

  const handleSubmitClinicalAddendum = async (params: {
    target: AddendumTargetRecord;
    correctionReason: string;
    newSnapshot: ClinicalAddendum['newSnapshot'];
  }) => {
    if (!visitClinicalPermission.allowed) {
      throw new Error(visitClinicalPermission.message);
    }
    const nowIso = new Date().toISOString();
    const currentClinic = activeVetClinic;
    const clinicOwnerId = currentClinic?.ownerId || effectiveClinicOwnerUid || user?.uid || 'guest';
    const clinicName = (currentClinic?.name || user?.displayName || 'Clínica Veterinaria').slice(0, 100);
    const profName = (currentClinic?.vetName || user?.displayName || '').slice(0, 100);
    const addendumId = sanitizeDocId('add');
    const prevList = mergedAddendaByRecordId[params.target.id] || [];
    const parentVersionId = prevList[0]?.id || params.target.id;

    const previousSnapshot = {
      title: params.target.title,
      date: params.target.date,
      category: params.target.category,
      severityOrDose: params.target.severityOrDose,
      nextDueDate: params.target.nextDueDate,
      status: params.target.status,
      notes: params.target.notes,
    };

    if (!isCloudMode || !user) {
      const localAdd: ClinicalAddendum = {
        id: addendumId,
        petId: params.target.petId,
        recordId: params.target.id,
        ownerId: params.target.ownerId || 'guest',
        clinicId: currentClinic?.id || 'local_clinic',
        clinicOwnerId: 'guest',
        clinicName,
        professionalName: profName,
        authorUid: 'guest',
        correctionReason: params.correctionReason.slice(0, 400),
        previousSnapshot,
        newSnapshot: params.newSnapshot,
        parentVersionId,
        createdAtIso: nowIso,
      };
      const next = [localAdd, ...localClinicalAddenda];
      setLocalClinicalAddenda(next);
      saveStoredJsonArray(ZOOVIO_CLINICAL_ADDENDA_KEY, next);
      await appendHealthAuditEvent({
        petId: params.target.petId,
        ownerId: 'guest',
        actorRole: 'vet',
        action: 'agregar_adenda',
        targetType: 'record',
        targetId: params.target.id,
        summary: `Adenda clínica emitida por ${clinicName}.`,
      });
      setStatusMessage('Adenda clínica registrada sin sobrescribir el antecedente original.');
      return;
    }

    const addendumPayload = {
      petId: params.target.petId,
      recordId: params.target.id,
      ownerId: params.target.ownerId,
      clinicId: (currentClinic?.id || '').slice(0, 128),
      clinicOwnerId,
      clinicName,
      professionalName: profName,
      authorUid: user.uid,
      correctionReason: params.correctionReason.slice(0, 400),
      previousSnapshot,
      newSnapshot: params.newSnapshot,
      parentVersionId,
      createdAtIso: nowIso,
    };

    const existingRec = vetCombinedDataByPet[params.target.petId]?.records.find(
      (r) => r.id === params.target.id
    );
    const nextAddendaCount = Math.max(prevList.length, existingRec?.addendaCount || 0) + 1;

    const batch = writeBatch(db);
    batch.set(
      doc(db, 'pets', params.target.petId, 'records', params.target.id, 'addenda', addendumId),
      {
        ...addendumPayload,
        createdAt: serverTimestamp(),
      }
    );
    batch.update(doc(db, 'pets', params.target.petId, 'records', params.target.id), {
      verificationStatus: 'corregido_adenda',
      addendaCount: nextAddendaCount,
      latestAddendumId: addendumId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    await appendHealthAuditEvent({
      petId: params.target.petId,
      ownerId: params.target.ownerId,
      actorRole: 'vet',
      action: 'agregar_adenda',
      targetType: 'record',
      targetId: params.target.id,
      summary: `Adenda clínica #${nextAddendaCount} emitida por ${clinicName}.`,
    });
    setStatusMessage('Adenda clínica guardada e historial versionado actualizado.');
  };

  const handleVerifyPendingRecord = async (ev: TimelineEvent) => {
    if (!visitClinicalPermission.allowed) {
      setStatusMessage(visitClinicalPermission.message);
      return;
    }
    const allRecs = isCloudMode
      ? Object.values(vetCombinedDataByPet).flatMap((b) => b.records)
      : activeLocalStructuredData.records;
    const rec = allRecs.find((r) => r.id === ev.sourceId);
    if (!rec) {
      setStatusMessage('Solo los registros clínicos estructurados pueden validarse directamente.');
      return;
    }
    const nowIso = new Date().toISOString();
    if (!isCloudMode || !user) {
      await appendHealthAuditEvent({
        petId: rec.petId,
        ownerId: 'guest',
        actorRole: 'vet',
        action: 'verificar_registro',
        targetType: 'record',
        targetId: rec.id,
        summary: `Registro "${rec.title}" validado localmente.`,
      });
      setStatusMessage(`Registro "${rec.title}" marcado como verificado.`);
      return;
    }

    await updateDoc(doc(db, 'pets', rec.petId, 'records', rec.id), {
      verificationStatus: 'registro_clinico_verificado',
      verifiedByUid: user.uid,
      verifiedAtIso: nowIso,
      updatedAt: serverTimestamp(),
    });

    await appendHealthAuditEvent({
      petId: rec.petId,
      ownerId: rec.ownerId,
      actorRole: 'vet',
      action: 'verificar_registro',
      targetType: 'record',
      targetId: rec.id,
      summary: `Registro clínico "${rec.title}" verificado por establecimiento veterinario.`,
    });
    setStatusMessage(`Registro "${rec.title}" validado como registro clínico verificado.`);
  };

  const handleSaveHealthGrant = async (params: {
    clinic: Clinic;
    scope: HealthGrantScope;
    allowedCategories: HealthAccessCategory[];
    durationDays: number;
    purpose: string;
  }) => {
    const release = criticalWrites.tryAcquire('health-grant');
    if (!release) throw new Error('Hay una autorización en curso. Espera a que finalice.');
    try {
    if (!currentPetSummary) return;
    if (!validGrantInput(params)) throw new Error('Revisa las categorías, el motivo y la duración de la autorización.');
    if (isCloudMode && (!user || !isOnline || auth.currentUser?.uid !== user.uid ||
        !cloudPets.some(p => p.id === currentPetSummary.id) || !safeLookupId(params.clinic.id) ||
        !safeLookupId(params.clinic.ownerId) || !safeLookupId(`${currentPetSummary.id}_${params.clinic.ownerId}`))) {
      throw new Error('Verifica tu conexión y la autorización del expediente antes de compartir.');
    }
    const now = new Date();
    const nowIso = now.toISOString();
    const expiresDate = new Date(now.getTime() + params.durationDays * 86_400_000);
    const expiresAtIso = expiresDate.toISOString();
    const grantId = `${currentPetSummary.id}_${params.clinic.ownerId}`;
    const ownerName = (
      activePassport?.ownerDisplayName ||
      user?.displayName ||
      'Propietario Zoovio'
    ).slice(0, 80);

    if (!isCloudMode || !user) {
      const localGrant: HealthAccessGrant = {
        id: grantId,
        petId: currentPetSummary.id,
        petName: currentPetSummary.name.slice(0, 60),
        ownerId: 'guest',
        ownerName,
        granteeClinicId: params.clinic.id,
        granteeClinicName: params.clinic.name.slice(0, 100),
        granteeClinicOwnerUid: params.clinic.ownerId || 'guest_clinic',
        scope: params.scope,
        allowedCategories: params.allowedCategories,
        status: 'active',
        purpose: params.purpose.slice(0, 240),
        expiresAtIso,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      const next = [localGrant, ...localHealthGrants.filter((g) => g.id !== grantId)];
      setLocalHealthGrants(next);
      saveStoredJsonArray(ZOOVIO_HEALTH_GRANTS_KEY, next);
      await appendHealthAuditEvent({
        petId: currentPetSummary.id,
        ownerId: 'guest',
        actorRole: 'owner',
        action: 'otorgar_acceso_clinica',
        targetType: 'grant',
        targetId: grantId,
        summary: `Acceso otorgado a ${params.clinic.name} (${params.scope}).`,
      });
      setStatusMessage(`Autorización otorgada a ${params.clinic.name} por ${params.durationDays} días.`);
      return;
    }

    const existingGrant = cloudHealthGrants.find((g) => g.id === grantId);
    if (existingGrant && existingGrant.granteeClinicId !== params.clinic.id) throw new Error('La autorización corresponde a otra clínica. Revisa la clínica seleccionada.');
    const expiresTs = Timestamp.fromDate(expiresDate);

    if (existingGrant) {
      await updateDoc(doc(db, 'healthAccessGrants', grantId), {
        scope: params.scope,
        allowedCategories: params.allowedCategories,
        status: 'active',
        purpose: params.purpose.slice(0, 240),
        expiresAtIso,
        expiresAt: expiresTs,
        revokedAtIso: '',
        revokedReason: '',
        updatedAtIso: nowIso,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'healthAccessGrants', grantId), {
        petId: currentPetSummary.id,
        petName: currentPetSummary.name.slice(0, 60),
        ownerId: user.uid,
        ownerName,
        granteeClinicId: params.clinic.id,
        granteeClinicName: params.clinic.name.slice(0, 100),
        granteeClinicOwnerUid: params.clinic.ownerId,
        scope: params.scope,
        allowedCategories: params.allowedCategories,
        status: 'active',
        purpose: params.purpose.slice(0, 240),
        expiresAtIso,
        expiresAt: expiresTs,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (auth.currentUser?.uid !== user.uid) return;
    await appendHealthAuditEvent({
      petId: currentPetSummary.id,
      ownerId: user.uid,
      actorRole: 'owner',
      action: 'otorgar_acceso_clinica',
      targetType: 'grant',
      targetId: grantId,
      summary: `Autorización temporal (${params.scope}, ${params.durationDays}d) otorgada a ${params.clinic.name}.`,
    });
    setStatusMessage(`Autorización otorgada a ${params.clinic.name}.`);
    } finally { release(); }
  };

  const handleRevokeGrant = async (grant: HealthAccessGrant) => {
    const release = criticalWrites.tryAcquire('health-grant');
    if (!release) return;
    try {
    const nowIso = new Date().toISOString();
    if (!isCloudMode || !user) {
      const next = localHealthGrants.map((g) =>
        g.id === grant.id
          ? {
              ...g,
              status: 'revoked' as const,
              revokedAtIso: nowIso,
              revokedReason: 'Revocado por el propietario',
              updatedAtIso: nowIso,
            }
          : g
      );
      setLocalHealthGrants(next);
      saveStoredJsonArray(ZOOVIO_HEALTH_GRANTS_KEY, next);
      await appendHealthAuditEvent({
        petId: grant.petId,
        ownerId: 'guest',
        actorRole: 'owner',
        action: 'revocar_acceso_clinica',
        targetType: 'grant',
        targetId: grant.id,
        summary: `Acceso revocado para ${grant.granteeClinicName}.`,
      });
      setStatusMessage(`Acceso de ${grant.granteeClinicName} revocado.`);
      return;
    }

    if (!isOnline || auth.currentUser?.uid !== user.uid || grant.ownerId !== user.uid || !safeLookupId(grant.id)) {
      setStatusMessage('Conéctate con la cuenta propietaria para confirmar la revocación.');
      return;
    }
    const auditId = sanitizeDocId('hlog');
    const changed = await runTransaction(db, async tx => {
      const ref = doc(db, 'healthAccessGrants', grant.id);
      const current = await tx.get(ref);
      if (auth.currentUser?.uid !== user.uid || !current.exists() ||
          current.data().ownerId !== user.uid || current.data().petId !== grant.petId) {
        throw new Error('La autorización ya no corresponde a esta cuenta.');
      }
      if (current.data().status === 'revoked') return false;
      tx.update(ref, { status: 'revoked', revokedAtIso: nowIso, revokedReason: 'Revocado por el propietario', updatedAtIso: nowIso, updatedAt: serverTimestamp() });
      tx.set(doc(db, 'healthAuditLogs', auditId), {
        petId: grant.petId, ownerId: user.uid, actorUid: user.uid,
        actorName: (user.displayName || 'Propietario Zoovio').slice(0, 80),
        actorRole: 'owner', action: 'revocar_acceso_clinica', targetType: 'grant',
        targetId: grant.id, summary: 'Acceso clínico revocado por el propietario.',
        createdAtIso: nowIso, createdAt: serverTimestamp(),
      });
      return true;
    });
    if (!changed) { if (auth.currentUser?.uid === user.uid) setStatusMessage('El acceso ya estaba revocado.'); return; }

    if (auth.currentUser?.uid !== user.uid) return;
    setStatusMessage(`Acceso de ${grant.granteeClinicName} revocado.`);
    } finally { release(); }
  };

  const handleInviteClinicMember = async (draft: {
    invitedEmail: string;
    fullName: string;
    role: VetRoleId;
    specialty?: string;
    professionalLicense?: string;
    branchIds: string[];
  }) => {
    if (!isCloudMode || !user || !activeVetClinic?.id) {
      throw new Error('La clínica debe estar aprobada en línea para invitar miembros por correo.');
    }
    const cleanEmail = draft.invitedEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Ingresa un correo institucional válido para el colaborador.');
    }
    const nowIso = new Date().toISOString();
    const inviteId = sanitizeDocId('cinv');
    await setDoc(doc(db, 'clinicInvites', inviteId), {
      clinicId: activeVetClinic.id,
      clinicOwnerId: activeVetClinic.ownerId,
      clinicName: activeVetClinic.name.slice(0, 120),
      invitedEmail: cleanEmail.slice(0, 160),
      fullName: draft.fullName.trim().slice(0, 80),
      role: draft.role,
      specialty: (draft.specialty || '').trim().slice(0, 100),
      professionalLicense: (draft.professionalLicense || '').trim().slice(0, 60),
      branchIds: draft.branchIds.length > 0 ? draft.branchIds.slice(0, 30) : ['main'],
      status: 'pendiente',
      invitedByUid: user.uid,
      invitedByName: (user.displayName || activeVetClinic.vetName || activeVetClinic.name).slice(0, 80),
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setStatusMessage(`Invitación enviada a ${cleanEmail} con rol ${draft.role}.`);
  };

  const handleRespondClinicInvite = async (
    invite: ClinicInvite,
    decision: 'aceptada' | 'rechazada' | 'revocada'
  ) => {
    if (!isCloudMode || !user) return;
    const nowIso = new Date().toISOString();
    if (decision === 'revocada') {
      await updateDoc(doc(db, 'clinicInvites', invite.id), {
        status: 'revocada',
        updatedAtIso: nowIso,
        updatedAt: serverTimestamp(),
      });
      setStatusMessage(`Invitación para ${invite.invitedEmail} revocada.`);
      return;
    }

    const membershipId = `${invite.clinicId}_${user.uid}`;
    const userEmail = (user.email || invite.invitedEmail || '').trim().toLowerCase();
    const batch = writeBatch(db);
    batch.update(doc(db, 'clinicInvites', invite.id), {
      status: decision,
      acceptedByUid: user.uid,
      updatedAtIso: nowIso,
      updatedAt: serverTimestamp(),
    });
    if (decision === 'aceptada') {
      batch.set(doc(db, 'clinicMemberships', membershipId), {
        clinicId: invite.clinicId,
        clinicOwnerId: invite.clinicOwnerId,
        clinicName: invite.clinicName.slice(0, 120),
        memberUid: user.uid,
        memberEmail: userEmail.slice(0, 160),
        fullName: (user.displayName || invite.fullName || 'Colaborador Zoovio Vet').slice(0, 80),
        role: invite.role,
        specialty: (invite.specialty || '').slice(0, 100),
        professionalLicense: (invite.professionalLicense || '').slice(0, 60),
        branchIds: invite.branchIds.length > 0 ? invite.branchIds : ['main'],
        status: 'activo',
        inviteId: invite.id,
        invitedByUid: invite.invitedByUid,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    if (decision === 'aceptada') {
      try {
        await setDoc(
          doc(db, 'clinicBindings', user.uid),
          {
            memberUid: user.uid,
            clinicId: invite.clinicId,
            clinicOwnerId: invite.clinicOwnerId,
            membershipId,
            updatedAtIso: nowIso,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch {
        // Auto-sync effect retries when snapshot settles
      }
      setPortalMode('vet');
      routedUidRef.current = user.uid;
      setStatusMessage(`Te vinculaste a ${invite.clinicName} como ${invite.role}.`);
    } else {
      setStatusMessage(`Invitación de ${invite.clinicName} rechazada.`);
    }
  };

  const handleUpdateClinicMembership = async (
    membership: ClinicMembership,
    patch: { role?: VetRoleId; branchIds?: string[]; status?: VetStaffStatus }
  ) => {
    if (!isCloudMode || !user) return;
    const nowIso = new Date().toISOString();
    await updateDoc(doc(db, 'clinicMemberships', membership.id), {
      ...(patch.role ? { role: patch.role } : {}),
      ...(patch.branchIds ? { branchIds: patch.branchIds } : {}),
      ...(patch.status ? { status: patch.status } : {}),
      updatedAtIso: nowIso,
      updatedAt: serverTimestamp(),
    });
    setStatusMessage(`Membresía de ${membership.fullName} actualizada.`);
  };

  const handleRectifyMedicationPlan = async (
    previousPlan: MedicationPlan,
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
  ) => {
    if (portalMode !== 'vet') {
      throw new Error('Solo las clínicas veterinarias pueden rectificar prescripciones.');
    }
    const newPlanId = sanitizeDocId('plan');
    const safeTimesPerDay = Math.max(1, Math.min(4, Math.round(newDraft.timesPerDay || 1)));
    const safeDurationDays = Math.max(1, Math.min(365, Math.round(newDraft.durationDays || 1)));
    const newInstructions = newDraft.instructions.trim().slice(0, FIELD_LIMITS.MED_INSTRUCTIONS_MAX);

    if (!isCloudMode || !user) {
      const paused = localMedPlans.map((p) =>
        p.id === previousPlan.id ? { ...p, status: 'pausado' as const } : p
      );
      const rectified: MedicationPlan = {
        ...previousPlan,
        id: newPlanId,
        medicationName: newDraft.medicationName.trim().slice(0, FIELD_LIMITS.MED_NAME_MAX),
        dosage: newDraft.dosage.trim().slice(0, FIELD_LIMITS.MED_DOSAGE_MAX),
        timesPerDay: safeTimesPerDay,
        dailyTimes: newDraft.dailyTimes.slice(0, 4),
        startDate: newDraft.startDate,
        durationDays: safeDurationDays,
        instructions: newInstructions,
        prescribedBy: newDraft.prescribedBy || previousPlan.prescribedBy,
        medicationMeta: newDraft.medicationMeta,
        rectifiesPlanId: previousPlan.id,
        status: 'activo',
      };
      const next = [rectified, ...paused];
      setLocalMedPlans(next);
      saveLocalMedPlans(next);
      setStatusMessage(`Fórmula rectificada sin sobrescribir la prescripción previa.`);
      return;
    }

    const batch = writeBatch(db);
    batch.update(doc(db, 'medicationPlans', previousPlan.id), {
      status: 'pausado',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'medicationPlans', newPlanId), {
      ownerId: previousPlan.ownerId,
      clinicOwnerId: previousPlan.clinicOwnerId || effectiveClinicOwnerUid || user.uid,
      ...(previousPlan.clinicId || activeVetClinic?.id
        ? { clinicId: (previousPlan.clinicId || activeVetClinic?.id || '').slice(0, 128) }
        : {}),
      ...(previousPlan.branchId ? { branchId: previousPlan.branchId } : {}),
      petId: previousPlan.petId,
      petName: previousPlan.petName,
      medicationName: newDraft.medicationName.trim().slice(0, FIELD_LIMITS.MED_NAME_MAX),
      dosage: newDraft.dosage.trim().slice(0, FIELD_LIMITS.MED_DOSAGE_MAX),
      timesPerDay: safeTimesPerDay,
      dailyTimes: newDraft.dailyTimes.slice(0, 4),
      startDate: newDraft.startDate,
      durationDays: safeDurationDays,
      instructions: newInstructions,
      prescribedBy: newDraft.prescribedBy || previousPlan.prescribedBy,
      ...(newDraft.medicationMeta ? { medicationMeta: newDraft.medicationMeta } : {}),
      rectifiesPlanId: previousPlan.id,
      status: 'activo',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await appendHealthAuditEvent({
      petId: previousPlan.petId,
      ownerId: previousPlan.ownerId,
      actorRole: 'vet',
      action: 'emitir_prescripcion_vet',
      targetType: 'plan',
      targetId: newPlanId,
      summary: `Rectificación de prescripción (${previousPlan.id} -> ${newPlanId}).`,
    });
    setStatusMessage('Prescripción rectificada mediante nuevo registro encadenado.');
  };

  const handleLinkProvisionalPatient = async (
    provisional: ProvisionalPatientRecord,
    targetPetId: string,
    verification?: ProvisionalLinkVerificationOptions
  ) => {
    const cleanTargetPetId = targetPetId.trim();
    if (!cleanTargetPetId) {
      throw new Error('Selecciona el expediente ZV-PET de destino.');
    }
    const targetPet =
      vetAllClinicalPets.find((p) => p.id === cleanTargetPetId) ||
      grantedCloudPets.find((p) => p.id === cleanTargetPetId) ||
      null;
    if (!targetPet) {
      throw new Error('El expediente ZV-PET de destino no está visible o autorizado en tu directorio.');
    }

    const isOwned = cloudPets.some((p) => p.id === cleanTargetPetId);
    const activeGrant = vetActiveGrantsByPetId[cleanTargetPetId] || null;
    const operatorRole: VetRoleId = isCloudMode
      ? isAdminUser
        ? 'admin_establecimiento'
        : institutionalMembership.authoritativeRole
      : 'medico_veterinario';

    const validation = validateProvisionalLinkCandidate({
      operatorRole,
      provisional,
      targetPet,
      isOwnedByClinicAccount: isOwned,
      activeGrant,
      verification: verification || { identityConfirmed: false, confirmationNote: '' },
      isCloudMode,
    });
    if (!validation.allowed) {
      throw new Error(validation.message);
    }

    const nowIso = new Date().toISOString();
    const targetOwnerId = targetPet.ownerId || activeVetClinic?.ownerId || '';
    const clinicId = activeVetClinic?.id || provisional.clinicId || '';
    const updatedProvisional: ProvisionalPatientRecord = {
      ...provisional,
      status: 'vinculado_con_consentimiento',
      linkedPetId: cleanTargetPetId,
    };

    const childUpdates = planProvisionalChildOpRelinks({
      provisionalId: provisional.id,
      targetPetId: cleanTargetPetId,
      targetOwnerId,
      clinicId,
      clinicOps: effectiveVetOps,
      nowIso,
    });

    if (!isCloudMode || !user || !activeVetClinic?.id) {
      await handleSaveVetOp({
        id: provisional.id,
        opType: 'provisional_patient',
        opDate: nowIso.slice(0, 10),
        title: `Vinculado ${provisional.name} -> ${cleanTargetPetId}`,
        status: 'vinculado_con_consentimiento',
        petId: cleanTargetPetId,
        payload: updatedProvisional,
      });
      for (const child of childUpdates) {
        const originalOp = effectiveVetOps.find((o) => o.id === child.opId);
        if (!originalOp) continue;
        await handleSaveVetOp({
          id: originalOp.id,
          opType: originalOp.opType,
          opDate: originalOp.opDate,
          title: originalOp.title,
          status: originalOp.status,
          petId: cleanTargetPetId,
          parentOpId: originalOp.parentOpId,
          branchId: originalOp.branchId,
          payload: JSON.parse(child.patch.payloadJson),
        });
      }
      setStatusMessage(
        `Ficha provisional vinculada al expediente ${targetPet.zoovioId || cleanTargetPetId} (${childUpdates.length} registros vinculados).`
      );
      return;
    }

    const lockKey = buildIdempotencyLockId('provisional_link', [provisional.id]);
    const provRef = doc(db, 'clinicVetOps', provisional.id);
    const lockRef = doc(db, 'vetIdempotencyLocks', lockKey);
    const clinicOwnerId = activeVetClinic.ownerId;

    // Also inspect live Firestore clinicVetOps referencing provisional.id to ensure complete relink
    const childSnap = await getDocs(
      query(
        collection(db, 'clinicVetOps'),
        where('clinicId', '==', activeVetClinic.id),
        where('petId', '==', provisional.id)
      )
    );
    const firestoreChildOps: ClinicVetOp[] = childSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ClinicVetOp, 'id'>),
    }));
    const mergedChildUpdates = planProvisionalChildOpRelinks({
      provisionalId: provisional.id,
      targetPetId: cleanTargetPetId,
      targetOwnerId,
      clinicId: activeVetClinic.id,
      clinicOps: firestoreChildOps.length > 0 ? firestoreChildOps : effectiveVetOps,
      nowIso,
    });

    await runTransaction(db, async (tx) => {
      const provSnap = await tx.get(provRef);
      const lockSnap = await tx.get(lockRef);
      if (!provSnap.exists()) {
        throw new Error('Paciente provisional no encontrado en Firestore.');
      }
      if (lockSnap.exists()) {
        throw new Error('Este paciente provisional ya fue vinculado previamente.');
      }
      tx.set(lockRef, {
        clinicId: activeVetClinic.id,
        clinicOwnerId,
        operationType: 'provisional_link',
        targetId: provisional.id,
        createdByUid: user.uid,
        createdAtIso: nowIso,
        createdAt: serverTimestamp(),
      });
      tx.update(provRef, {
        petId: cleanTargetPetId,
        ownerId: targetOwnerId || clinicOwnerId,
        title: `Vinculado: ${provisional.name} -> ${targetPet.zoovioId || cleanTargetPetId}`.slice(0, 140),
        status: 'vinculado_con_consentimiento',
        actorUid: user.uid,
        actorName: (activeVetClinic.vetName || activeVetClinic.name || user.displayName || 'Vet').slice(0, 80),
        payloadJson: JSON.stringify({
          ...updatedProvisional,
          confirmationNote: (verification?.confirmationNote || '').trim(),
          verifiedByUid: user.uid,
          linkedAtIso: nowIso,
        }).slice(0, 15950),
        updatedAtIso: nowIso,
        updatedAt: serverTimestamp(),
      });
      for (const child of mergedChildUpdates) {
        tx.update(doc(db, 'clinicVetOps', child.opId), {
          petId: child.patch.petId,
          ownerId: child.patch.ownerId,
          payloadJson: child.patch.payloadJson,
          updatedAtIso: child.patch.updatedAtIso,
          updatedAt: serverTimestamp(),
        });
      }
    });

    try {
      const idToken = await getAuthIdToken();
      if (idToken) {
        await fetch('/api/files/clinical/relink-provisional', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            clinicId: activeVetClinic.id,
            branchId: 'main',
            provisionalId: provisional.id,
            targetPetId: cleanTargetPetId,
          }),
        });
      }
    } catch {
      // Non-blocking if no clinicalFiles were attached to the provisional record
    }

    await appendHealthAuditEvent({
      petId: cleanTargetPetId,
      ownerId: targetOwnerId || clinicOwnerId,
      actorRole: 'vet',
      action: 'vincular_paciente_provisional_vet',
      targetType: 'vet_op',
      targetId: provisional.id,
      summary: `Paciente provisional ${provisional.name} (${provisional.id}) vinculado a ${
        targetPet.zoovioId || cleanTargetPetId
      } (${mergedChildUpdates.length} registros clínicos asociados). Nota: ${(verification?.confirmationNote || '').trim()}.`,
    });
    setStatusMessage(
      `Paciente provisional vinculado con trazabilidad completa (${mergedChildUpdates.length} registros asociados).`
    );
  };

  const handleCreateAccessRequest = async (params: {
    petId: string;
    petName: string;
    ownerId: string;
    clinic: Clinic;
    reason: string;
  }) => {
    if (!canActivateVetClinic && isCloudMode) {
      throw new Error('Tu clínica debe estar aprobada para solicitar acceso clínico.');
    }
    const reqId = sanitizeDocId('hreq');
    const nowIso = new Date().toISOString();

    if (!isCloudMode || !user) {
      const localReq: HealthAccessRequest = {
        id: reqId,
        petId: params.petId,
        petName: params.petName.slice(0, 60),
        ownerId: params.ownerId || 'guest',
        requesterClinicId: params.clinic.id,
        requesterClinicName: params.clinic.name.slice(0, 100),
        requesterClinicOwnerUid: params.clinic.ownerId || 'guest_clinic',
        requestedScope: 'read',
        requestedCategories: [...DEFAULT_SHARED_CATEGORIES],
        reason: params.reason.slice(0, 240),
        status: 'pending',
        createdAtIso: nowIso,
      };
      const next = [localReq, ...localHealthRequests];
      setLocalHealthRequests(next);
      saveStoredJsonArray(ZOOVIO_HEALTH_REQUESTS_KEY, next);
      setStatusMessage(`Solicitud de acceso enviada para ${params.petName}.`);
      return;
    }

    await setDoc(doc(db, 'healthAccessRequests', reqId), {
      petId: params.petId.trim(),
      petName: params.petName.trim().slice(0, 60),
      ownerId: params.ownerId.trim(),
      requesterClinicId: params.clinic.id,
      requesterClinicName: params.clinic.name.slice(0, 100),
      requesterClinicOwnerUid: params.clinic.ownerId || effectiveClinicOwnerUid || user.uid,
      requestedScope: 'read',
      requestedCategories: [...DEFAULT_SHARED_CATEGORIES],
      reason: params.reason.trim().slice(0, 240),
      status: 'pending',
      createdAtIso: nowIso,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setStatusMessage(`Solicitud de acceso enviada al propietario de ${params.petName}.`);
  };

  const handleRespondAccessRequest = async (
    requestId: string,
    decision: 'approved' | 'rejected'
  ) => {
    const req = effectiveOwnerHealthRequests.find((r) => r.id === requestId);
    if (!req) return;
    const now = new Date();
    const nowIso = now.toISOString();

    if (!isCloudMode || !user) {
      const nextReqs = localHealthRequests.map((r) =>
        r.id === requestId ? { ...r, status: decision, resolvedAtIso: nowIso } : r
      );
      setLocalHealthRequests(nextReqs);
      saveStoredJsonArray(ZOOVIO_HEALTH_REQUESTS_KEY, nextReqs);
      if (decision === 'approved') {
        const expiresAtIso = new Date(now.getTime() + 30 * 86_400_000).toISOString();
        const grantId = `${req.petId}_${req.requesterClinicOwnerUid}`;
        const localGrant: HealthAccessGrant = {
          id: grantId,
          petId: req.petId,
          petName: req.petName,
          ownerId: 'guest',
          ownerName: activePassport?.ownerDisplayName || 'Tutor Zoovio',
          granteeClinicId: req.requesterClinicId,
          granteeClinicName: req.requesterClinicName,
          granteeClinicOwnerUid: req.requesterClinicOwnerUid,
          scope: req.requestedScope,
          allowedCategories: req.requestedCategories,
          status: 'active',
          purpose: req.reason,
          expiresAtIso,
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        };
        const nextGrants = [localGrant, ...localHealthGrants.filter((g) => g.id !== grantId)];
        setLocalHealthGrants(nextGrants);
        saveStoredJsonArray(ZOOVIO_HEALTH_GRANTS_KEY, nextGrants);
      }
      setStatusMessage(
        decision === 'approved'
          ? `Solicitud de ${req.requesterClinicName} aprobada.`
          : `Solicitud de ${req.requesterClinicName} rechazada.`
      );
      return;
    }

    await updateDoc(doc(db, 'healthAccessRequests', requestId), {
      status: decision,
      resolvedAtIso: nowIso,
      updatedAt: serverTimestamp(),
    });

    if (decision === 'approved') {
      const expiresDate = new Date(now.getTime() + 30 * 86_400_000);
      const expiresAtIso = expiresDate.toISOString();
      const grantId = `${req.petId}_${req.requesterClinicOwnerUid}`;
      const existingGrant = cloudHealthGrants.find((g) => g.id === grantId);
      const ownerName = (
        activePassport?.ownerDisplayName ||
        user.displayName ||
        'Propietario Zoovio'
      ).slice(0, 80);

      if (existingGrant) {
        await updateDoc(doc(db, 'healthAccessGrants', grantId), {
          scope: req.requestedScope,
          allowedCategories: req.requestedCategories,
          status: 'active',
          purpose: req.reason.slice(0, 240),
          expiresAtIso,
          expiresAt: Timestamp.fromDate(expiresDate),
          revokedAtIso: '',
          revokedReason: '',
          updatedAtIso: nowIso,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'healthAccessGrants', grantId), {
          petId: req.petId,
          petName: req.petName.slice(0, 60),
          ownerId: user.uid,
          ownerName,
          granteeClinicId: req.requesterClinicId,
          granteeClinicName: req.requesterClinicName.slice(0, 100),
          granteeClinicOwnerUid: req.requesterClinicOwnerUid,
          scope: req.requestedScope,
          allowedCategories: req.requestedCategories,
          status: 'active',
          purpose: req.reason.slice(0, 240),
          expiresAtIso,
          expiresAt: Timestamp.fromDate(expiresDate),
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await appendHealthAuditEvent({
      petId: req.petId,
      ownerId: user.uid,
      actorRole: 'owner',
      action: 'responder_solicitud_acceso',
      targetType: 'request',
      targetId: requestId,
      summary: `Solicitud de ${req.requesterClinicName} ${
        decision === 'approved' ? 'aprobada' : 'rechazada'
      }.`,
    });
    setStatusMessage(
      decision === 'approved'
        ? `Acceso autorizado a ${req.requesterClinicName}.`
        : `Solicitud de ${req.requesterClinicName} rechazada.`
    );
  };

  const handleToggleOwnerAdherence = async (params: {
    plan: MedicationPlan;
    doseDate: string;
    slotIndex: number;
    scheduledTime: string;
    taken: boolean;
    adherenceStatus?: 'tomada' | 'omitida';
    notes?: string;
  }) => {
    const safeSlot = Math.max(0, Math.min(3, Math.round(params.slotIndex)));
    const logId = `ownerDose_${params.doseDate}_${safeSlot}`;
    const resolvedStatus: 'tomada' | 'omitida' =
      params.adherenceStatus || (params.taken ? 'tomada' : 'omitida');
    const administeredAtIso = params.taken ? new Date().toISOString().slice(0, 19) : '';
    const cleanNotes = (params.notes || '').trim().slice(0, 200);

    if (!isCloudMode || !user) {
      const existing = localOwnerAdherenceLogs.find(
        (l) => l.planId === params.plan.id && l.id === logId
      );
      const nextLog: OwnerMedicationAdherenceLog = {
        id: logId,
        planId: params.plan.id,
        ownerId: 'guest',
        petId: params.plan.petId,
        doseDate: params.doseDate,
        slotIndex: safeSlot,
        scheduledTime: params.scheduledTime.slice(0, 10),
        takenByOwnerReport: params.taken,
        adherenceStatus: resolvedStatus,
        administeredAtIso,
        notes: cleanNotes,
        recordedByRole: 'owner',
      };
      const next = existing
        ? localOwnerAdherenceLogs.map((l) =>
            l.planId === params.plan.id && l.id === logId ? nextLog : l
          )
        : [nextLog, ...localOwnerAdherenceLogs];
      setLocalOwnerAdherenceLogs(next);
      saveStoredJsonArray(ZOOVIO_OWNER_ADHERENCE_KEY, next);
      return;
    }

    const existingCloud = (cloudOwnerAdherenceLogsByPlan[params.plan.id] || []).find(
      (l) => l.id === logId
    );
    if (existingCloud) {
      await updateDoc(doc(db, 'medicationPlans', params.plan.id, 'ownerAdherenceLogs', logId), {
        takenByOwnerReport: params.taken,
        adherenceStatus: resolvedStatus,
        administeredAtIso,
        notes: cleanNotes,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'medicationPlans', params.plan.id, 'ownerAdherenceLogs', logId), {
        planId: params.plan.id,
        ownerId: user.uid,
        petId: params.plan.petId,
        doseDate: params.doseDate,
        slotIndex: safeSlot,
        scheduledTime: params.scheduledTime.slice(0, 10),
        takenByOwnerReport: params.taken,
        adherenceStatus: resolvedStatus,
        administeredAtIso,
        notes: cleanNotes,
        recordedByRole: 'owner',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await appendHealthAuditEvent({
      petId: params.plan.petId,
      ownerId: user.uid,
      actorRole: 'owner',
      action: 'registrar_adherencia_tutor',
      targetType: 'adherence',
      targetId: `${params.plan.id}_${logId}`,
      summary: `Seguimiento del tutor (${params.plan.medicationName}): ${
        resolvedStatus === 'tomada' ? 'administrada' : 'omitida'
      }.`,
    });
  };

  const handleMarkNoKnownAllergies = async () => {
    if (!currentPetSummary || !activePassport) return;
    await upsertPassportForPet(currentPetSummary.id, {
      ...activePassport,
      allergies: [],
      noKnownAllergies: true,
    });
    await appendAuditLog(
      currentPetSummary.id,
      'actualizar_pasaporte',
      'Sin alergias conocidas',
      'Declarado explícitamente por el propietario.'
    );
    await appendHealthAuditEvent({
      petId: currentPetSummary.id,
      ownerId: user?.uid || 'guest',
      actorRole: 'owner',
      action: 'actualizar_pasaporte',
      targetType: 'pet',
      targetId: currentPetSummary.id,
      summary: 'Declaración explícita: sin alergias conocidas hasta la fecha.',
    });
    setStatusMessage(`Estado alérgico de ${currentPetSummary.name} actualizado.`);
  };

  const handleAddOwnerAllergyNote = async (payload: {
    substance: string;
    reaction: string;
    allergyType: 'alimentaria' | 'farmacologica' | 'ambiental' | 'contacto' | 'otra';
  }) => {
    if (!currentPetSummary || !activePassport) return;
    const label = `${payload.substance.trim()}${
      payload.reaction.trim() ? ` (${payload.reaction.trim()})` : ''
    }`;
    const nextAllergies = Array.from(new Set([...activePassport.allergies, label]));
    await upsertPassportForPet(currentPetSummary.id, {
      ...activePassport,
      allergies: nextAllergies,
      noKnownAllergies: false,
    });
    await appendAuditLog(
      currentPetSummary.id,
      'actualizar_pasaporte',
      payload.substance.trim(),
      `Alergia reportada por propietario (${payload.allergyType}).`
    );
    await appendHealthAuditEvent({
      petId: currentPetSummary.id,
      ownerId: user?.uid || 'guest',
      actorRole: 'owner',
      action: 'actualizar_pasaporte',
      targetType: 'pet',
      targetId: currentPetSummary.id,
      summary: 'Alerta alérgica declarada por propietario en pasaporte sanitario.',
    });
    setStatusMessage(`Alerta alérgica registrada para ${currentPetSummary.name}.`);
  };

  const handleExportHealthBundle = async (params: {
    format: 'pdf' | 'json' | 'csv';
    categories: HealthAccessCategory[];
    grant?: HealthAccessGrant | null;
  }) => {
    if (!activePetAsPetObj || !activeZoovioHealthProfile) return;
    if (params.format === 'pdf') {
      await handleDownloadClinicalPdf();
      await appendHealthAuditEvent({
        petId: activePetAsPetObj.id,
        ownerId: user?.uid || 'guest',
        actorRole: portalMode === 'vet' ? 'vet' : 'owner',
        action: 'exportar_interoperabilidad',
        targetType: 'export',
        targetId: activePetAsPetObj.id,
        summary: 'Exportación de resumen clínico PDF.',
      });
      return;
    }

    const bundle = buildInteroperabilityBundleV1({
      pet: activePetAsPetObj,
      passport: activePassport,
      records: activePetRecordsResolved,
      documents: activePetDocumentsResolved,
      medicationPlans: effectiveMedPlans,
      requestedCategories: params.categories,
      activeGrant: params.grant || null,
    });

    const dateSlug = new Date().toISOString().slice(0, 10);
    const petSlug =
      activePetAsPetObj.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'mascota';

    if (params.format === 'json') {
      const sealedBundle = await attachBackupIntegrity(
        bundle as unknown as Record<string, unknown>,
      );
      const jsonBlob = new Blob([JSON.stringify(sealedBundle, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const filename = `zoovio-health-${petSlug}-${dateSlug}.json`;
      const url = URL.createObjectURL(jsonBlob);
      triggerDownload(url, filename);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      setStatusMessage(`Paquete interoperable JSON (${filename}) descargado con sello de integridad SHA-256.`);
    } else {
      const { csv, filename } = buildScopedHealthCsv(bundle);
      const csvBlob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(csvBlob);
      triggerDownload(url, filename);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      setStatusMessage(`Archivo CSV (${filename}) descargado.`);
    }

    await appendHealthAuditEvent({
      petId: activePetAsPetObj.id,
      ownerId: user?.uid || 'guest',
      actorRole: portalMode === 'vet' ? 'vet' : 'owner',
      action: 'exportar_interoperabilidad',
      targetType: 'export',
      targetId: bundle.bundleId,
      summary: `Exportación controlada ${params.format.toUpperCase()} (${params.categories.length} categorías).`,
    });
  };

  // ==========================================================
  // Zoovio Pet Owner Module State, Helpers & CRUD Handlers
  // ==========================================================

  const effectiveOwnerEntries = useMemo(
    () => (isCloudMode ? cloudOwnerEntries : localOwnerEntries),
    [isCloudMode, cloudOwnerEntries, localOwnerEntries]
  );

  const effectiveOwnedCollaborators = useMemo(
    () => (isCloudMode ? cloudOwnedCollaborators : localCollaborators),
    [isCloudMode, cloudOwnedCollaborators, localCollaborators]
  );

  const effectiveReceivedCollaborators = useMemo(() => {
    if (!isCloudMode) return [];
    const emailLower = (user?.email || '').trim().toLowerCase();
    return cloudReceivedCollaborators.filter(
      (c) => c.ownerId !== user?.uid && c.collaboratorEmail.toLowerCase() === emailLower
    );
  }, [isCloudMode, cloudReceivedCollaborators, user?.uid, user?.email]);

  const effectiveLostReports = useMemo(
    () => (isCloudMode ? cloudLostReports : localLostReports),
    [isCloudMode, cloudLostReports, localLostReports]
  );

  const effectiveSightingsByReportId = useMemo<Record<string, LostPetSighting[]>>(() => {
    if (isCloudMode) return cloudSightingsByReportId;
    const map: Record<string, LostPetSighting[]> = {};
    for (const s of localLostSightings) {
      if (!map[s.reportId]) map[s.reportId] = [];
      map[s.reportId].push(s);
    }
    return map;
  }, [isCloudMode, cloudSightingsByReportId, localLostSightings]);

  const effectivePrivacySettings = useMemo<OwnerPrivacySettings>(
    () =>
      (isCloudMode ? cloudPrivacySettings : localPrivacySettings) ||
      createDefaultOwnerPrivacySettings(user?.uid || 'guest'),
    [isCloudMode, cloudPrivacySettings, localPrivacySettings, user?.uid]
  );

  const petNamesById = useMemo<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    for (const p of displayedPets) out[p.id] = p.name;
    return out;
  }, [displayedPets]);

  const vetWeightReferencePoints = useMemo<VetWeightReferencePoint[]>(
    () =>
      chartWeightPoints
        .filter((pt) => typeof pt.weightKg === 'number' && pt.weightKg > 0 && pt.date !== 'Inicial')
        .map((pt) => ({
          id: pt.key,
          date: pt.date,
          weightKg: pt.weightKg,
          sourceLabel: pt.clinic || pt.label || 'Control veterinario',
        })),
    [chartWeightPoints]
  );

  const latestHomeWeightKg = useMemo<number | null>(() => {
    if (!currentPetSummary) return null;
    const sorted = effectiveOwnerEntries
      .filter((e) => e.petId === currentPetSummary.id && e.entryType === 'owner_weight')
      .sort((a, b) => b.entryDate.localeCompare(a.entryDate));
    if (sorted.length === 0) return null;
    const parsed = parseEntryPayload<OwnerWeightPayload>(sorted[0], {
      weightKg: 0,
      context: 'basc_casa',
      notes: '',
    });
    return parsed.weightKg > 0 ? parsed.weightKg : null;
  }, [effectiveOwnerEntries, currentPetSummary]);

  const upcomingVaccineAlertsForOwners = useMemo<UpcomingVaccineAlertItem[]>(() => {
    const today = new Date();
    const petsInput: Pet[] = isCloudMode
      ? cloudPets
      : localPets.map((lp) => ({
          id: lp.id,
          ownerId: 'guest',
          name: lp.name,
          species: lp.species,
          breed: lp.breed || '',
          birthDate: lp.birth || '',
          weightKg: lp.weightKg || 0,
          sex: lp.sex || 'Hembra',
          microchip: lp.microchip || '',
          neutered: Boolean(lp.neutered),
          photoUrl: lp.photoUrl || '',
          emergencyContact: '',
          notes: lp.notes || '',
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        }));
    const recsByPet: Record<string, MedicalRecord[]> = {};
    const docsByPet: Record<string, PetDocument[]> = {};
    if (isCloudMode) {
      for (const p of cloudPets) {
        recsByPet[p.id] = cloudDataByPet[p.id]?.records || [];
        docsByPet[p.id] = cloudDataByPet[p.id]?.docs || [];
      }
    } else if (activeCloudPet === null && currentPetSummary) {
      recsByPet[activeLocalPet.id] = activeLocalStructuredData.records;
      docsByPet[activeLocalPet.id] = activeLocalStructuredData.docs;
    }
    const evaluated = evaluateUpcomingVaccines(petsInput, recsByPet, 30, today, docsByPet);
    const seen = new Set(evaluated.map((i) => i.recordId));
    for (const item of pushAlerts.upcomingVaccineAlerts) {
      if (!seen.has(item.recordId)) {
        evaluated.push(item);
      }
    }
    return evaluated.sort((a, b) => a.daysRemaining - b.daysRemaining);
  }, [
    isCloudMode,
    cloudPets,
    localPets,
    cloudDataByPet,
    activeCloudPet,
    currentPetSummary,
    activeLocalPet.id,
    activeLocalStructuredData.records,
    activeLocalStructuredData.docs,
    pushAlerts.upcomingVaccineAlerts,
  ]);

  const smartOwnerNotifications = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    return buildSmartOwnerNotifications({
      activePetId: currentPetSummary?.id || '',
      activePetName: currentPetSummary?.name || 'Mascota',
      completenessPercent: activeCompletenessReport?.percentage ?? 0,
      vaccineAlerts: upcomingVaccineAlertsForOwners,
      appointments: effectiveOwnerAppointments,
      medicationPlans: effectiveMedPlans,
      ownerEntries: effectiveOwnerEntries,
      lostReports: effectiveLostReports,
      pendingCollaboratorInvitesCount: effectiveReceivedCollaborators.filter(
        (c) => c.status === 'pendiente'
      ).length,
      todayIso,
    });
  }, [
    currentPetSummary?.id,
    currentPetSummary?.name,
    activeCompletenessReport?.percentage,
    upcomingVaccineAlertsForOwners,
    effectiveOwnerAppointments,
    effectiveMedPlans,
    effectiveOwnerEntries,
    effectiveLostReports,
    effectiveReceivedCollaborators,
  ]);

  const handleSaveOwnerEntry = async (params: {
    petId: string;
    entryType: OwnerPetEntryType;
    entryDate: string;
    title: string;
    payload: unknown;
    fixedId?: string;
  }) => {
    const nowIso = new Date().toISOString();
    const id = params.fixedId || sanitizeDocId('zpe');
    const cleanTitle = params.title.trim().slice(0, 120) || 'Registro Zoovio Pet';
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(params.entryDate)
      ? params.entryDate
      : nowIso.slice(0, 10);
    const payloadJson = serializeEntryPayload(params.payload);

    if (!isCloudMode || !user) {
      const nextEntry: OwnerPetEntry = {
        id,
        petId: params.petId,
        ownerId: 'guest',
        entryType: params.entryType,
        entryDate: cleanDate,
        title: cleanTitle,
        payloadJson,
        sourceOrigin: 'aporte_propietario',
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      const next = [nextEntry, ...localOwnerEntries.filter((e) => e.id !== id)];
      setLocalOwnerEntries(next);
      saveStoredJsonArray(ZOOVIO_OWNER_ENTRIES_KEY, next);
      return;
    }

    const existing = cloudOwnerEntries.find((e) => e.id === id);
    if (existing) {
      await updateDoc(doc(db, 'ownerPetEntries', id), {
        entryDate: cleanDate,
        title: cleanTitle,
        payloadJson,
        updatedAtIso: nowIso,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'ownerPetEntries', id), {
        petId: params.petId,
        ownerId: user.uid,
        entryType: params.entryType,
        entryDate: cleanDate,
        title: cleanTitle,
        payloadJson,
        sourceOrigin: 'aporte_propietario',
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  };

  const handleDeleteOwnerEntry = async (entryId: string, storagePath?: string) => {
    if (storagePath && isCloudMode) {
      await deleteOwnerVaultFile(storagePath);
    }
    if (!isCloudMode || !user) {
      const next = localOwnerEntries.filter((e) => e.id !== entryId);
      setLocalOwnerEntries(next);
      saveStoredJsonArray(ZOOVIO_OWNER_ENTRIES_KEY, next);
      setStatusMessage('Registro eliminado.');
      return;
    }
    await deleteDoc(doc(db, 'ownerPetEntries', entryId));
    setStatusMessage('Registro eliminado.');
  };

  const handleUpdatePetExtendedMeta = async (
    petId: string,
    patch: {
      size?: PetSizeCategory;
      color?: string;
      birthDatePrecision?: PetBirthPrecision;
      profileStatus?: PetProfileStatus;
      habitualClinicName?: string;
    }
  ) => {
    if (patch.habitualClinicName !== undefined) {
      const basePass = getPetPassportResolved(petId);
      await upsertPassportForPet(petId, {
        ...basePass,
        habitualClinicName: patch.habitualClinicName.trim().slice(0, 120),
      });
    }

    if (isCloudMode && user) {
      const petPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (patch.size) petPatch.size = patch.size;
      if (patch.color !== undefined) petPatch.color = patch.color.trim().slice(0, 40);
      if (patch.birthDatePrecision) petPatch.birthDatePrecision = patch.birthDatePrecision;
      if (patch.profileStatus) petPatch.profileStatus = patch.profileStatus;
      if (Object.keys(petPatch).length > 1) {
        await updateDoc(doc(db, 'pets', petId), petPatch);
      }
    }

    await appendAuditLog(
      petId,
      'actualizar_perfil',
      petNamesById[petId] || 'Mascota',
      `Metadatos de ficha actualizados (${patch.profileStatus ? `estado ${patch.profileStatus}` : 'características'}).`
    );
    setStatusMessage('Ficha de mascota actualizada correctamente.');
  };

  const handleSubmitIdCorrectionRequest = async (
    petId: string,
    payload: IdCorrectionRequestPayload
  ) => {
    const todayIso = new Date().toISOString().slice(0, 10);
    await handleSaveOwnerEntry({
      petId,
      entryType: 'id_correction_request',
      entryDate: todayIso,
      title: `Corrección ${payload.field}: ${payload.requestedValue}`,
      payload,
    });
    await appendAuditLog(
      petId,
      'solicitud_correccion_id',
      payload.field,
      `Corrección solicitada: ${payload.currentValue || 'vacío'} -> ${payload.requestedValue}`
    );
    setStatusMessage('Solicitud de corrección registrada en la bitácora.');
  };

  const handleInviteCollaborator = async (draft: {
    petId: string;
    collaboratorEmail: string;
    collaboratorName: string;
    role: Exclude<PetCollaboratorRole, 'propietario_principal'>;
    expiresAtIso: string;
  }) => {
    const cleanEmail = draft.collaboratorEmail.trim().toLowerCase().slice(0, 140);
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Ingresa un correo electrónico válido.');
    }
    const petName = petNamesById[draft.petId] || 'Mascota';
    const collabId = sanitizeDocId('collab');
    const nowIso = new Date().toISOString();
    const baseCollab: PetCollaborator = {
      id: collabId,
      petId: draft.petId,
      petName,
      ownerId: user?.uid || 'guest',
      ownerName: (user?.displayName || 'Tutor Zoovio Pet').slice(0, 80),
      collaboratorEmail: cleanEmail,
      collaboratorName: (draft.collaboratorName.trim() || cleanEmail.split('@')[0]).slice(0, 80),
      role: draft.role,
      status: 'pendiente',
      permissions: {
        viewHealthSummary: true,
        logWellnessAndMeals: draft.role !== 'consulta',
        manageAppointments: draft.role === 'copropietario',
        shareQrEmergency: draft.role !== 'consulta',
      },
      expiresAtIso: draft.expiresAtIso.trim(),
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    if (!isCloudMode || !user) {
      const next = [baseCollab, ...localCollaborators];
      setLocalCollaborators(next);
      saveStoredJsonArray(ZOOVIO_COLLABORATORS_KEY, next);
      setStatusMessage(`Invitación de colaborador creada para ${cleanEmail}.`);
      return;
    }

    const { id: _omitId, ...collabPayload } = baseCollab;
    await setDoc(doc(db, 'petCollaborators', collabId), {
      ...collabPayload,
      collaboratorUid: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await appendAuditLog(
      draft.petId,
      'gestionar_colaborador',
      cleanEmail,
      `Invitación enviada como ${draft.role}.`
    );
    setStatusMessage(`Invitación enviada a ${cleanEmail}.`);
  };

  const handleRevokeCollaborator = async (collab: PetCollaborator) => {
    const nowIso = new Date().toISOString();
    if (!isCloudMode || !user) {
      const next = localCollaborators.map((c) =>
        c.id === collab.id ? { ...c, status: 'revocado' as const, updatedAtIso: nowIso } : c
      );
      setLocalCollaborators(next);
      saveStoredJsonArray(ZOOVIO_COLLABORATORS_KEY, next);
      setStatusMessage(`Acceso de ${collab.collaboratorEmail} revocado.`);
      return;
    }
    await updateDoc(doc(db, 'petCollaborators', collab.id), {
      status: 'revocado',
      updatedAtIso: nowIso,
      updatedAt: serverTimestamp(),
    });
    await appendAuditLog(
      collab.petId,
      'gestionar_colaborador',
      collab.collaboratorEmail,
      'Acceso de colaborador revocado por el propietario principal.'
    );
    setStatusMessage(`Acceso de ${collab.collaboratorEmail} revocado.`);
  };

  const handleRespondCollaboratorInvite = async (
    collab: PetCollaborator,
    decision: 'activo' | 'rechazado'
  ) => {
    if (!isCloudMode || !user) return;
    const nowIso = new Date().toISOString();
    await updateDoc(doc(db, 'petCollaborators', collab.id), {
      status: decision,
      collaboratorUid: user.uid,
      updatedAtIso: nowIso,
      updatedAt: serverTimestamp(),
    });
    setStatusMessage(
      decision === 'activo'
        ? `Acceso compartido aceptado para ${collab.petName}.`
        : `Invitación para ${collab.petName} rechazada.`
    );
  };

  const handleCreateLostReport = async (draft: {
    petId: string;
    petName: string;
    species: PetSpecies;
    breed: string;
    photoUrl: string;
    physicalTraits: string;
    lostDate: string;
    lastSeenZone: string;
    contactPhone: string;
    rewardNote: string;
  }): Promise<LostPetReport> => {
    const reportId = sanitizeDocId('lost');
    const nowIso = new Date().toISOString();
    const report: LostPetReport = {
      id: reportId,
      petId: draft.petId,
      ownerId: user?.uid || 'guest',
      petName: draft.petName.slice(0, 60),
      species: draft.species,
      breed: draft.breed.slice(0, 60),
      photoUrl: draft.photoUrl.slice(0, FIELD_LIMITS.PET_PHOTO_URL_MAX),
      physicalTraits: draft.physicalTraits.slice(0, 260),
      lostDate: draft.lostDate.slice(0, 20),
      lastSeenZone: draft.lastSeenZone.slice(0, 140),
      contactPhone: draft.contactPhone.slice(0, 40),
      rewardNote: draft.rewardNote.slice(0, 160),
      status: 'activo',
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    if (!isCloudMode || !user) {
      const next = [report, ...localLostReports];
      setLocalLostReports(next);
      saveStoredJsonArray(ZOOVIO_LOST_REPORTS_KEY, next);
      setStatusMessage(`Alerta de extravío activada para ${draft.petName}.`);
      return report;
    }

    const { id: _omitLostId, ...reportPayload } = report;
    await setDoc(doc(db, 'lostPetReports', reportId), {
      ...reportPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'pets', draft.petId), {
      profileStatus: 'extraviada',
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    await appendAuditLog(
      draft.petId,
      'reportar_extraviada',
      draft.lastSeenZone,
      `Alerta pública de extravío activada (${draft.lostDate}).`
    );
    setStatusMessage(`Alerta de extravío activada para ${draft.petName}.`);
    return report;
  };

  const handleMarkLostReportFound = async (report: LostPetReport) => {
    const nowIso = new Date().toISOString();
    if (!isCloudMode || !user) {
      const next = localLostReports.map((r) =>
        r.id === report.id ? { ...r, status: 'encontrado' as const, updatedAtIso: nowIso } : r
      );
      setLocalLostReports(next);
      saveStoredJsonArray(ZOOVIO_LOST_REPORTS_KEY, next);
      setStatusMessage(`¡Excelente noticia! ${report.petName} marcada como encontrada.`);
      return;
    }

    await updateDoc(doc(db, 'lostPetReports', report.id), {
      status: 'encontrado',
      updatedAtIso: nowIso,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'pets', report.petId), {
      profileStatus: 'activo',
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    await appendAuditLog(
      report.petId,
      'cerrar_extraviada',
      report.petName,
      'Mascota reportada como encontrada y alerta cerrada.'
    );
    setStatusMessage(`¡Excelente noticia! ${report.petName} marcada como encontrada.`);
  };

  const handleSavePrivacySettings = async (patch: Partial<OwnerPrivacySettings>) => {
    if (patch.allowUsageAnalytics === false) { analyticsConsentRef.current = null; setAnalyticsConsentUid(''); }
    const nowIso = new Date().toISOString();
    const nextSettings: OwnerPrivacySettings = {
      ...effectivePrivacySettings,
      ...patch,
      ownerId: user?.uid || 'guest',
      updatedAtIso: nowIso,
    };
    if (patch.themePreference === 'light' || patch.themePreference === 'dark') {
      setTheme(patch.themePreference);
    }

    if (!isCloudMode || !user) {
      setLocalPrivacySettings(nextSettings);
      try {
        localStorage.setItem(ZOOVIO_PRIVACY_SETTINGS_KEY, JSON.stringify(nextSettings));
      } catch {
        // ignore storage errors
      }
      setStatusMessage('Preferencias de privacidad y visualización guardadas.');
      return;
    }

    if (cloudPrivacySettings) {
      await updateDoc(doc(db, 'users', user.uid, 'privacySettings', 'config'), {
        language: nextSettings.language,
        unitSystem: nextSettings.unitSystem,
        themePreference: nextSettings.themePreference,
        allowClinicalTimelineShareDefault: nextSettings.allowClinicalTimelineShareDefault,
        allowLostAlertOnQr: nextSettings.allowLostAlertOnQr,
        allowUsageAnalytics: nextSettings.allowUsageAnalytics,
        updatedAtIso: nextSettings.updatedAtIso,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', user.uid, 'privacySettings', 'config'), {
        ownerId: user.uid,
        language: nextSettings.language,
        unitSystem: nextSettings.unitSystem,
        themePreference: nextSettings.themePreference,
        allowClinicalTimelineShareDefault: nextSettings.allowClinicalTimelineShareDefault,
        allowLostAlertOnQr: nextSettings.allowLostAlertOnQr,
        allowUsageAnalytics: nextSettings.allowUsageAnalytics,
        updatedAtIso: nextSettings.updatedAtIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    setStatusMessage('Preferencias de privacidad y visualización guardadas.');
  };

  const handleShareWellnessSummaryWithClinic = async (summaryText: string) => {
    if (!currentPetSummary) return;
    const habitualName = (activePassport?.habitualClinicName || '').trim().toLowerCase();
    const matchedClinic =
      effectiveOwnerClinics.find((c) => c.name.trim().toLowerCase() === habitualName) ||
      effectiveOwnerClinics[0] ||
      null;

    if (!matchedClinic) {
      await copyPlainTextToClipboard(summaryText);
      handleSelectZoovioPetSection('reservas_chat');
      setStatusMessage(
        'Resumen copiado al portapapeles. Selecciona una clínica en Reservas y Chat para enviarlo.'
      );
      return;
    }

    const threadId = await ensureDirectChatThread(
      matchedClinic,
      currentPetSummary.id,
      currentPetSummary.name,
      'owner',
      summaryText
    );
    const allKnownThreads = isCloudMode ? effectiveOwnerChatThreads : localChatThreads;
    const threadObj: ChatThread =
      allKnownThreads.find((t) => t.id === threadId) || {
        id: threadId,
        ownerId: user?.uid || 'guest',
        ownerName: (user?.displayName || 'Tutor Zoovio Pet').slice(0, 80),
        petId: currentPetSummary.id,
        petName: currentPetSummary.name,
        clinicId: matchedClinic.id,
        clinicName: matchedClinic.name,
        clinicOwnerId: matchedClinic.ownerId,
        lastMessage: summaryText.slice(0, 300),
        lastSenderRole: 'owner',
      };

    await handleSendDirectChatMessage({
      thread: threadObj,
      text: summaryText,
      messageType: 'texto',
      healthStatus: '',
      senderRoleOverride: 'owner',
    });
    navigateOwnerTab('chat');
    setStatusMessage(`Resumen de bienestar enviado por chat a ${matchedClinic.name}.`);
  };

  const handleExportFullPortabilityJson = () => {
    if (!activePetAsPetObj) return;
    const petEntries = effectiveOwnerEntries.filter((e) => e.petId === activePetAsPetObj.id);
    const payload = {
      schema: 'zoovio.pet.portability/1.0',
      exportedAtIso: new Date().toISOString(),
      pet: activePetAsPetObj,
      passport: activePassport,
      clinicalBundle: buildInteroperabilityBundleV1({
        pet: activePetAsPetObj,
        passport: activePassport,
        records: activePetRecordsResolved,
        documents: activePetDocumentsResolved,
        medicationPlans: effectiveMedPlans,
        requestedCategories: [...DEFAULT_SHARED_CATEGORIES],
      }),
      ownerEntries: petEntries.map((e) => ({
        id: e.id,
        entryType: e.entryType,
        entryDate: e.entryDate,
        title: e.title,
        sourceOrigin: e.sourceOrigin,
        payload: parseEntryPayload(e, {}),
      })),
      collaborators: effectiveOwnedCollaborators.filter((c) => c.petId === activePetAsPetObj.id),
      lostReports: effectiveLostReports
        .filter((r) => r.petId === activePetAsPetObj.id)
        .map((r) => sanitizeLostPetPublicCard(r)),
      privacySettings: effectivePrivacySettings,
    };

    const slug =
      activePetAsPetObj.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'mascota';
    const filename = `zoovio-pet-portabilidad-${slug}-${new Date().toISOString().slice(0, 10)}.json`;
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, filename);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    setStatusMessage(`Paquete de portabilidad (${filename}) descargado.`);
  };

  const petBotContext = useMemo<PetBotContextPayload>(() => {
    if (portalMode === 'vet') {
      const activeClinicList = isCloudMode ? effectiveVetClinics : localClinics;
      const activeClinic = activeClinicList[0] || null;
      return {
        portalMode: 'vet',
        vetClinic: activeClinic
          ? {
              clinicId: activeClinic.id,
              branchId: 'main',
              name: activeClinic.name,
              specialty: activeClinic.specialty,
              city: activeClinic.city,
              vetName: activeClinic.vetName,
              appointmentsCount: 0,
              packetsCount: 0,
              threadsCount: 0,
              appointments: [],
              packets: [],
            }
          : null,
      };
    }

    const otherPets = displayedPets
      .filter((p) => p.id !== currentPetSummary?.id)
      .slice(0, 5)
      .map((p) => ({
        name: p.name,
        species: displaySpecies(p.species),
        age: calculateAgeLabel(p.birth),
        weight: 'Registrado en perfil',
        vaccineAlerts: vaccineAlertsByPetId.get(p.id)?.reasons || [],
      }));

    const verifiedRecordsCount = allEntries.filter(
      (e) =>
        !e.sample &&
        e.rawRecord &&
        isClinicVerifiedStatus(
          normalizeVerificationStatus({
            explicitStatus: e.rawRecord.verificationStatus,
            notes: e.rawRecord.notes,
            addendaCount: e.rawRecord.addendaCount,
          })
        )
    ).length;
    const ownerSubmittedRecordsCount = allEntries.filter(
      (e) =>
        !e.sample &&
        (e.source === 'local' ||
          (e.rawRecord &&
            normalizeVerificationStatus({
              explicitStatus: e.rawRecord.verificationStatus,
              notes: e.rawRecord.notes,
              addendaCount: e.rawRecord.addendaCount,
            }) === 'aportado_propietario'))
    ).length;
    const ocrPendingCount = allEntries.filter(
      (e) =>
        !e.sample &&
        normalizeVerificationStatus({
          explicitStatus: e.rawRecord?.verificationStatus || e.rawDoc?.verificationStatus,
          notes: e.rawRecord?.notes || e.rawDoc?.notes || e.notes,
          fileName: e.fileName,
        }) === 'ocr_pendiente_revision'
    ).length;

    return {
      portalMode: 'owner',
      activePet: currentPetSummary
        ? {
            id: currentPetSummary.id,
            name: currentPetSummary.name,
            species: displaySpecies(currentPetSummary.species),
            breed:
              activePetFullMeta?.breed && activePetFullMeta.breed !== 'Por completar'
                ? activePetFullMeta.breed
                : 'Por completar',
            sex: activePetFullMeta?.sex || 'No especificado',
            age: calculateAgeLabel(currentPetSummary.birth),
            weight: formatWeightKg(growthHistory.latestWeightKg) || 'No registrado',
            microchip: activePetFullMeta?.microchip || '',
            neutered: Boolean(activePetFullMeta?.neutered),
            completenessPercent: activeCompletenessReport?.percentage ?? 0,
            missingFields: activeCompletenessReport?.pendingFields.map((i) => i.label) || [],
            allergies: activePassport?.allergies || [],
            noKnownAllergies: Boolean(activePassport?.noKnownAllergies),
            chronicConditions: activePassport?.chronicConditions || [],
            permanentMedications: activePassport?.permanentMedications || [],
            vaccineAlerts: activePetAlert?.reasons || [],
            passportCode: activePassport?.passportCode || '',
            habitualClinic: activePassport?.habitualClinicName || '',
            zoovioId: activeZoovioHealthProfile?.universalIdentity.zoovioId,
            allergiesStatus: activeZoovioHealthProfile?.sanitarySummary.allergiesStatus,
            verifiedRecordsCount,
            ownerSubmittedRecordsCount,
            ocrPendingCount,
            authorizedClinicsCount: activeZoovioHealthProfile?.sanitarySummary.authorizedClinicsCount,
            recentEntries: allEntries
              .filter((e) => !e.sample)
              .slice(0, 10)
              .map((e) =>
                [
                  e.date,
                  e.typeLabel,
                  e.title,
                  e.clinic,
                  e.weightKg ? formatWeightKg(e.weightKg) : '',
                  e.followUp ? `Próximo: ${e.followUp}` : '',
                  e.notes ? e.notes.slice(0, 120) : '',
                ]
                  .filter(Boolean)
                  .join(' · ')
              ),
          }
        : null,
      otherPets,
      upcomingAppointments: effectiveOwnerAppointments.slice(0, 5).map((a) => ({
        petName: a.petName,
        clinicName: a.clinicName,
        reason: a.reason,
        date: a.requestedDate,
        time: a.requestedTime,
        status: a.status,
      })),
      activeMedications: effectiveMedPlans
        .filter((m) => m.status === 'activo')
        .slice(0, 5)
        .map((m) => ({
          petName: m.petName,
          medicationName: m.medicationName,
          dosage: m.dosage,
          timesPerDay: m.timesPerDay,
          status: m.status,
        })),
      ...(currentPetSummary
        ? {
            nutritionSummary: (() => {
              const plan = effectiveOwnerEntries.find(
                (e) => e.petId === currentPetSummary.id && e.entryType === 'nutrition_plan'
              );
              if (!plan) return 'Sin plan nutricional registrado por el tutor';
              const parsed = parseEntryPayload<NutritionPlanPayload>(plan, {
                foodBrand: plan.title,
                foodType: 'concentrado',
                gramsPerDay: 0,
                mealsPerDay: 2,
                waterTargetMl: 500,
                restrictions: [],
                supplements: [],
                notes: '',
              });
              return `${parsed.foodBrand} (${parsed.gramsPerDay} g/día, ${parsed.mealsPerDay} raciones)`;
            })(),
            homeWeightsSummary: latestHomeWeightKg
              ? `Último peso báscula en casa (tutor): ${latestHomeWeightKg} kg`
              : 'Sin pesajes en casa recientes',
            wellnessSummary: (() => {
              const logs = effectiveOwnerEntries
                .filter((e) => e.petId === currentPetSummary.id && e.entryType === 'wellness_log')
                .slice(0, 3);
              if (logs.length === 0) return 'Sin diario de bienestar reciente';
              return logs
                .map((l) => {
                  const p = parseEntryPayload<WellnessLogPayload>(l, {
                    mood: 'activo',
                    appetite: 'normal',
                    stoolQuality: 'normal',
                    activityMinutes: 0,
                    sleepHours: 0,
                    symptoms: ['sin_sintomas'],
                    observation: '',
                  });
                  return `${l.entryDate}: ánimo ${p.mood}, apetito ${p.appetite}`;
                })
                .join(' | ');
            })(),
            personalRemindersCount: effectiveOwnerEntries.filter(
              (e) => e.petId === currentPetSummary.id && e.entryType === 'personal_reminder'
            ).length,
            insuranceCount: effectiveOwnerEntries.filter(
              (e) => e.petId === currentPetSummary.id && e.entryType === 'insurance_policy'
            ).length,
            collaboratorsCount: effectiveOwnedCollaborators.filter(
              (c) => c.petId === currentPetSummary.id && c.status === 'activo'
            ).length,
            lostAlertActive: effectiveLostReports.some(
              (r) => r.petId === currentPetSummary.id && r.status === 'activo'
            ),
          }
        : {}),
    };
  }, [
    portalMode,
    isCloudMode,
    effectiveVetClinics,
    localClinics,
    displayedPets,
    currentPetSummary,
    vaccineAlertsByPetId,
    activePetFullMeta,
    growthHistory.latestWeightKg,
    activeCompletenessReport,
    activePassport,
    activeZoovioHealthProfile,
    activePetAlert,
    allEntries,
    effectiveOwnerAppointments,
    effectiveMedPlans,
    effectiveOwnerEntries,
    latestHomeWeightKg,
    effectiveOwnedCollaborators,
    effectiveLostReports,
  ]);

  const ownerPetContextsById = useMemo<Record<string, PetBotPetContext>>(() => {
    if (portalMode === 'vet') return {};
    const map: Record<string, PetBotPetContext> = {};
    for (const p of displayedPets) {
      if (petBotContext.activePet && petBotContext.activePet.id === p.id) {
        map[p.id] = petBotContext.activePet;
        continue;
      }
      const passport = getPetPassportResolved(p.id);
      const alertReasons = vaccineAlertsByPetId.get(p.id)?.reasons || [];
      const cloudPet = isCloudMode ? cloudPets.find((cp) => cp.id === p.id) : undefined;
      const localPet = !isCloudMode ? localPets.find((lp) => lp.id === p.id) : undefined;
      const recs = isCloudMode ? cloudDataByPet[p.id]?.records || [] : [];
      const petEntries = effectiveOwnerEntries.filter((e) => e.petId === p.id);
      const nutritionPlan = petEntries.find((e) => e.entryType === 'nutrition_plan');
      const nutritionSummary = nutritionPlan
        ? (() => {
            const parsed = parseEntryPayload<NutritionPlanPayload>(nutritionPlan, {
              foodBrand: nutritionPlan.title,
              foodType: 'concentrado',
              gramsPerDay: 0,
              mealsPerDay: 2,
              waterTargetMl: 500,
              restrictions: [],
              supplements: [],
              notes: '',
            });
            return `${parsed.foodBrand} (${parsed.gramsPerDay} g/día, ${parsed.mealsPerDay} raciones)`;
          })()
        : undefined;
      const rawWeightKg = isCloudMode
        ? cloudPet && cloudPet.notes !== NO_WEIGHT_MARKER && cloudPet.weightKg > 0
          ? cloudPet.weightKg
          : undefined
        : localPet?.weightKg;
      const recentEntries = recs
        .slice(0, 8)
        .map((r) =>
          [r.date, r.category, r.title, r.clinicOrVet, r.nextDueDate ? `Próximo: ${r.nextDueDate}` : '', r.notes ? r.notes.slice(0, 100) : '']
            .filter(Boolean)
            .join(' · ')
        );

      map[p.id] = {
        id: p.id,
        name: p.name,
        species: displaySpecies(p.species),
        breed: cloudPet?.breed || 'Por completar',
        sex: cloudPet?.sex || 'No especificado',
        age: calculateAgeLabel(p.birth),
        weight: formatWeightKg(rawWeightKg) || 'No registrado',
        microchip: cloudPet?.microchip || '',
        neutered: Boolean(cloudPet?.neutered),
        completenessPercent: 0,
        missingFields: [],
        allergies: passport.allergies || [],
        noKnownAllergies: Boolean(passport.noKnownAllergies),
        chronicConditions: passport.chronicConditions || [],
        permanentMedications: passport.permanentMedications || [],
        vaccineAlerts: alertReasons,
        passportCode: passport.passportCode || '',
        habitualClinic: passport.habitualClinicName || '',
        nutritionSummary,
        personalRemindersCount: petEntries.filter((e) => e.entryType === 'personal_reminder').length,
        insuranceCount: petEntries.filter((e) => e.entryType === 'insurance_policy').length,
        collaboratorsCount: effectiveOwnedCollaborators.filter(
          (c) => c.petId === p.id && c.status === 'activo'
        ).length,
        lostAlertActive: effectiveLostReports.some(
          (r) => r.petId === p.id && r.status === 'activo'
        ),
        recentEntries,
      };
    }
    return map;
  }, [
    portalMode,
    displayedPets,
    petBotContext.activePet,
    getPetPassportResolved,
    vaccineAlertsByPetId,
    isCloudMode,
    cloudPets,
    localPets,
    cloudDataByPet,
    effectiveOwnerEntries,
    effectiveOwnedCollaborators,
    effectiveLostReports,
  ]);

  const handlePetBotNavigate = (tab: PetBotNavigationTarget) => {
    setPortalMode('owner');
    if (tab === 'market') {
      setAdminConsoleOpen(false);
      setTiendasOpen(true);
      return;
    }
    setTiendasOpen(false);
    if (tab === 'timeline') {
      handleSelectZoovioPetSection('expediente');
      setExpedienteViewMode('timeline');
      return;
    }
    navigateOwnerTab(tab);
  };

  const predictiveSearchItems = useMemo<PredictiveHistoryItem[]>(() => {
    return allEntries.map((entry) => {
      const isDocument =
        entry.source === 'document' ||
        (entry.source === 'local' &&
          entry.rawLocal?.kind !== 'visit' &&
          entry.typeLabel !== 'Consulta');
      const rawCat = entry.rawRecord?.category;
      const categoryLabel =
        rawCat === 'alergia'
          ? 'Alergia'
          : rawCat
          ? TIMELINE_CATEGORY_META[rawCat]?.label || entry.typeLabel
          : entry.typeLabel;

      return {
        key: entry.key,
        id: entry.id,
        source: entry.source,
        petId: entry.petId,
        petName: entry.petName,
        kind: isDocument ? 'documento' : 'registro',
        kindLabel: isDocument ? 'Documento clínico' : 'Registro de salud',
        title: entry.title,
        typeLabel: entry.typeLabel,
        categoryLabel,
        date: entry.date,
        clinic: entry.clinic,
        notes: entry.notes || '',
        followUp: entry.followUp || '',
        weightKg: entry.weightKg,
        doseOrSeverity: entry.rawRecord?.severityOrDose || '',
        statusLabel: entry.statusLabel,
        hasFile: Boolean(entry.hasFile),
        fileName: entry.fileName,
        fileDataUrl: entry.fileDataUrl,
        sample: entry.sample,
      };
    });
  }, [allEntries]);

  const scrollHistoryRecordsIntoView = () => {
    scrollElementIntoViewCleanly('records');
  };

  const resolvePredictiveEntry = (item: PredictiveHistoryItem, expectedPetId?: string) => {
    const scopedPetId = expectedPetId || currentPetSummary?.id || '';
    const match = findCurrentHistoryEntry(item, scopedPetId, allEntries);
    if (!match) setStatusMessage('El registro ya no está disponible para la mascota seleccionada. Actualiza la búsqueda.');
    return match;
  };

  const handlePredictiveSelectItem = (item: PredictiveHistoryItem, expectedPetId?: string) => {
    const matched = resolvePredictiveEntry(item, expectedPetId);
    if (!matched) return;
    setHistoryPetFilter(matched.petId);
    setTypeFilter('');
    setFacilityFilter('all');
    setDateFrom('');
    setDateTo('');
    setSearchQuery(matched.title);
    setHighlightedEntryKey(matched.key);
    handleSelectZoovioPetSection('expediente');
    setExpedienteViewMode('records');
    scrollHistoryRecordsIntoView();
  };

  const handlePredictivePreviewDocument = (item: PredictiveHistoryItem, expectedPetId?: string) => {
    const matched = resolvePredictiveEntry(item, expectedPetId);
    if (!matched) return;
    const dataUrl = matched.fileDataUrl || '';
    if (!dataUrl) { setStatusMessage('El archivo ya no está disponible.'); return; }
    const fileName = matched.fileName || 'documento-zoovio-pet';
    const dataUrlMime = /^data:([^;]+);/i.exec(dataUrl)?.[1] || '';
    const extMime = /\.pdf$/i.test(fileName)
      ? 'application/pdf'
      : /\.(png|jpe?g|webp|gif)$/i.test(fileName)
      ? 'image/png'
      : '';
    const mimeType = matched?.rawDoc?.mimeType || dataUrlMime || extMime;
    setPreviewDoc({
      workspaceScope: currentPetWorkspaceScope,
      title: matched.title,
      fileName,
      mimeType,
      fileDataUrl: dataUrl,
      notes: matched.notes || '',
    });
  };

  const handlePredictiveDownloadDocument = (item: PredictiveHistoryItem) => {
    const matched = resolvePredictiveEntry(item);
    if (!matched) return;
    if (matched.fileDataUrl && matched.fileName) {
      triggerDownload(matched.fileDataUrl, matched.fileName);
    } else setStatusMessage('El archivo ya no está disponible.');
  };

  const handlePredictiveEditItem = (item: PredictiveHistoryItem) => {
    const matched = resolvePredictiveEntry(item);
    if (!matched) return;
    const isClinicalRecord =
      item.kind === 'registro' || matched?.source === 'record' || matched?.rawLocal?.kind === 'visit';
    if (
      (isClinicalRecord && !visitClinicalPermission.allowed) ||
      (!isClinicalRecord && !documentsClinicalPermission.allowed)
    ) {
      handlePredictiveSelectItem(item);
      return;
    }
    if (isClinicalRecord) {
      openVisitDialog(matched);
    } else {
      openDocumentDialog(matched);
    }
  };

  const handlePredictiveApplyFilter = (queryText: string) => {
    if (currentPetSummary) {
      setHistoryPetFilter(currentPetSummary.id);
    }
    setTypeFilter('');
    setFacilityFilter('all');
    setDateFrom('');
    setDateTo('');
    setSearchQuery(queryText);
    handleSelectZoovioPetSection('expediente');
    setExpedienteViewMode('records');
    scrollHistoryRecordsIntoView();
  };

  const handleApplyVoiceFilter = (filter: {
    queryText: string;
    typeFilter: VoiceHistoryFilterCategory;
    facilityFilter: VoiceHistoryFacilityFilter;
    spokenText: string;
  }) => {
    if (currentPetSummary) {
      setHistoryPetFilter(currentPetSummary.id);
    }
    setTypeFilter(filter.typeFilter);
    setFacilityFilter(filter.facilityFilter);
    setDateFrom('');
    setDateTo('');
    setSearchQuery(filter.queryText);
    handleSelectZoovioPetSection('expediente');
    setExpedienteViewMode('records');
    scrollHistoryRecordsIntoView();
  };

  const handleClearVoiceFilter = () => {
    setSearchQuery('');
    setTypeFilter('');
    setFacilityFilter('all');
    setDateFrom('');
    setDateTo('');
    setHistoryPetFilter('all');
  };

  const handlePredictiveOpenInTimeline = (queryText: string) => {
    setTimelineExternalSearch({ query: queryText, nonce: Date.now() });
    setExpedienteViewMode('timeline');
    navigateOwnerTab('timeline');
  };

  const upcomingHealthItems = useMemo<UpcomingHealthItem[]>(() => {
    if (!currentPetSummary) return [];
    return buildUpcomingHealthItems({
      activePetId: currentPetSummary.id,
      entries: allEntries.map((entry) => ({
        key: entry.key,
        id: entry.id,
        source: entry.source,
        petId: entry.petId,
        petName: entry.petName,
        title: entry.title,
        typeLabel: entry.typeLabel,
        recordCategory: entry.rawRecord?.category,
        recordStatus: entry.rawRecord?.status,
        docType: entry.rawDoc?.docType,
        date: entry.date,
        followUp: entry.followUp,
        clinic: entry.clinic,
        statusLabel: entry.statusLabel,
        hasFile: entry.hasFile,
        sample: entry.sample,
      })),
      appointments: effectiveOwnerAppointments.map((appt) => ({
        id: appt.id,
        petId: appt.petId,
        petName: appt.petName,
        clinicName: appt.clinicName,
        reason: appt.reason,
        requestedDate: appt.requestedDate,
        requestedTime: appt.requestedTime,
        status: appt.status,
      })),
      todayUtcMs: getTodayUtcMs(),
    });
  }, [currentPetSummary, allEntries, effectiveOwnerAppointments]);

  const handleInspectUpcomingItem = (item: UpcomingHealthItem) => {
    if (item.sourceKind === 'appointment') {
      navigateOwnerTab('reservas');
      return;
    }
    const matched = allEntries.find((e) => e.key === item.entryKey) || null;
    if (item.actionHint === 'attach' && documentsClinicalPermission.allowed) {
      openDocumentDialog(matched);
      return;
    }
    if (
      item.actionHint === 'edit' &&
      visitClinicalPermission.allowed
    ) {
      openVisitDialog(matched);
      return;
    }
    if (matched) {
      setHistoryPetFilter(matched.petId);
      setTypeFilter('');
      setDateFrom('');
      setDateTo('');
      setSearchQuery(matched.title);
      setHighlightedEntryKey(matched.key);
      setExpedienteViewMode('records');
      navigateOwnerTab('inicio');
      scrollHistoryRecordsIntoView();
    }
  };

  const prepareConsultTargetPet = useMemo(() => {
    if (prepareConsultSourcePetId) {
      return displayedPets.find((p) => p.id === prepareConsultSourcePetId) || null;
    }
    if (effectiveHistoryPetFilter !== 'all') {
      const matched = displayedPets.find((p) => p.id === effectiveHistoryPetFilter);
      if (matched) return matched;
    }
    return currentPetSummary
      ? {
          id: currentPetSummary.id,
          name: currentPetSummary.name,
          species: currentPetSummary.species,
          birth: currentPetSummary.birth,
        }
      : null;
  }, [prepareConsultSourcePetId, effectiveHistoryPetFilter, displayedPets, currentPetSummary]);

  const prepareConsultEntries = useMemo(() => {
    if (!prepareConsultTargetPet) return [];
    if (!isCloudMode) {
      const lp = localPets.find((p) => p.id === prepareConsultTargetPet.id);
      return lp ? buildLocalUnifiedEntries(lp) : [];
    }
    const cp = cloudPets.find((p) => p.id === prepareConsultTargetPet.id);
    if (!cp) return [];
    const data = cloudDataByPet[cp.id];
    return buildCloudUnifiedEntries(cp.id, cp.name, data?.docs || [], data?.records || []);
  }, [
    prepareConsultTargetPet,
    isCloudMode,
    localPets,
    cloudPets,
    cloudDataByPet,
    buildLocalUnifiedEntries,
    buildCloudUnifiedEntries,
  ]);

  const resolvedConsultClinicInfo = useMemo(() => {
    if (!prepareConsultTargetPet) return undefined;
    return resolveAttendingClinicForPet({
      petId: prepareConsultTargetPet.id,
      habitualClinicName: getPetPassportResolved(prepareConsultTargetPet.id).habitualClinicName,
      clinics: effectiveOwnerClinics,
      appointments: effectiveOwnerAppointments,
      chatThreads: isCloudMode ? effectiveOwnerChatThreads : localChatThreads,
      historyEntries: prepareConsultEntries,
    });
  }, [
    prepareConsultTargetPet,
    getPetPassportResolved,
    effectiveOwnerClinics,
    effectiveOwnerAppointments,
    isCloudMode,
    effectiveOwnerChatThreads,
    localChatThreads,
    prepareConsultEntries,
  ]);

  const handleSendConsultPrepToClinic = async (params: {
    clinic: Clinic;
    draft: ConsultPrepDraft;
    requestId: string;
  }): Promise<{ clinicName: string; packetId: string; chatConfirmed: boolean }> => {
    const targetPet = prepareConsultTargetPet;
    if (!targetPet) {
      throw new Error('Selecciona una mascota para enviar la preparación de consulta.');
    }

    if (isCloudMode && (!user || !isEmailVerified)) {
      throw new Error('Verifica tu correo electrónico para enviar la consulta a la clínica.');
    }

    if (!/^pkt_[a-f0-9-]{36}$/.test(params.requestId)) throw new Error('Identificador de envío inválido.');
    const packetId = params.requestId;
    const uidAtStart = auth.currentUser?.uid;
    if (isCloudMode && uidAtStart !== user?.uid) throw new Error('Tu sesión cambió. Vuelve a iniciar sesión.');
    const targetPassport = getPetPassportResolved(targetPet.id);
    const targetCloudPet = isCloudMode ? cloudPets.find((p) => p.id === targetPet.id) : null;
    const targetLocalPet = !isCloudMode ? localPets.find((p) => p.id === targetPet.id) : null;

    const rawBreed = (targetCloudPet?.breed || targetLocalPet?.breed || 'Por completar').trim();
    const petBreed = (rawBreed.length >= 1 ? rawBreed : 'Por completar').slice(0, 80);

    const rawPhotoUrl = targetCloudPet?.photoUrl || targetLocalPet?.photoUrl || '';
    const petPhotoUrl = rawPhotoUrl.length <= 250000 ? rawPhotoUrl : '';

    const weightCandidates = prepareConsultEntries
      .filter((e) => !e.sample && typeof e.weightKg === 'number' && e.weightKg > 0)
      .sort((a, b) => b.date.localeCompare(a.date));
    const profileWeight =
      isCloudMode && targetCloudPet
        ? targetCloudPet.notes !== NO_WEIGHT_MARKER && targetCloudPet.weightKg > 0
          ? targetCloudPet.weightKg
          : 0
        : targetLocalPet?.weightKg || 0;
    const rawWeight = weightCandidates[0]?.weightKg || profileWeight || 1;
    const petWeightKg =
      rawWeight > 0 && rawWeight <= 250 ? Math.round(rawWeight * 100) / 100 : 1;

    const petName = (targetPet.name || 'Mascota').trim().slice(0, 60) || 'Mascota';
    const petSpecies = (targetPet.species || 'Perro').trim().slice(0, 30) || 'Perro';
    const clinicName =
      (params.clinic.name || 'Clínica Veterinaria').trim().slice(0, 100) ||
      'Clínica Veterinaria';

    const trimmedReason = params.draft.reason.trim();
    const reason = (
      trimmedReason.length >= 2
        ? trimmedReason
        : trimmedReason.length === 1
        ? `${trimmedReason} — Consulta`
        : 'Preparación de consulta veterinaria'
    ).slice(0, 200);

    const antecedents = selectRecentConsultAntecedents(prepareConsultEntries, 6);
    const summaryNotes = buildConsultationPrepSummaryNotes(params.draft, antecedents).slice(
      0,
      1000
    );

    const allergiesSnapshot = targetPassport.allergies
      .map((s) => s.trim().slice(0, 160))
      .filter(Boolean)
      .slice(0, 20);

    const activePetMeds = effectiveMedPlans
      .filter((m) => m.petId === targetPet.id && m.status === 'activo')
      .map((m) => `${m.medicationName}${m.dosage ? ` (${m.dosage})` : ''}`);
    const medicationsSnapshot = Array.from(
      new Set([...targetPassport.permanentMedications, ...activePetMeds])
    )
      .map((s) => s.trim().slice(0, 160))
      .filter(Boolean)
      .slice(0, 20);

    const vaccinesSnapshot = prepareConsultEntries
      .filter((e) => !e.sample && e.typeLabel === 'Vacuna')
      .slice(0, 20)
      .map((e) => `[${e.date}] ${e.title}`.trim().slice(0, 160))
      .filter(Boolean);

    const attachedDocumentTitles = prepareConsultEntries
      .filter((e) => !e.sample)
      .slice(0, 15)
      .map((e) => `[${e.typeLabel}] ${e.title}`.trim().slice(0, 160))
      .filter(Boolean);

    const packetPayload: Omit<SharedPacket, 'id' | 'createdAt' | 'updatedAt'> = {
      ownerId: user?.uid || 'guest',
      petId: targetPet.id,
      petName,
      petSpecies,
      petBreed,
      petWeightKg,
      petPhotoUrl,
      clinicId: params.clinic.id,
      clinicName,
      clinicOwnerId: params.clinic.ownerId,
      reason,
      summaryNotes,
      allergiesSnapshot,
      medicationsSnapshot,
      vaccinesSnapshot,
      attachedDocumentTitles,
      status: 'activo',
    };

    let alreadyPersisted = false;
    if (!isCloudMode || !user) {
      const existing = localPackets.find(p => p.id === packetId);
      if (existing) return { clinicName, packetId, chatConfirmed: false };
      const localStubTs = Timestamp.now();
      const nextPackets: SharedPacket[] = [
        {
          id: packetId,
          ...packetPayload,
          createdAt: localStubTs,
          updatedAt: localStubTs,
        },
        ...localPackets,
      ];
      setLocalPackets(nextPackets);
      saveLocalPackets(nextPackets);
    } else {
      if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        throw new Error('Sin conexión a internet. Conéctate para enviar la consulta a la clínica.');
      }
      const packetRef = doc(db, 'sharedPackets', packetId);
      const now = serverTimestamp();
      try {
        // This identifier is stable across retries. Existing rules prohibit
        // overwriting createdAt, so a replay cannot create a second packet.
        await runFirestoreWriteWithOfflineFallback(() => setDoc(packetRef, {
          ...packetPayload,
          createdAt: now,
          updatedAt: now,
        }));
      } catch {
        // Confirm a possibly committed request with the server, never the cache.
        if (auth.currentUser?.uid !== uidAtStart) throw new Error('Tu sesión cambió.');
        const previous = await runFirestoreWriteWithOfflineFallback(() => getDocFromServer(packetRef)).catch(() => null);
        const existing = previous?.data();
        if (!existing || existing.ownerId !== user.uid || existing.petId !== targetPet.id ||
          existing.clinicId !== params.clinic.id || existing.clinicOwnerId !== params.clinic.ownerId ||
          existing.reason !== reason || existing.status === 'archivado') {
          throw new Error('No se confirmó el envío. Conservamos tus notas; vuelve a intentar con la misma preparación cuando tengas conexión.');
        }
        alreadyPersisted = true;
      }
    }

    // Never repeat the chat mirror or audit on a replay; the clinical packet is authoritative.
    if (alreadyPersisted || auth.currentUser?.uid !== uidAtStart) return { clinicName, packetId, chatConfirmed: false };
    let chatConfirmed = false;
    const chatText = buildConsultationPrepChatMessage({
      petName,
      speciesLabel: displaySpecies(targetPet.species),
      draft: params.draft,
    });

    try {
      if (isCloudMode && (!navigator.onLine || auth.currentUser?.uid !== uidAtStart)) throw new Error('Connection changed');
      const threadId = await ensureDirectChatThread(
        params.clinic,
        targetPet.id,
        petName,
        'owner',
        chatText
      );
      const allKnownThreads = isCloudMode
        ? [...effectiveOwnerChatThreads, ...effectiveVetThreads]
        : localChatThreads;
      const ownerName = (
        user?.displayName ||
        targetPassport.ownerDisplayName ||
        'Tutor Zoovio Pet'
      ).slice(0, 80);
      const threadObj: ChatThread =
        allKnownThreads.find((t) => t.id === threadId) || {
          id: threadId,
          ownerId: user?.uid || 'guest',
          ownerName,
          petId: targetPet.id,
          petName,
          clinicId: params.clinic.id,
          clinicName,
          clinicOwnerId: params.clinic.ownerId,
          lastMessage: chatText.slice(0, 300),
          lastSenderRole: 'owner',
        };
      if (auth.currentUser?.uid !== uidAtStart) return { clinicName, packetId, chatConfirmed: false };
      await handleSendDirectChatMessage({
        thread: threadObj,
        text: chatText,
        messageType: 'texto',
        healthStatus: '',
        attachmentPacketId: packetId,
        attachmentTitle: 'Preparación de consulta',
        senderRoleOverride: 'owner',
        onConfirmed: () => { chatConfirmed = true; },
      });
    } catch {
      // Packet already persisted; chat mirror failure shouldn't mask successful send
    }

    if (auth.currentUser?.uid === uidAtStart) {
      await runFirestoreWriteWithOfflineFallback(() => appendAuditLog(
        targetPet.id,
        'exportar_resumen',
        clinicName,
        `Preparación de consulta enviada a ${clinicName}.`
      )).catch(() => { /* Packet confirmation is independent of the audit mirror. */ });
      if (auth.currentUser?.uid === uidAtStart) setStatusMessage(`Preparación de consulta de ${petName} confirmada en ${clinicName}.`);
    }
    return { clinicName, packetId, chatConfirmed };
  };

  const handleMarkPacketReviewed = async (packet: SharedPacket) => {
    if (!isCloudMode || !user) {
      const next = localPackets.map((p) =>
        p.id === packet.id ? { ...p, status: 'revisado' as const } : p
      );
      setLocalPackets(next);
      saveLocalPackets(next);
      setStatusMessage(`Ficha de ${packet.petName} marcada como revisada.`);
      return;
    }
    await updateDoc(doc(db, 'sharedPackets', packet.id), {
      status: 'revisado',
      updatedAt: serverTimestamp(),
    });
    setStatusMessage(`Ficha de ${packet.petName} marcada como revisada.`);
  };

  const showWorkspace = Boolean(currentPetSummary) && Boolean(user && isEmailVerified && cloudPetsLoaded);

  const renderThemeToggle = (id = 'themeToggle') => (
    <button
      type="button"
      id={id}
      className="theme-toggle-btn"
      aria-pressed={theme === 'dark'}
      aria-label={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
      onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
    >
      {theme === 'dark' ? (
        <>
          <Sun size={16} aria-hidden="true" />
          <span>Tema claro</span>
        </>
      ) : (
        <>
          <Moon size={16} aria-hidden="true" />
          <span>Tema oscuro</span>
        </>
      )}
    </button>
  );

  const contextAlertsEnabled = user ? (alertPreference?.uid === user.uid ? alertPreference.enabled : readContextAlertsEnabled(user.uid)) : true;
  const alertRole = portalMode === 'vet' ? 'vet' : 'owner';
  const todayForAlerts = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Bogota', year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const contextAlerts = useMemo(()=>user && isEmailVerified && hydratedUidRef.current === user.uid && (alertRole === 'vet' ? accessDecision.canAccessVetWorkspace : accessDecision.canAccessOwnerWorkspace)
    ? collectContextAlerts({uid: user.uid, role: alertRole, clinicOwnerId: effectiveClinicOwnerUid,
        clinicId: activeVetClinic?.id, threads: alertRole === 'vet' ? vetThreads : ownerChatThreads,
        appointments: alertRole === 'vet' ? vetAppointments : ownerAppointments,
        ownerAlerts: alertRole === 'owner' ? smartOwnerNotifications : [],
        ownerPetIds: cloudPets.filter(p=>p.ownerId===user.uid).map(p=>p.id), clinicOps: alertRole==='vet' && institutionalMembership.authoritativeRole !== 'auxiliar_administrativo' ? cloudVetOps : [],
        today: todayForAlerts})
    : [],[user,isEmailVerified,hydratedUidRef.current,alertRole,accessDecision.canAccessVetWorkspace,accessDecision.canAccessOwnerWorkspace,effectiveClinicOwnerUid,activeVetClinic?.id,vetThreads,ownerChatThreads,vetAppointments,ownerAppointments,smartOwnerNotifications,cloudPets,cloudVetOps,institutionalMembership.authoritativeRole,todayForAlerts]);
  const profilePushAlerts = useMemo(()=>alertRole === 'owner' && user && isEmailVerified && accessDecision.canAccessOwnerWorkspace ? pushAlerts.alerts.filter(a=>a.uid===user.uid) : [],[alertRole,user,isEmailVerified,accessDecision.canAccessOwnerWorkspace,pushAlerts.alerts]);
  const profileUnreadCount = useMemo(()=>groupPushAlerts(profilePushAlerts).filter(a=>!a.read).length,[profilePushAlerts]);
  const combinedAlertFeed = useMemo(()=>combineAlertFeed(contextAlerts,profilePushAlerts),[contextAlerts,profilePushAlerts]);
  const contextualUnreadCount = useMemo(()=>combinedAlertFeed.reduce((sum,a)=>sum+(isContextUnread(a,contextReceipts)?(a.category==='mensaje' ? a.count || 0 : 1):0),0),[combinedAlertFeed,contextReceipts]);

  // Scoped QR Passport public verification link (strictly >= 16-char non-revoked expiring token)
  // En Capacitor, resolver el perfil y autorizar estrictamente owner ANTES
  // de montar Market o cualquier espacio autenticado. Admin, vet, store y
  // perfiles desconocidos no deben heredar la experiencia del propietario.
  const mobileOwnerDecision = resolveMobileOwnerDecision({
    nativeShell: mobileOwnerShellActive,
    hasUser: Boolean(user),
    profileResolved: Boolean(profileResolved && isEmailVerified),
    isAdmin: isAdminUser || isBootstrapAdmin,
    accountType: mobileRoleCheckFailed ? null : (cloudUserProfile?.accountType ?? null),
  });
  // A verified identity without a profile may reach only the owner invitation
  // gate, after its own profile and admin checks have completed.
  const mobileOwnerAdmissionPending = Boolean(
    mobileOwnerShellActive && user && isEmailVerified && userDocLoaded &&
    adminChecked && !isAdminUser && !isBootstrapAdmin &&
    !cloudUserProfile && !mobileRoleCheckFailed
  );

  // Keep mobile tab navigation in the WebView history so Android's system
  // Back action and iOS edge navigation return to the previous owner tab.
  // This is active only in the native shell or the explicit mobile preview;
  // the desktop web navigation history is unchanged.
  const mobileOwnerActiveTab: MobileOwnerTabId = tiendasOpen
    ? 'market'
    : petBotModuleOpen
      ? 'petbot'
      : zoovioPetSection === 'mascotas'
        ? 'mascotas'
        : (zoovioPetSection === 'reservas_chat' || zoovioPetSection === 'calendario')
          ? 'citas'
          : 'inicio';
  const mobileOwnerActiveTabRef = useRef<MobileOwnerTabId>(mobileOwnerActiveTab);
  mobileOwnerActiveTabRef.current = mobileOwnerActiveTab;
  const mobileOwnerHistoryReadyRef = useRef(false);
  const suppressMobileOwnerHistoryPushRef = useRef(false);

  const handleMobileOwnerTabSelect = useCallback((tab: MobileOwnerTabId) => {
    if (tab === 'petbot') {
      setAdminConsoleOpen(false);
      setPortalMode('owner');
      setTiendasOpen(false);
      setPetBotTriggerNonce((previous) => previous + 1);
      return;
    }

    setPetBotMinimizeNonce((previous) => previous + 1);
    setPetBotModuleOpen(false);

    if (tab === 'market') {
      setAdminConsoleOpen(false);
      setPortalMode('owner');
      setTiendasOpen(true);
      return;
    }

    handleSelectZoovioPetSection(
      tab === 'mascotas' ? 'mascotas' : tab === 'citas' ? 'reservas_chat' : 'resumen'
    );
  }, [handleSelectZoovioPetSection]);

  useEffect(() => {
    if (!mobileOwnerShellActive || mobileOwnerDecision.screen !== 'owner-workspace' || !user) {
      mobileOwnerHistoryReadyRef.current = false;
      return;
    }

    const currentState = window.history.state && typeof window.history.state === 'object'
      ? window.history.state as Record<string, unknown>
      : {};
    const storedTab = typeof currentState.__zoovioOwnerTab === 'string'
      ? currentState.__zoovioOwnerTab
      : '';

    if (isMobileOwnerTabId(storedTab)) {
      if (storedTab !== mobileOwnerActiveTabRef.current) {
        handleMobileOwnerTabSelect(storedTab);
      }
    } else {
      window.history.replaceState(
        { ...currentState, __zoovioOwnerTab: mobileOwnerActiveTabRef.current },
        '',
        window.location.href
      );
    }

    mobileOwnerHistoryReadyRef.current = true;

    const handlePopState = (event: PopStateEvent) => {
      const nextState = event.state && typeof event.state === 'object'
        ? event.state as Record<string, unknown>
        : {};
      const candidate = typeof nextState.__zoovioOwnerTab === 'string'
        ? nextState.__zoovioOwnerTab
        : '';
      if (isMobileOwnerTabId(candidate)) {
        if (candidate !== mobileOwnerActiveTabRef.current) {
          suppressMobileOwnerHistoryPushRef.current = true;
          handleMobileOwnerTabSelect(candidate);
        }
        return;
      }

      if (mobileOwnerActiveTabRef.current !== 'inicio') {
        suppressMobileOwnerHistoryPushRef.current = true;
        handleMobileOwnerTabSelect('inicio');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      mobileOwnerHistoryReadyRef.current = false;
      suppressMobileOwnerHistoryPushRef.current = false;
    };
  }, [mobileOwnerShellActive, mobileOwnerDecision.screen, user?.uid, handleMobileOwnerTabSelect]);

  useEffect(() => {
    if (!mobileOwnerShellActive || mobileOwnerDecision.screen !== 'owner-workspace' || !mobileOwnerHistoryReadyRef.current) return;
    if (suppressMobileOwnerHistoryPushRef.current) {
      suppressMobileOwnerHistoryPushRef.current = false;
      return;
    }

    const currentState = window.history.state && typeof window.history.state === 'object'
      ? window.history.state as Record<string, unknown>
      : {};
    if (currentState.__zoovioOwnerTab === mobileOwnerActiveTab) return;

    window.history.pushState(
      { ...currentState, __zoovioOwnerTab: mobileOwnerActiveTab },
      '',
      window.location.href
    );
  }, [mobileOwnerActiveTab, mobileOwnerShellActive, mobileOwnerDecision.screen]);

  // Página propia de acción de cuenta: enlaces de correo con confirmación
  // explícita (verificación, recuperación y cambio de correo).
  if (window.location.pathname === '/auth/action') {
    return (
      <React.Suspense fallback={<WorkspaceLoading label="Cargando Zoovio Pet…" />}>
        <AuthActionHandler />
      </React.Suspense>
    );
  }



  if (mobileOwnerShellActive && user && isEmailVerified && !mobileOwnerAdmissionPending && mobileOwnerDecision.screen === 'profile-loading') {
    return (
      <>
        <WorkspaceLoading label="Verificando tu perfil de propietario…" />
        {authDiagnosticPanel}
      </>
    );
  }

  if (mobileOwnerShellActive && user && isEmailVerified && !mobileOwnerAdmissionPending && mobileOwnerDecision.screen === 'desktop-only-notice') {
    const accountLabel =
      mobileOwnerDecision.accountType === 'vet' ? 'clínica veterinaria' :
      mobileOwnerDecision.accountType === 'store' ? 'tienda' :
      mobileOwnerDecision.accountType === 'admin' ? 'administración' : '';
    return (
      <>
      <main className="zoovio-mobile-desktop-notice" id="main-content">
        <h1>Zoovio Pet móvil es exclusivamente para propietarios</h1>
        <p>
          {accountLabel
            ? `Tu cuenta corresponde a ${accountLabel}. Para proteger la separación de funciones y datos, utiliza la versión de escritorio de Zoovio Pet.`
            : 'No pudimos confirmar que esta cuenta tenga un perfil de propietario. Por seguridad, no hemos abierto información ni funciones de la aplicación.'}
        </p>
        <button type="button" className="pp-btn" onClick={() => void handleSignOut()}>Cerrar sesión</button>
      </main>
      {authDiagnosticPanel}
      </>
    );
  }

  if ((!mobileOwnerShellActive || mobileOwnerDecision.screen === 'owner-workspace') && publicPassportTokenId) {
    return (
      <>
        <header className="zoovio-header">
          <div className="zoovio-brand-lockup">
            <img
              src="/assets/zoovio-isotipo-transparent.png"
              alt="Isotipo oficial de Zoovio Pet"
              className="zoovio-brand-logo"
              referrerPolicy="no-referrer"
            />
            <span className="zoovio-brand">
              <span className="zoovio-brand-pet">Zoovio </span>
              <span className="zoovio-brand-pass">Pet</span>
            </span>
          </div>
          <div className="header-actions">{renderThemeToggle()}</div>
        </header>
        <PassportPublicView
          key={publicPassportTokenId}
          tokenId={publicPassportTokenId}
          isAuthenticated={Boolean(user && isEmailVerified)}
          getIdToken={getAuthIdToken}
          onRequestSignIn={requestPublicPassportSignIn}
          onExitPublicView={exitPublicPassportPreview}
        />
      </>
    );
  }

  // Public lost-pet emergency link (?lost=<reportId>, strictly omits owner street address & email)
  if ((!mobileOwnerShellActive || mobileOwnerDecision.screen === 'owner-workspace') && publicLostReportId) {
    return (
      <>
        <header className="zoovio-header">
          <div className="zoovio-brand-lockup">
            <img
              src="/assets/zoovio-isotipo-transparent.png"
              alt="Isotipo oficial de Zoovio Pet"
              className="zoovio-brand-logo"
              referrerPolicy="no-referrer"
            />
            <span className="zoovio-brand">
              <span className="zoovio-brand-pet">Zoovio </span>
              <span className="zoovio-brand-pass">Pet</span>
            </span>
          </div>
          <div className="header-actions">{renderThemeToggle()}</div>
        </header>
        <LostPetPublicView
          key={publicLostReportId}
          reportId={publicLostReportId}
          localReportsFallback={localLostReports}
          onSubmitLocalSighting={(reportId, draft) => {
            const sighting: LostPetSighting = {
              id: sanitizeDocId('sight'),
              reportId,
              reporterName: draft.reporterName,
              reporterContact: draft.reporterContact,
              zone: draft.zone,
              notes: draft.notes,
              observedAtIso: new Date().toISOString(),
            };
            const next = [sighting, ...localLostSightings];
            setLocalLostSightings(next);
            saveStoredJsonArray(ZOOVIO_LOST_SIGHTINGS_KEY, next);
          }}
          onExitPublicView={exitLostReportPublicPreview}
        />
      </>
    );
  }

  // Loading gate while Firebase Auth or Firestore profile permissions resolve
  if (user && isEmailVerified && userDocLoaded && !cloudUserProfile && !isBootstrapAdminUser(user) &&
      (!mobileOwnerShellActive || mobileOwnerAdmissionPending)) {
    return (
      <>
        <PilotAdmissionGate
          key={user.uid}
          user={user}
          initialRole={mobileOwnerShellActive ? 'owner' : selectedLoginProfileRef.current}
          mobileOwnerOnly={mobileOwnerShellActive}
          onSignOut={() => void handleSignOut()}
        />
        {authDiagnosticPanel}
      </>
    );
  }

  if (accessDecision.screen === 'loading') {
    return (
      <div className="auth-loading-screen" role="status" aria-live="polite" aria-busy="true">
        <div className="zoovio-brand-lockup">
          <img
            src="/assets/zoovio-isotipo-transparent.png"
            alt="Isotipo oficial de Zoovio Pet"
            className="zoovio-brand-logo"
            referrerPolicy="no-referrer"
          />
          <span className="zoovio-brand">
            <span className="zoovio-brand-pet">Zoovio </span>
            <span className="zoovio-brand-pass">Pet</span>
          </span>
        </div>
        <div className="auth-loading-pill">
          <Loader2 size={20} className="petbot-spin" aria-hidden="true" />
          <span>Cargando sesión.</span>
        </div>
        {authMessage ? <p role="alert">{authMessage}</p> : null}
        {authDiagnosticPanel}
      </div>
    );
  }

  if (demoRole && !user) {
    return (
      <PilotDemoWorkspace
        initialRole={demoRole}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onExitDemo={() => setDemoRole(null)}
      />
    );
  }

  // El catálogo público también queda detrás del acceso de propietario dentro
  // de la app; la navegación web pública conserva su comportamiento actual.
  // Public Zoovio Market storefront: catalog discovery stays available without authentication.
  if ((!mobileOwnerShellActive || mobileOwnerDecision.screen === 'owner-workspace') && (window.location.pathname === '/market' || window.location.pathname.startsWith('/market/'))) {
    const canShopFromPublicMarket = Boolean(user && accessDecision.canAccessOwnerWorkspace);
    return (
      <React.Suspense fallback={<WorkspaceLoading label="Cargando Zoovio Market…" />}>
        <main className="zoovio-main zml-shell" id="main-content">
          <MarketLivePublicStore
            userUid={canShopFromPublicMarket ? user?.uid : undefined}
            getIdToken={canShopFromPublicMarket ? getAuthIdToken : undefined}
            publicMode
            onSignIn={() => window.location.assign('/acceso')}
          />
          <AppFooter compact />
        </main>
      </React.Suspense>
    );
  }


  // Exclusive initial welcome & access screen when unauthenticated (zero internal workspace DOM)
  if (accessDecision.screen === 'login') {
    return (
      <>
        <a href="#main-content" className="skip-link">
          Saltar al contenido principal
        </a>
        <AuthLanding
          mobileOwnerOnly={mobileOwnerShellActive}
          selectedProfile={mobileOwnerShellActive ? 'owner' : selectedLoginProfileRef.current}
          onSelectProfile={(profile) => {
            // Selection is an intent only, not a permission. No root update for normal toggles.
            selectedLoginProfileRef.current = profile;
          }}
          onEmailSignIn={handleGateEmailSignIn}
          onGoogleSignIn={handleGateGoogleSignIn}
          onPhoneProfilePrepare={(profile, displayNameHint) => {
            selectedLoginProfileRef.current = profile;
            if (typeof displayNameHint === 'string') {
              pendingSmsDisplayNameRef.current = displayNameHint.trim();
            }
            setAuthMessage('');
          }}
          onPhoneAuthFeedback={(msg) => setAuthMessage(msg)}
          onOpenCreateAccount={(profile) => openAuthModal('register', profile)}
          onOpenPasswordRecovery={(typedEmail) =>
            openAuthModal('recovery', selectedLoginProfileRef.current, typedEmail)
          }
        onOpenHelpCenter={() => setPilotHelpOpen(true)}
          signingIn={signingIn}
          authError={authMessage}
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        />
        <AuthRegistrationModal
          mobileOwnerOnly={mobileOwnerShellActive}
          open={authModalOpen}
          initialView={authModalView}
          initialAccountType={authModalAccountType}
          initialRecoveryEmail={authModalRecoveryEmail}
          currentUser={user}
          onClose={() => setAuthModalOpen(false)}
          onAuthFeedback={(msg) => setAuthMessage(msg)}
          onEmailVerifiedRefresh={handleRefreshEmailVerification}
          onVetApplicationSubmitted={() => setPortalMode('vet')}
        />
        <HelpCenterModal
          open={pilotHelpOpen}
          publishedLegalDocs={[]}
          onClose={() => setPilotHelpOpen(false)}
        />
        {authDiagnosticPanel}
      </>
    );
  }

  // Exclusive email verification screen for signed-in accounts whose email is not yet verified
  if (accessDecision.screen === 'email_verification' && user) {
    return (
      <>
        <header className="zoovio-header">
          <div className="zoovio-brand-lockup">
            <img
              src="/assets/zoovio-isotipo-transparent.png"
              alt="Isotipo oficial de Zoovio Pet"
              className="zoovio-brand-logo"
              referrerPolicy="no-referrer"
            />
            <span className="zoovio-brand">
              <span className="zoovio-brand-pet">Zoovio </span>
              <span className="zoovio-brand-pass">Pet</span>
            </span>
          </div>
          <div className="header-actions">
            {renderThemeToggle()}
            <button
              type="button"
              id="headerSignOutBtn"
              className="header-signout-btn"
              onClick={() => void handleSignOut()}
            >
              <LogOut size={16} aria-hidden="true" />
              <span>Cerrar sesión</span>
            </button>
          </div>
        </header>

        <main className="zoovio-main auth-verify-main" id="main-content" tabIndex={-1}>
          <section className="card auth-verify-screen-card" aria-labelledby="verifyEmailTitle">
            <div className="auth-verify-banner" role="alert">
              <MailCheck size={24} aria-hidden="true" />
              <div className="auth-verify-copy">
                <h1 id="verifyEmailTitle">Verifica tu correo electrónico para continuar</h1>
                <p>
                  Tu sesión está iniciada como{' '}
                  <strong>{user.email || user.phoneNumber || user.uid}</strong>, pero el acceso al
                  historial clínico, pasaportes y herramientas veterinarias permanece bloqueado hasta
                  confirmar tu dirección de correo.
                </p>
                {authMessage ? (
                  <p className="auth-feedback-info" role="status">
                    {authMessage}
                  </p>
                ) : null}
                <div className="controls">
                  <button
                    type="button"
                    className="pp-btn"
                    disabled={refreshingVerification}
                    onClick={() => void handleManualVerificationCheck()}
                  >
                    <RefreshCw size={15} aria-hidden="true" />
                    {refreshingVerification ? 'Comprobando…' : 'Ya verifiqué mi correo'}
                  </button>
                  {user.email ? (
                    <button
                      type="button"
                      className="pp-btn alt"
                      disabled={resendingVerification}
                      onClick={() => void handleResendVerificationEmail()}
                    >
                      {resendingVerification ? 'Reenviando…' : 'Reenviar correo de verificación'}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="pp-btn alt"
                    onClick={() =>
                      openAuthModal(
                        'register',
                        cloudUserProfile?.accountType === 'vet' ? 'vet' : selectedLoginProfileRef.current
                      )
                    }
                  >
                    Completar registro
                  </button>
                  <button
                    type="button"
                    className="pp-btn alt"
                    onClick={() => void handleSignOut()}
                  >
                    Cerrar sesión
                  </button>
                </div>
              </div>
            </div>
          </section>
          <AppFooter compact />
        </main>

        <AuthRegistrationModal
          open={authModalOpen}
          initialView={authModalView}
          initialAccountType={authModalAccountType}
          initialRecoveryEmail={authModalRecoveryEmail}
          currentUser={user}
          onClose={() => setAuthModalOpen(false)}
          onAuthFeedback={(msg) => setAuthMessage(msg)}
          onEmailVerifiedRefresh={handleRefreshEmailVerification}
          onVetApplicationSubmitted={() => setPortalMode('vet')}
        />
      </>
    );
  }


  const authorizedModules = getAuthorizedModules(accessDecision, isAdminUser);
  const activeModuleId = resolveActiveModuleId({
    adminConsoleOpen,
    tiendasOpen,
    isAdminUser,
    portalMode,
    ownerTab,
    expedienteViewMode,
    ownerIntentModule,
    vetSection: zoovioVetSection,
  });

  const handleSelectModule = (moduleId: ZoovioModuleId) => {
    if (moduleId === 'petbot_ia') {
      setPetBotTriggerNonce((prev) => prev + 1);
      return;
    }
    setPetBotTriggerNonce(0);
    if (petBotModuleOpen) {
      setPetBotMinimizeNonce((prev) => prev + 1);
    }
    if (moduleId === 'zoovio_admin') {
      if (!isAdminUser) return;
      setTiendasOpen(false);
      setAdminConsoleOpen(true);
      return;
    }
    setAdminConsoleOpen(false);
    if (moduleId === 'zoovio_tiendas') {
      setTiendasOpen(true);
      return;
    }
    setTiendasOpen(false);
    if (moduleId === 'zoovio_vet') {
      if (!accessDecision.canAccessVetWorkspace && !accessDecision.canSwitchPortals) return;
      setPortalMode('vet');
      setZoovioVetSection('dashboard');
      return;
    }
    if (moduleId === 'zoovio_health') {
      if (portalMode === 'vet' && accessDecision.canAccessVetWorkspace) {
        setZoovioVetSection('historia');
        scrollElementIntoViewCleanly('vetOverviewTitle');
        return;
      }
      if (!accessDecision.canAccessOwnerWorkspace) return;
      setHealthWorkspaceSection('resumen');
      handleSelectZoovioPetSection('expediente');
      return;
    }
    if (moduleId === 'zoovio_connect') {
      if (portalMode === 'vet' && accessDecision.canAccessVetWorkspace) {
        setFloatingVetChatOpen(false);
        setZoovioVetSection('seguimientos');
        scrollElementIntoViewCleanly('vetOverviewTitle');
        return;
      }
      if (!accessDecision.canAccessOwnerWorkspace) return;
      setOwnerIntentModule(null);
      setPortalMode('owner');
      handleSelectZoovioPetSection('reservas_chat');
      return;
    }
    if (!accessDecision.canAccessOwnerWorkspace) return;
    handleSelectZoovioPetSection('resumen');
    scrollElementIntoViewCleanly('activePetProfileSection');
  };

  const handleDrawerNavigateOwnerView = (
    target: OwnerWorkspaceTab | 'timeline' | 'records' | 'catalogo'
  ) => {
    if (!accessDecision.canAccessOwnerWorkspace) return;
    setPetBotTriggerNonce(0);
    if (petBotModuleOpen) {
      setPetBotMinimizeNonce((prev) => prev + 1);
    }
    setAdminConsoleOpen(false);
    setTiendasOpen(false);
    setPortalMode('owner');
    if (target === 'catalogo') {
      setOwnerIntentModule(null);
      navigateOwnerTab('reservas', 'catalogo');
      setCatalogOpenRequest(++catalogRequestSequence.current);
      return;
    }
    if (target === 'records' || target === 'timeline') {
      setOwnerCareTarget(null);
      if (currentPetSummary?.id) {
        setHealthDrawerRequest({
          petId: currentPetSummary.id,
          section: target === 'records' ? 'documentos' : 'historial',
        });
      }
      setOwnerIntentModule('zoovio_health');
      setZoovioPetSection('expediente');
      if (target === 'records') setExpedienteViewMode('records');
      navigateOwnerTab(target === 'records' ? 'inicio' : 'timeline');
      scrollElementIntoViewCleanly('expedienteSection');
      return;
    }
    if (target === 'inicio') {
      handleSelectZoovioPetSection('resumen');
      return;
    }
    setZoovioPetSection(mapOwnerTabToDefaultSection(target));
    navigateOwnerTab(target);
  };

  const floatingOwnerChatAccount = user?.uid || 'guest';
  const floatingOwnerChatOpen = floatingOwnerChatScope === floatingOwnerChatAccount && !petBotModuleOpen;
  const renderOwnerDirectChat = (
    pet: NonNullable<typeof currentPetSummary>,
    openNonce: number,
    interactionActive = true,
    floating = false,
  ) => (
    <DirectChatSection
      compactLayout
      openRequestNonce={openNonce}
      interactionActive={interactionActive}
      floating={floating}
      sharedComposer={{ drafts: ownerChatDrafts, setDrafts: setScopedOwnerChatDrafts, sendingRef: ownerChatSendingRef }}
      viewerRole="owner"
      currentUserUid={user?.uid}
      isCloudMode={isCloudMode}
      isOnline={isOnline}
      isSyncingOutbox={isSyncingOutbox}
      pendingCountByThread={pendingChatCounts}
      onTriggerSync={() => void flushOutboxNow(true)}
      threads={isCloudMode ? effectiveOwnerChatThreads : localChatThreads}
      selectedThreadId={effectiveOwnerThreadId}
      onSelectThread={setSelectedOwnerThreadId}
      messages={effectiveOwnerMessages}
      attachments={effectiveOwnerAttachments}
      messagesByThread={ownerMessagesByThread}
      readStateStorageKey={`owner_${user?.uid || 'guest'}`}
      getIdToken={getAuthIdToken}
      onTranscribeAttachment={handleTranscribeChatAttachment}
      clinics={effectiveOwnerClinics}
      appointments={effectiveOwnerAppointments}
      packets={isCloudMode ? ownerPackets : localPackets}
      activePetId={pet.id}
      activePetName={pet.name}
      onStartThreadWithClinic={async (clinic, petId, petName) =>
        ensureDirectChatThread(clinic, petId, petName, 'owner')
      }
      onSendMessage={handleSendDirectChatMessage}
      onToggleArchiveThread={(thr, archived) =>
        handleToggleArchiveChatThread(thr, archived, 'owner')
      }
      onMarkThreadRead={(thr) => handleMarkChatThreadRead(thr, 'owner')}
    />
  );

  const handleContextualUniversalSearch = () => { if (adminConsoleOpen) return; if (portalMode==='vet') window.dispatchEvent(new Event('zoovio-vet-search')); else setUniversalSearchOpen(true); };
  // Use only already-authorized workspace data. No global database lookups.
  const authorizedPetIdSet = new Set(displayedPets.map((p) => p.id));
  const canOpenMarketFromSearch = authorizedModules.some((m) => m.id === 'zoovio_tiendas');
  const universalSearchResults: ZoovioSearchResult[] = !universalSearchOpen ? [] : portalMode === 'owner' && accessDecision.canAccessOwnerWorkspace
    ? [
      ...buildOwnerSearchSections(handleSelectZoovioPetSection, () => handleDrawerNavigateOwnerView('catalogo')),
      ...(canOpenMarketFromSearch
        ? [{
            id: 'section:zoovio_market',
            group: 'Secciones',
            title: 'Zoovio Market',
            detail: 'Explora tiendas verificadas, productos, servicios y tus pedidos.',
            keywords: ['tienda', 'tiendas', 'comprar', 'productos', 'pedidos', 'carrito', 'alimento'],
            action: () => handleSelectModule('zoovio_tiendas'),
          }]
        : []),
      {
        id: 'section:ayuda',
        group: 'Secciones',
        title: 'Centro de ayuda',
        detail: 'Guías rápidas, preguntas frecuentes y soporte contextual.',
        keywords: ['ayuda', 'soporte', 'guia', 'preguntas', 'tutorial', 'contacto'],
        action: () => setPilotHelpOpen(true),
      },
      ...displayedPets.map((p) => ({
        id: 'pet:' + p.id,
        group: 'Mascotas',
        title: p.name,
        detail: [displaySpecies(p.species), p.birth || ''].filter(Boolean).join(' · '),
        keywords: [p.name, displaySpecies(p.species), p.birth || ''].filter(Boolean),
        action: () => {
          if (isCloudMode) setActiveCloudPetId(p.id);
          else setActiveLocalPetId(p.id);
          handleSelectZoovioPetSection('resumen');
        },
      })),
      ...predictiveSearchItems
        .filter((i) => authorizedPetIdSet.has(i.petId))
        .map((i) => ({
          id: 'record:' + i.key,
          group: i.kind === 'documento' ? 'Documentos' : 'Historial',
          title: i.title,
          detail: [i.petName, i.date, i.typeLabel].filter(Boolean).join(' · '),
          keywords: [i.petName, i.categoryLabel, i.typeLabel, i.clinic || '', i.fileName || '', i.statusLabel || ''].filter(Boolean),
          action: () => {
            if (!authorizedPetIdSet.has(i.petId)) return;
            if (isCloudMode) setActiveCloudPetId(i.petId);
            else setActiveLocalPetId(i.petId);
            handleSelectZoovioPetSection('expediente');
            if (i.kind === 'documento' && i.hasFile) handlePredictivePreviewDocument(i, i.petId);
            else handlePredictiveSelectItem(i, i.petId);
          },
        })),
      ...effectiveOwnerAppointments
        .filter((a) => authorizedPetIdSet.has(a.petId))
        .map((a) => ({
          id: 'appointment:' + a.id,
          group: 'Citas',
          title: a.reason,
          detail: [a.petName, a.requestedDate, a.clinicName].filter(Boolean).join(' · '),
          keywords: [a.petName, a.clinicName, a.status, a.requestedDate].filter(Boolean),
          action: () => {
            if (isCloudMode) setActiveCloudPetId(a.petId);
            else setActiveLocalPetId(a.petId);
            handleSelectZoovioPetSection('reservas_chat');
          },
        })),
    ] : [];

  const userRoleLabel = isAdminUser
    ? 'Administrador Zoovio Pet'
    : portalMode === 'store'
    ? 'Tienda · Zoovio Market'
    : portalMode === 'vet'
    ? institutionalMembership.membership
      ? `Zoovio Vet · ${institutionalMembership.authoritativeRole}`
      : 'Establecimiento veterinario'
    : 'Propietario de mascota';

  if (accessDecision.screen === 'store_workspace' && user) {
    return (
      <React.Suspense fallback={<WorkspaceLoading label="Cargando módulo de tienda…" />}>
        <StoreWorkspace
          userUid={user.uid}
          userLabel={user.displayName || user.email || user.phoneNumber || 'Tienda'}
          userSecondaryLabel={user.email || user.phoneNumber || ''}
          getIdToken={getAuthIdToken}
          onSignOut={() => void handleSignOut()}
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          authorizedModules={authorizedModules}
          canSwitchPortals={accessDecision.canSwitchPortals}
          canAccessOwnerWorkspace={accessDecision.canAccessOwnerWorkspace}
          canAccessVetWorkspace={accessDecision.canAccessVetWorkspace}
          onSwitchPortal={(nextMode) => {
            if (nextMode === 'owner' && !accessDecision.canAccessOwnerWorkspace) return;
            if (nextMode === 'vet' && !accessDecision.canAccessVetWorkspace && !accessDecision.canSwitchPortals) return;
            setAdminConsoleOpen(false);
            setTiendasOpen(nextMode === 'store');
            setPortalMode(nextMode);
          }}
          onSelectModule={handleSelectModule}
        onOpenHelpCenter={() => setPilotHelpOpen(true)}
          onOpenFeedbackModal={() => setPilotFeedbackOpen(true)}
        />
      </React.Suspense>
    );
  }

  return (
    <>
      {gmpQuotaExceeded ? (
        <div
          className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm"
          role="status"
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      ) : null}

      <a href="#main-content" className="skip-link">
        Saltar al contenido principal
      </a>

      <InstitutionalHeader
        authorizedModules={authorizedModules}
        activeModuleId={activeModuleId}
        onSelectModule={handleSelectModule}
        onToggleDrawer={() => {
          if (moduleDrawerDocked) {
            const nextCompact = !moduleDrawerCompactRef.current;
            moduleDrawerCompactRef.current = nextCompact;
            try { window.localStorage.setItem('zoovio.navigation.compact', String(nextCompact)); }
            catch { /* optional navigation preference */ }
            setModuleDrawerCompact(nextCompact);
          } else {
            setModuleDrawerOpen((prev) => !prev);
          }
        }}
        drawerOpen={moduleDrawerDocked ? !moduleDrawerCompact : moduleDrawerExpanded}
        onOpenContextualSearch={
          accessDecision.screen === 'owner_workspace' || accessDecision.screen === 'vet_workspace'
            ? handleContextualUniversalSearch
            : undefined
        }
        contextualSearchLabel="Buscar en Zoovio PET"
        isOnline={isOnline}
        syncOutboxCount={syncOutbox.length}
        showAlerts={Boolean(user && isEmailVerified)}
        unreadAlertsCount={contextAlertsEnabled ? contextualUnreadCount : 0}
        activeConditionAlertsCount={0}
        onOpenAlerts={() => setPushAlertsOpen(true)}
        canSwitchPortals={accessDecision.canSwitchPortals}
        canAccessOwnerWorkspace={accessDecision.canAccessOwnerWorkspace}
        canAccessVetWorkspace={accessDecision.canAccessVetWorkspace}
        canAccessStoreWorkspace={accessDecision.canAccessStoreWorkspace}
        portalMode={portalMode}
        onSwitchPortal={(nextMode) => {
          if (nextMode === 'owner' && !accessDecision.canAccessOwnerWorkspace) return;
          if (nextMode === 'vet' && !accessDecision.canAccessVetWorkspace && !accessDecision.canSwitchPortals) return;
          if (nextMode === 'store' && !accessDecision.canAccessStoreWorkspace) return;
          setPetBotTriggerNonce(0);
          if (petBotModuleOpen) {
            setPetBotMinimizeNonce((prev) => prev + 1);
          }
          setAdminConsoleOpen(false);
          setTiendasOpen(nextMode === 'store');
          setPortalMode(nextMode);
        }}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        userDisplayName={cloudUserProfile?.displayName || user?.displayName || 'Mi cuenta'}
        userSecondaryLabel={user?.email || user?.phoneNumber || ''}
        userRoleLabel={userRoleLabel}
        activePetName={portalMode === 'owner' ? currentPetSummary?.name : undefined}
        activePetSpeciesLabel={portalMode === 'owner' && currentPetSummary ? displaySpecies(currentPetSummary.species) : undefined}
        onOpenActivePet={portalMode === 'owner' && currentPetSummary ? () => handleSelectZoovioPetSection('mascotas') : undefined}
        isAdminUser={isAdminUser}
        onOpenProfile={mobileOwnerShellActive && cloudUserProfile?.accountType === 'owner' ? () => setOwnerProfileOpen(true) : undefined}
        onOpenHelpCenter={() => setPilotHelpOpen(true)}
        onOpenFeedbackModal={() => setPilotFeedbackOpen(true)}
        onOpenSetupWizard={() => setPilotSetupOpen(true)}
        onStartGuidedTour={() => {
          setPilotTourStepIndex(0);
          setPilotTourOpen(true);
        }}
        onSignOut={() => void handleSignOut()}
      />

      <UniversalSearchModal
        open={universalSearchOpen && !adminConsoleOpen && !tiendasOpen && portalMode === 'owner'}
        onClose={() => setUniversalSearchOpen(false)}
        results={universalSearchResults}
        scopeKey="owner"
        ariaLabel="Buscar en Zoovio PET"
        placeholder="Busca mascotas, historial, documentos, citas, Market o secciones"
      />

      <ModuleDrawer
        petBotOpen={petBotModuleOpen}
        open={moduleDrawerOpen}
        onClose={() => setModuleDrawerOpen(false)}
        compactPreference={moduleDrawerCompact}
        authorizedModules={authorizedModules}
        activeModuleId={activeModuleId}
        portalMode={portalMode}
        ownerTab={ownerTab}
        ownerConnectView={ownerConnectView}
        expedienteViewMode={expedienteViewMode}
        activeZoovioPetSection={zoovioPetSection}
        onSelectZoovioPetSection={handleSelectZoovioPetSection}
        activeZoovioVetSection={zoovioVetSection}
        adminPermissions={adminPermissions}
        activeAdminSection={adminConsoleSection}
        onSelectAdminSection={(section) => {
          if (!isAdminUser) return;
          setPetBotTriggerNonce(0);
          if (petBotModuleOpen) {
            setPetBotMinimizeNonce((prev) => prev + 1);
          }
          setTiendasOpen(false);
          setAdminConsoleOpen(true);
          setAdminConsoleSection(section);
          scrollElementIntoViewCleanly('zoovioAdminTitle');
        }}
        onSelectZoovioVetSection={(sec) => {
          setPetBotTriggerNonce(0);
          if (petBotModuleOpen) {
            setPetBotMinimizeNonce((prev) => prev + 1);
          }
          setAdminConsoleOpen(false);
          setTiendasOpen(false);
          setPortalMode('vet');
          setZoovioVetSection(sec);
          scrollElementIntoViewCleanly(sec === 'adopciones' ? 'zaHeading' : 'vetOverviewTitle');
        }}
        unreadChatCount={ownerUnreadChatCount}
        onNavigateOwnerView={handleDrawerNavigateOwnerView}
        onSelectModule={handleSelectModule}
        onOpenHelpCenter={() => setPilotHelpOpen(true)}
        onOpenFeedbackModal={() => setPilotFeedbackOpen(true)}
        onOpenSetupWizard={() => setPilotSetupOpen(true)}
        onStartGuidedTour={() => {
          setPilotTourStepIndex(0);
          setPilotTourOpen(true);
        }}
        userDisplayName={user?.displayName || 'Mi cuenta'}
        userRoleLabel={userRoleLabel}
      />

      <main className="zoovio-main zoovio-workspace-main" id="main-content" tabIndex={-1}>
        <WorkspaceMotion route={[activeModuleId, portalMode, portalMode === "vet" ? zoovioVetSection : zoovioPetSection, ownerTab, expedienteViewMode, adminConsoleOpen, adminConsoleSection, tiendasOpen].join(":")} />
        {user && userClinicInvites.some((inv) => inv.status === 'pendiente') ? (
          <section className="card zv-vet-invite-inbox" role="region" aria-label="Invitaciones clínicas pendientes">
            {userClinicInvites
              .filter((inv) => inv.status === 'pendiente')
              .map((inv) => (
                <div key={inv.id} className="bar">
                  <div>
                    <strong>Invitación institucional pendiente · {inv.clinicName}</strong>
                    <p className="muted">
                      Invitado por {inv.invitedByName} como rol <strong>{inv.role}</strong>.
                    </p>
                  </div>
                  <div className="controls">
                    <button
                      type="button"
                      className="pp-btn"
                      onClick={() => void handleRespondClinicInvite(inv, 'aceptada')}
                    >
                      Aceptar vinculación
                    </button>
                    <button
                      type="button"
                      className="pp-btn alt"
                      onClick={() => void handleRespondClinicInvite(inv, 'rechazada')}
                    >
                      Rechazar
                    </button>
                  </div>
                </div>
              ))}
          </section>
        ) : null}

        {accessDecision.screen === 'vet_status_gate' && user ? (
          <VetWorkspaceSection
            signedIn={true}
            isOnline={isOnline}
            isSyncingOutbox={isSyncingOutbox}
            pendingCountByThread={pendingChatCounts}
            onTriggerSync={() => void flushOutboxNow(true)}
            canActivateClinic={false}
            vetApprovalStatus={effectiveVetApprovalStatus}
            vetRegistration={cloudVetRegistration || linkedVetRegistration}
            userAccountType={cloudUserProfile?.accountType || null}
            isAdminUser={isAdminUser}
            institutionalMembership={institutionalMembership}
            clinicMemberships={clinicRosterMemberships}
            clinicInvites={[...clinicRosterInvites, ...userClinicInvites]}
            onInviteStaff={handleInviteClinicMember}
            onRespondInvite={handleRespondClinicInvite}
            onUpdateStaffMembership={handleUpdateClinicMembership}
            onOpenVetOnboarding={() => openAuthModal('register', 'vet')}
            onSwitchToOwner={
              accessDecision.canAccessOwnerWorkspace ? () => setPortalMode('owner') : undefined
            }
            onSignOut={handleSignOut}
            userUid={user.uid}
            userName={user.displayName || 'Clínica Veterinaria'}
            clinics={effectiveVetClinics}
            clinicServices={effectiveVetServices}
            appointments={vetAppointments}
            packets={isCloudMode ? vetPackets : localPackets}
            chatThreads={effectiveVetThreads}
            activeThreadMessages={effectiveVetMessages}
            activeThreadAttachments={effectiveVetAttachments}
            messagesByThread={vetMessagesByThread}
            readStateStorageKey={`vet_${user.uid}`}
            getIdToken={getAuthIdToken}
            onTranscribeAttachment={handleTranscribeChatAttachment}
            selectedThreadId={effectiveVetThreadId}
            onSelectThread={setSelectedVetThreadId}
            ownedPetIds={cloudPets.map((p) => p.id)}
            onRefreshSeedFeedback={(msg) => setStatusMessage(msg)}
            onCreateService={handleCreateService}
            onToggleServiceActive={handleToggleServiceActive}
            onEditService={handleEditService}
            onDeleteService={handleDeleteService}
            onConfirmAppointment={handleConfirmAppointment}
            onRescheduleAppointment={handleRescheduleAppointment}
            onCancelAppointment={handleCancelAppointment}
            onCompleteAppointment={handleCompleteAppointment}
            onMarkPacketReviewed={handleMarkPacketReviewed}
            onSendDirectChatMessage={handleSendDirectChatMessage}
            onToggleArchiveChatThread={(thr, archived) =>
              handleToggleArchiveChatThread(thr, archived, 'vet')
            }
            onMarkChatThreadRead={(thr) => handleMarkChatThreadRead(thr, 'vet')}
            onContactAdoptionByChat={handleOpenAdoptionChat}
          />
        ) : (
          <>
            <section className="hero hero-compact">
              <div className="hero-compact-row">
                <div>
                  <div className="tag">
                    {adminConsoleOpen && isAdminUser
                      ? 'Módulo Zoovio Admin · Administración interna'
                      : portalMode === 'store'
                      ? 'Zoovio Market · Portal de Tiendas y Comercios Aliados'
                      : tiendasOpen
                      ? 'Zoovio Market · Productos y servicios para mascotas'
                      : portalMode === 'vet'
                      ? 'Zoovio Vet · Portal de Clínica Veterinaria'
                      : 'Zoovio Pet · Historial veterinario de tu mascota'}
                  </div>
                  <h1>
                    {portalMode === 'store'
                      ? 'Tu tienda en Zoovio Market.'
                      : tiendasOpen
                      ? 'Todo para consentir a tu mascota.'
                      : portalMode === 'vet'
                      ? 'Agenda y pacientes al día.'
                      : 'Su historia, en orden.'}
                  </h1>
                </div>
                <p className="muted hero-compact-session">
                  Sesión:{' '}
                  <strong>{user?.displayName || user?.email || user?.phoneNumber}</strong> ·{' '}
                  {userRoleLabel}
                </p>
              </div>
              <p className="hero-compact-desc">
                {adminConsoleOpen && isAdminUser
                  ? 'Supervisa solicitudes empresariales, documentos de soporte y habilitación de privilegios clínicos.'
                  : portalMode === 'store'
                  ? 'Administra tu catálogo, inventario, pedidos y entregas sin acceso a historiales clínicos.'
                  : tiendasOpen
                  ? 'Comida, ropa, accesorios, descanso y servicios no veterinarios en tiendas especializadas.'
                  : portalMode === 'vet'
                  ? 'Toda tu actividad clínica en un solo lugar: pacientes, citas e historiales de salud.'
                  : 'La salud y el historial de tu mascota, organizada en un solo lugar.'}
              </p>
            </section>

            <div className="sync-status-bar">
              <p id="sync" role="status">
                {syncText}
                {syncErrorNotice ? ` · ${syncErrorNotice}` : ''}
              </p>
              {user && isEmailVerified && syncOutbox.length > 0 ? (
                <button
                  type="button"
                  id="syncOutboxNowBtn"
                  className="pp-btn alt sync-now-btn"
                  disabled={isSyncingOutbox}
                  onClick={() => void flushOutboxNow(true)}
                >
                  <RefreshCw
                    size={14}
                    className={isSyncingOutbox ? 'petbot-spin' : undefined}
                    aria-hidden="true"
                  />
                  <span>{isSyncingOutbox ? 'Sincronizando…' : 'Sincronizar ahora'}</span>
                </button>
              ) : null}
            </div>

            <div>
              {adminConsoleOpen && isAdminUser && user ? (
                <div className="portal-transition-panel" data-workspace-content>
                  <React.Suspense fallback={<WorkspaceLoading label="Cargando consola administrativa…" />}>
                  <AdminConsoleView
                    adminUid={user.uid}
                    adminEmail={user.email || user.phoneNumber || user.uid}
                    adminRole={adminRole}
                    adminPermissions={adminPermissions}
                    activeSection={adminConsoleSection}
                    onSelectSection={setAdminConsoleSection}
                    getIdToken={getAuthIdToken}
                  />
                  </React.Suspense>
                </div>
              ) : tiendasOpen || accessDecision.screen === 'store_workspace' ? (
                <div className="portal-transition-panel" data-workspace-content>
                  <React.Suspense fallback={<WorkspaceLoading label="Cargando Zoovio Market…" />}>
                    <ZoovioTiendasWorkspace
                      key={accessDecision.screen === 'store_workspace' ? 'store-portal' : 'market-buyer'}
                      defaultTab={accessDecision.screen === 'store_workspace' ? 'proveedores' : 'catalogo'}
                      storePortalOnly={accessDecision.screen === 'store_workspace'}
                      activePetName={accessDecision.screen === 'store_workspace' ? undefined : currentPetSummary?.name}
                      activePetSpecies={accessDecision.screen === 'store_workspace' ? undefined : currentPetSummary?.species}
                      activePetBirth={accessDecision.screen === 'store_workspace' ? undefined : currentPetSummary?.birth}
                      activePetWeightKg={accessDecision.screen === 'store_workspace' ? undefined : currentPetSummary?.weightKg}
                      healthProfile={
                        accessDecision.screen === 'store_workspace' || !currentPetSummary
                          ? null
                          : {
                              petId: currentPetSummary.id,
                              petName: currentPetSummary.name,
                              species: currentPetSummary.species,
                              birth: currentPetSummary.birth,
                              weightKg: currentPetSummary.weightKg,
                            }
                      }
                      userDisplayName={user?.displayName || undefined}
                      userUid={user?.uid}
                      getIdToken={getAuthIdToken}
                      onOpenShoppingAi={() => setPetBotTriggerNonce((n) => n + 1)}
                      onShoppingContextChange={setMarketShoppingContext}
                      canAccessStoreWorkspace={accessDecision.canAccessStoreWorkspace}
                      onOpenStoreWorkspace={() => {
                        if (!accessDecision.canAccessStoreWorkspace) return;
                        setAdminConsoleOpen(false);
                        setTiendasOpen(true);
                        setPortalMode('store');
                      }}
                      onStatusMessage={(msg) => setStatusMessage(msg)}
                    />
                  </React.Suspense>
                </div>
              ) : accessDecision.screen === 'vet_workspace' && user ? (
                <div className="portal-transition-panel">
                  <div className="vet-workspace-stack">
                    <VetWorkspaceSection
                      signedIn={true}
                      verifiedAccount={isEmailVerified}
                      petBotToolsHost={petBotToolsHost}
                      onPetBotToolsNavigate={() => setPetBotMinimizeNonce(n => n + 1)}
                      vetChatDock={vetChatDock}
                      vetChatOpen={floatingVetChatOpen && !petBotModuleOpen}
                      onOpenVetChat={() => {
                        if (petBotModuleOpen) setPetBotMinimizeNonce(nonce => nonce + 1);
                        setFloatingVetChatOpen(true);
                      }}
                      onMinimizeVetChat={() => setFloatingVetChatOpen(false)}
                      isOnline={isOnline}
                      isSyncingOutbox={isSyncingOutbox}
                      pendingCountByThread={pendingChatCounts}
                      onTriggerSync={() => void flushOutboxNow(true)}
                      canActivateClinic={canActivateVetClinic}
                      vetApprovalStatus={effectiveVetApprovalStatus}
                      vetRegistration={cloudVetRegistration || linkedVetRegistration}
                      userAccountType={cloudUserProfile?.accountType || null}
                      isAdminUser={isAdminUser}
                      institutionalMembership={institutionalMembership}
                      clinicMemberships={clinicRosterMemberships}
                      clinicInvites={[...clinicRosterInvites, ...userClinicInvites]}
                      onInviteStaff={handleInviteClinicMember}
                      onRespondInvite={handleRespondClinicInvite}
                      onUpdateStaffMembership={handleUpdateClinicMembership}
                      onRectifyMedicationPlan={handleRectifyMedicationPlan}
                      onLinkProvisionalPatient={handleLinkProvisionalPatient}
                      knownPetsForDuplicates={vetAllClinicalPets}
                      onOpenVetOnboarding={() => openAuthModal('register', 'vet')}
                      onSwitchToOwner={
                        accessDecision.canAccessOwnerWorkspace
                          ? () => setPortalMode('owner')
                          : undefined
                      }
                      onSignOut={handleSignOut}
                      userUid={user.uid}
                      userName={user.displayName || 'Clínica Veterinaria'}
                      clinics={effectiveVetClinics}
                      clinicServices={effectiveVetServices}
                      appointments={vetAppointments}
                      packets={isCloudMode ? vetPackets : localPackets}
                      chatThreads={effectiveVetThreads}
                      activeThreadMessages={effectiveVetMessages}
                      activeThreadAttachments={effectiveVetAttachments}
                      messagesByThread={vetMessagesByThread}
                      readStateStorageKey={`vet_${user.uid}`}
                      getIdToken={getAuthIdToken}
                      onTranscribeAttachment={handleTranscribeChatAttachment}
                      selectedThreadId={effectiveVetThreadId}
                      onSelectThread={setSelectedVetThreadId}
                      ownedPetIds={cloudPets.map((p) => p.id)}
                      onRefreshSeedFeedback={(msg) => setStatusMessage(msg)}
                      onCreateService={handleCreateService}
                      onToggleServiceActive={handleToggleServiceActive}
            onEditService={handleEditService}
            onDeleteService={handleDeleteService}
                      onConfirmAppointment={handleConfirmAppointment}
                      onRescheduleAppointment={handleRescheduleAppointment}
                      onCancelAppointment={handleCancelAppointment}
                      onCompleteAppointment={handleCompleteAppointment}
                      onMarkPacketReviewed={handleMarkPacketReviewed}
                      onSendDirectChatMessage={handleSendDirectChatMessage}
                      onToggleArchiveChatThread={(thr, archived) =>
                        handleToggleArchiveChatThread(thr, archived, 'vet')
                      }
                      onMarkChatThreadRead={(thr) => handleMarkChatThreadRead(thr, 'vet')}
                      ownedPets={cloudPets}
                      grantedPets={grantedCloudPets}
                      grantsByPetId={vetActiveGrantsByPetId}
                      accessRequests={effectiveVetAccessRequests}
                      passportsByPetId={vetPassportsByPetId}
                      addendaByRecordId={mergedAddendaByRecordId}
                      healthAuditLogs={vetCombinedAuditLogs}
                      clinicVetOps={effectiveVetOps}
                      chatOpenRequestNonce={vetChatOpenRequest}
                      onChatOpenRequestHandled={() => setVetChatOpenRequest(0)}
                      activeSection={zoovioVetSection}
                      onSelectSection={setZoovioVetSection}
                      onSaveVetOp={handleSaveVetOp}
                      onDeleteVetOp={handleDeleteVetOp}
                      onEmitAudit={(auditInput) =>
                        appendHealthAuditEvent({
                          ...auditInput,
                          actorRole: 'vet',
                        })
                      }
                      onRecordKardexAdmin={handleRecordKardexAdmin}
                      weightPointsByPet={weightPointsByPet}
                      timelineEventsByPet={timelineEventsByPet}
                      clinicTheme={theme}
                      medicationPlans={vetCombinedMedPlans}
                      doseLogs={vetCombinedDoseLogs}
                      ownerAdherenceLogs={effectiveVetAdherenceLogs}
                      treatmentEvents={unifiedTreatmentEvents}
                      savingManualWeight={savingManualWeight}
                      onAddManualWeightCheckpoint={handleAddManualWeightCheckpoint}
                      onLogTimelineEvent={async (petId, draft) => {
                        if (petId.startsWith('prov_')) {
                          await handleSaveVetOp({
                            opType: 'clinical_config',
                            opDate: draft.date,
                            title: `Nota provisional: ${draft.title.trim().slice(0, 80)}`,
                            status: 'registrado',
                            petId,
                            payload: { kind: 'provisional_clinical_note', ...draft },
                          });
                          return;
                        }
                        await handleLogTimelineEvent(draft, petId);
                      }}
                      onCreateMedicationPlan={handleCreateMedicationPlan}
                      onUpdateMedicationPlanStatus={handleUpdateMedicationPlanStatus}
                      onToggleDoseTaken={handleToggleDoseTaken}
                      onCreateAccessRequest={handleCreateAccessRequest}
                      onOpenAddendumModal={handleOpenAddendumModalForTimelineEvent}
                      onVerifyPendingRecord={handleVerifyPendingRecord}
                      onOpenVetDocumentDialog={(petId, category, sourceDocId) => {
                        if (sourceDocId) {
                          const targetPet = vetAllClinicalPets.find((p) => p.id === petId);
                          const petDocs = vetCombinedDataByPet[petId]?.docs || [];
                          const petRecs = vetCombinedDataByPet[petId]?.records || [];
                          const entries = targetPet
                            ? buildCloudUnifiedEntries(targetPet.id, targetPet.name, petDocs, petRecs)
                            : [];
                          const matched = entries.find((e) => e.id === sourceDocId) || null;
                          openDocumentDialog(matched, category, petId);
                        } else {
                          openDocumentDialog(null, category || 'Vacuna', petId);
                        }
                      }}
                    />
                  </div>
                </div>
              ) : showWorkspace && currentPetSummary ? (
                <div className="portal-transition-panel">
              {/* 1. ALWAYS FIRST: Active Pet Profile & Quick Switcher (always visible at top across tabs) */}
              <section
                className="card active-pet-profile-card"
                id="activePetProfileSection"
                aria-labelledby="activePetProfileTitle"
              >
                <div className="bar">
                  <div className="active-pet-hero-identity">
                    <div className="active-pet-avatar-col">
                      {currentPetSummary.photoUrl ? (
                        <img
                          src={currentPetSummary.photoUrl}
                          alt={`Foto de ${currentPetSummary.name}`}
                          className="pet-profile-photo"
                        />
                      ) : (
                        <div className="pet-profile-photo-placeholder" aria-hidden="true">
                          <AvatarInitial name={currentPetSummary.name} />
                        </div>
                      )}
                      <button
                        type="button"
                        id="uploadPetPhotoBtn"
                        className="pp-btn alt active-pet-photo-btn"
                        onClick={() => setPhotoModalOpen(true)}
                      >
                        <Camera size={14} aria-hidden="true" />
                        Subir foto
                      </button>
                    </div>
                    <div className="active-pet-title-col">
                      <span className="active-pet-kicker">Perfil activo de la mascota</span>
                      <div className="zv-pet-name-with-badge">
                        <h2 id="activePetProfileTitle">{currentPetSummary.name}</h2>
                        <PetProfileBadge key={currentPetSummary.id} />
                      </div>
                      <p className="muted completeness-meta tabular-nums" id="profile">
                        {[
                          displaySpecies(currentPetSummary.species),
                          currentPetSummary.birth,
                          formatWeightKg(growthHistory.latestWeightKg),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      {activeCompletenessReport ? (
                        <div className="premium-profile-progress">
                          <span>Completitud del expediente</span>
                          <strong>{activeCompletenessReport.percentage}%</strong>
                          <progress aria-label="Completitud del expediente" max={100} value={activeCompletenessReport.percentage} />
                        </div>
                      ) : null}
                      {activePetAlert ? (
                        <p className="vaccine-alert-inline" role="status">
                          {activePetAlert.reasons.join(' · ')}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="controls">
                    <button type="button" className="pp-btn alt" onClick={()=>handleSelectZoovioPetSection('expediente')}>Ficha sanitaria</button>
                    <button
                      type="button"
                      id="quickEmergencyQrBtn"
                      className="pp-btn quick-access-emergency-btn"
                      disabled={creatingEmergencyQr}
                      onClick={() => void handleOpenQuickEmergencyQr()}
                    >
                      <QrCode size={16} aria-hidden="true" />
                      QR de emergencia
                    </button>
                    <button
                      type="button"
                      className="pp-btn alt"
                      aria-current={ownerTab === 'pasaporte' ? 'page' : undefined}
                      onClick={() => handleSelectZoovioPetSection('pasaporte')}
                    >
                      <IdCard size={16} aria-hidden="true" />
                      Identificación QR
                    </button>
                    <button
                      type="button"
                      id="copyPetSummary"
                      className="pp-btn alt"
                      onClick={() => void handleOpenQuickSummary()}
                    >
                      Resumen rápido
                    </button>
                    <button
                      type="button"
                      id="addPet"
                      className="pp-btn alt"
                      onClick={openPetDialog}
                    >
                      <Plus size={16} aria-hidden="true" />
                      Nueva mascota
                    </button>
                  </div>
                </div>

                <div className="active-pet-profile-grid active-pet-profile-grid--single">
                  <div className="active-pet-profile-controls">
                    <label className="pp-label active-pet-select-label">
                      Cambiar mascota activa
                      <select
                        className={`pp-select ${activePetAlert ? 'pp-select-alert' : ''}`}
                        id="pets"
                        value={currentPetSummary.id}
                        onChange={(e) => {
                          if (isCloudMode) setActiveCloudPetId(e.target.value);
                          else setActiveLocalPetId(e.target.value);
                        }}
                      >
                        {displayedPets.map((item) => {
                          const hasAlert = vaccineAlertsByPetId.has(item.id);
                          return (
                            <option key={item.id} value={item.id}>
                              {hasAlert ? `${item.name} (Alerta vacuna)` : item.name}
                            </option>
                          );
                        })}
                      </select>
                    </label>

                    <section className="pet-overview-disclosure" aria-labelledby="petOverviewHeading">
                      <h3 id="petOverviewHeading" className="pet-overview-heading">Ver y completar perfiles ({displayedPets.length})</h3>
                      <div className="pet-overview-grid">
                      {displayedPets.map((item) => {
                        const report = buildCompletenessForPet(item.id);
                        const hasAlert = vaccineAlertsByPetId.has(item.id);
                        const isActive = item.id === currentPetSummary.id;
                        const photo = isCloudMode
                          ? cloudPets.find((p) => p.id === item.id)?.photoUrl
                          : localPets.find((p) => p.id === item.id)?.photoUrl;
                        return (
                          <div
                            key={item.id}
                            className={`pet-overview-card ${isActive ? 'active' : ''} ${
                              hasAlert ? 'has-alert' : ''
                            }`}
                          >
                            <div className="pet-overview-head">
                              {photo ? (
                                <img
                                  src={photo}
                                  alt={`Foto de ${item.name}`}
                                  className="pet-overview-avatar"
                                />
                              ) : (
                                <div className="pet-overview-avatar-fallback" aria-hidden="true">
                                  <AvatarInitial name={item.name} />
                                </div>
                              )}
                              <div className="pet-overview-copy">
                                <div className="zv-pet-name-with-badge">
                                  <strong>{item.name}</strong>
                                  <PetProfileBadge />
                                </div>
                                <p className="pet-overview-meta tabular-nums">
                                  {displaySpecies(item.species)} · Expediente {report.percentage}%
                                </p>
                              </div>
                            </div>

                            <div className="controls">
                              <button
                                type="button"
                                className={`pp-btn ${isActive ? '' : 'alt'}`}
                                onClick={() => {
                                  if (isCloudMode) setActiveCloudPetId(item.id);
                                  else setActiveLocalPetId(item.id);
                                }}
                              >
                                {isActive ? 'Activa' : 'Seleccionar'}
                              </button>
                              <button
                                type="button"
                                className="pp-btn alt"
                                onClick={() => {
                                  if (isCloudMode) setActiveCloudPetId(item.id);
                                  else setActiveLocalPetId(item.id);
                                  openProgressiveWizard('edit', 2);
                                }}
                              >
                                Completar
                              </button>
                            </div>
                          </div>
                        );
                      })}
                      </div>
                    </section>
                  </div>
                </div>
              </section>

              {petVaccineAlerts.length > 0 ? (
                <section
                  className="vaccine-alert-panel"
                  id="vaccineNotifications"
                  role="region"
                  aria-label="Notificaciones de vacunas"
                >
                  <p className="vaccine-alert-heading">
                    Alertas de vacunación ({petVaccineAlerts.length}{' '}
                    {petVaccineAlerts.length === 1 ? 'mascota' : 'mascotas'})
                  </p>
                  <p className="vaccine-alert-subtitle">
                    Mascotas con vacunas pendientes o próximas a vencer en los próximos 30 días.
                    Selecciona una para ver su historial:
                  </p>
                  <div className="vaccine-alert-list">
                    {petVaccineAlerts.map((alert) => (
                      <button
                        key={alert.petId}
                        type="button"
                        className={`vaccine-alert-pet-btn ${
                          currentPetSummary.id === alert.petId ? 'active' : ''
                        }`}
                        onClick={() => {
                          if (isCloudMode) setActiveCloudPetId(alert.petId);
                          else setActiveLocalPetId(alert.petId);
                        }}
                      >
                        <span className="vaccine-alert-pet-name">{alert.petName}</span>
                        <span className="vaccine-alert-pet-detail">
                          {alert.reasons.join(' · ')}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              ) : null}

              {!(zoovioPetSection === 'resumen' && ownerTab === 'inicio') && (
                <div className="zv-owner-current-pet">
                  <span className="zv-owner-current-pet-identity">
                    {currentPetSummary.photoUrl ? (
                      <img src={currentPetSummary.photoUrl} alt="" />
                    ) : (
                      <span aria-hidden="true"><AvatarInitial name={currentPetSummary.name} /></span>
                    )}
                    <span role="status">Mascota activa: <strong>{currentPetSummary.name}</strong></span>
                  </span>
                  <button type="button" className="pp-btn alt zv-qr-secondary" onClick={() => handleSelectZoovioPetSection('resumen')}>
                    Volver al inicio
                  </button>
                </div>
              )}

              <SecondarySectionTabs
                tabs={secondarySiblingTabs(zoovioPetSection, ZOOVIO_PET_SECONDARY_PARENT, ZOOVIO_PET_ALL_SECTIONS)}
                activeId={zoovioPetSection}
                onSelect={(section) => handleSelectZoovioPetSection(section)}
                extra={zoovioPetSection === 'reservas_chat' || zoovioPetSection === 'calendario' ? (
                  <button
                    type="button"
                    className="zv-vet-subtab"
                    onClick={() => handleDrawerNavigateOwnerView('catalogo')}
                  >
                    Catálogo de servicios
                  </button>
                ) : undefined}
              />

              {navState.visitedTabs.includes('inicio') ? (
                <div
                  className="workspace-tab-panel" data-workspace-content
                  hidden={ownerTab !== 'inicio'}
                  aria-hidden={ownerTab !== 'inicio'}
                >
                  {zoovioPetSection === 'resumen' ? (
                    <ZoovioPetDashboard clinicalFollowUps={ownerClinicalFollowUps} preferenceScope={user?.uid || "local"} sanitarySummary={activeZoovioHealthProfile?.sanitarySummary} nextAppointment={nextPatientAppointment(effectiveOwnerAppointments, currentPetSummary.id, localDateIso(new Date()))}
                      activePet={{
                        id: currentPetSummary.id,
                        name: currentPetSummary.name,
                        species: currentPetSummary.species,
                        birthDate: currentPetSummary.birth,
                        breed: activePetFullMeta?.breed,
                        sex: activePetFullMeta?.sex,
                        size: activePetFullMeta?.size,
                        neutered: activePetFullMeta?.neutered,
                        microchip: activePetFullMeta?.microchip,
                        color: activePetFullMeta?.color,
                        weightKg: growthHistory.latestWeightKg,
                        profileStatus: activePetFullMeta?.profileStatus || 'activo',
                        completenessPercent: activeCompletenessReport?.percentage ?? 0,
                        photoUrl: currentPetSummary.photoUrl,
                      }}
                      allPets={displayedPets.map((p) => {
                        const report = buildCompletenessForPet(p.id);
                        const cp = isCloudMode ? cloudPets.find((c) => c.id === p.id) : null;
                        const lp = !isCloudMode ? localPets.find((l) => l.id === p.id) : null;
                        return {
                          id: p.id,
                          name: p.name,
                          species: p.species,
                          weightKg: cp
                            ? cp.notes !== NO_WEIGHT_MARKER && cp.weightKg > 0
                              ? cp.weightKg
                              : undefined
                            : lp?.weightKg,
                          profileStatus: cp?.profileStatus || 'activo',
                          completenessPercent: report.percentage,
                          photoUrl: cp?.photoUrl || lp?.photoUrl,
                        };
                      })}
                      unitSystem={effectivePrivacySettings.unitSystem}
                      notifications={smartOwnerNotifications}
                      todayAppointments={effectiveOwnerAppointments.filter(
                        (a) =>
                          a.requestedDate === localDateIso(new Date()) &&
                          a.status !== 'cancelada' && a.status !== 'completada'
                      )}
                      activeMedPlans={effectiveMedPlans}
                      activeLostReports={effectiveLostReports.filter((r) => r.status === 'activo')}
                      latestHomeWeightKg={latestHomeWeightKg}
                      unreadChatCount={ownerUnreadChatCount}
                      onSelectPet={(petId) => {
                        if (isCloudMode) setActiveCloudPetId(petId);
                        else setActiveLocalPetId(petId);
                      }}
                      onNavigateSection={handleSelectZoovioPetSection}
                      onPreloadSection={preloadOwnerSection}
                      onOpenAppointment={id => {
                        handleSelectZoovioPetSection('reservas_chat', false);
                        setAppointmentRevealId(id);
                      }}
                      onOpenClinicalFollowUp={(target) => {
                        if (target.petId !== currentPetSummary.id) return;
                        setOwnerCareTarget(target);
                        handleSelectZoovioPetSection('expediente');
                      }}
                      onOpenPrepareConsult={() => {
                        if (!currentPetSummary) return;
                        setPrepareConsultSourcePetId(currentPetSummary.id);
                        setPrepareConsultOpen(true);
                      }}
                      ownerEntries={effectiveOwnerEntries}
                      digitalTwinContext={{
                        allergies: activePassport?.allergies,
                        noKnownAllergies: activePassport?.noKnownAllergies,
                        chronicConditions: activePassport?.chronicConditions,
                        permanentMedications: activePassport?.permanentMedications,
                        clinicalWeightPoints: growthHistory.points.map((pt) => ({
                          date: pt.date,
                          weightKg: pt.weightKg,
                          label: pt.label,
                          clinic: pt.clinic,
                        })),
                        historyEvents: allEntries
                          .filter((e) => !e.sample && Boolean(e.date))
                          .map((e) => {
                            const rawType = (e.typeLabel || '').toLowerCase();
                            const category: 'consulta' | 'vacuna' | 'examen' | 'procedimiento' | 'tratamiento' =
                              rawType.includes('vacuna')
                                ? 'vacuna'
                                : rawType.includes('examen') || rawType.includes('lab')
                                  ? 'examen'
                                  : rawType.includes('cirug') || rawType.includes('proced')
                                    ? 'procedimiento'
                                    : rawType.includes('trat') || rawType.includes('fórm') || rawType.includes('medic')
                                      ? 'tratamiento'
                                      : 'consulta';
                            return {
                              id: e.id,
                              date: e.date,
                              title: e.title,
                              category,
                              clinic: e.clinic,
                              verified: (e.statusLabel || '').toLowerCase().includes('verific'),
                            };
                          }),
                      }}
                      clinics={effectiveOwnerClinics}
                      clinicServices={effectiveOwnerServices}
                      appointments={effectiveOwnerAppointments}
                      onLogOwnerWeight={async (petId, date, payload: OwnerWeightPayload) => {
                        await handleSaveOwnerEntry({
                          petId,
                          entryType: 'owner_weight',
                          entryDate: date,
                          title: `Pesaje en casa: ${payload.weightKg} kg`,
                          payload,
                        });
                      }}
                      onLogWellnessEntry={async (petId, date, payload: WellnessLogPayload) => {
                        await handleSaveOwnerEntry({
                          petId,
                          entryType: 'wellness_log',
                          entryDate: date,
                          title: `Diario: ${payload.mood} · ${payload.appetite}`,
                          payload,
                        });
                      }}
                      onCreateAppointment={handleCreateAppointment}
                    />
                  ) : null}

                  {zoovioPetSection === 'mascotas' ? (
                    <PetManagementSection
                      pets={displayedPets.map((p) => {
                        const cp = isCloudMode ? cloudPets.find((c) => c.id === p.id) : null;
                        const lp = !isCloudMode ? localPets.find((l) => l.id === p.id) : null;
                        const pass = getPetPassportResolved(p.id);
                        return {
                          id: p.id,
                          name: p.name,
                          species: p.species,
                          breed: cp?.breed || lp?.breed || 'Por completar',
                          sex: cp?.sex || lp?.sex || 'Hembra',
                          birthDate: p.birth || 'Sin fecha',
                          birthDatePrecision: cp?.birthDatePrecision,
                          size: cp?.size,
                          color: cp?.color || '',
                          microchip: cp?.microchip || lp?.microchip || '',
                          neutered: Boolean(cp?.neutered ?? lp?.neutered),
                          habitualClinicName: pass.habitualClinicName,
                          profileStatus: cp?.profileStatus || 'activo',
                          photoUrl: cp?.photoUrl || lp?.photoUrl || '',
                          completenessPercent: buildCompletenessForPet(p.id).percentage,
                        };
                      })}
                      activePet={
                        activePetFullMeta
                          ? {
                              id: currentPetSummary.id,
                              name: currentPetSummary.name,
                              species: currentPetSummary.species,
                              breed: activePetFullMeta.breed || 'Por completar',
                              sex: activePetFullMeta.sex,
                              birthDate: activePetFullMeta.birthRaw || 'Sin fecha',
                              birthDatePrecision: activePetFullMeta.birthDatePrecision,
                              size: activePetFullMeta.size,
                              color: activePetFullMeta.color,
                              microchip: activePetFullMeta.microchip,
                              neutered: activePetFullMeta.neutered,
                              habitualClinicName: activePassport?.habitualClinicName || '',
                              profileStatus: activePetFullMeta.profileStatus,
                              photoUrl: currentPetSummary.photoUrl,
                              completenessPercent: activeCompletenessReport?.percentage ?? 0,
                            }
                          : null
                      }
                      activePassport={activePassport}
                      correctionEntries={effectiveOwnerEntries.filter(
                        (e) => e.entryType === 'id_correction_request'
                      )}
                      sentCollaborators={effectiveOwnedCollaborators}
                      receivedCollaboratorInvites={effectiveReceivedCollaborators}
                      onSelectPet={(petId) => {
                        if (isCloudMode) setActiveCloudPetId(petId);
                        else setActiveLocalPetId(petId);
                      }}
                      onOpenNewPetModal={openPetDialog}
                      onOpenEditPetModal={(step) => openProgressiveWizard('edit', step)}
                      onUpdatePetExtendedMeta={handleUpdatePetExtendedMeta}
                      onSubmitIdCorrectionRequest={handleSubmitIdCorrectionRequest}
                      onInviteCollaborator={handleInviteCollaborator}
                      onRevokeCollaborator={handleRevokeCollaborator}
                      onRespondCollaboratorInvite={handleRespondCollaboratorInvite}
                      onOpenMarket={() => setTiendasOpen(true)}
                    />
                  ) : null}

                  {zoovioPetSection === 'prevencion' ? (
                    <>
                    <OwnerPreventiveHealthView
                      petId={currentPetSummary.id}
                      petName={currentPetSummary.name}
                      clinicalVaccines={allEntries
                        .filter(
                          (e) =>
                            !e.sample &&
                            (e.typeLabel === 'Vacuna' || e.rawRecord?.category === 'vacuna')
                        )
                        .map((e) => ({
                          id: e.id,
                          title: e.title,
                          date: e.date,
                          clinic: e.clinic || 'Sin clínica registrada',
                          nextDueDate: e.followUp,
                          verificationLabel: e.statusLabel,
                        }))}
                      upcomingAlerts={upcomingVaccineAlertsForOwners}
                      ownerDewormingEntries={effectiveOwnerEntries}
                      onSaveOwnerDeworming={async (petId, date, payload: DewormingOwnerPayload) => {
                        await handleSaveOwnerEntry({
                          petId,
                          entryType: 'deworming_owner',
                          entryDate: date,
                          title: `${payload.productName} (${payload.kind})`,
                          payload,
                        });
                      }}
                      onDeleteOwnerEntry={(entryId) => handleDeleteOwnerEntry(entryId)}
                      onScheduleVaccineConsult={() => {
                        handleSelectZoovioPetSection('reservas_chat');
                      }}
                      onChatHabitualClinic={(topic) => void handleShareWellnessSummaryWithClinic(topic)}
                    />
                    <React.Suspense fallback={<WorkspaceLoading label="Cargando análisis de exámenes…" />}>
                      <SmartExamAnalysisPanel
                        portalMode="owner"
                        petId={currentPetSummary.id}
                        petName={currentPetSummary.name}
                        species={displaySpecies(currentPetSummary.species)}
                        labOrders={[]}
                        imagingStudies={[]}
                        defaultTab="interpretar"
                        getIdToken={async () => (auth.currentUser ? auth.currentUser.getIdToken() : null)}
                        onStatusFeedback={(msg) => setStatusMessage(msg)}
                      />
                    </React.Suspense>
                    <React.Suspense fallback={<WorkspaceLoading label="Cargando alertas predictivas…" />}>
                      <PredictiveAlertsPanel
                        portalMode="owner"
                        petId={currentPetSummary.id}
                        petName={currentPetSummary.name}
                        species={displaySpecies(currentPetSummary.species)}
                        birthDate={currentPetSummary.birth}
                        currentWeightKg={typeof currentPetSummary.weightKg === 'number' ? currentPetSummary.weightKg : null}
                        chronicConditions={activePassport?.chronicConditions}
                        timelineEvents={timelineEvents}
                        medicationPlans={effectiveMedPlans.filter((m) => m.petId === currentPetSummary.id)}
                        appointments={effectiveOwnerAppointments.filter((a) => a.petId === currentPetSummary.id)}
                        onAction={(kind) => {
                          if (kind === 'agendar') handleSelectZoovioPetSection('reservas_chat');
                          else if (kind === 'tratamiento') handleSelectZoovioPetSection('tratamientos');
                          else if (kind === 'examenes') handleSelectZoovioPetSection('prevencion');
                          else handleSelectZoovioPetSection('expediente');
                        }}
                      />
                    </React.Suspense>
                    </>
                  ) : null}

                  {zoovioPetSection === 'nutricion' || zoovioPetSection === 'peso_bienestar' ? (
                    <PetWellnessWorkspace
                      mode={zoovioPetSection}
                      petId={currentPetSummary.id}
                      petName={currentPetSummary.name}
                      unitSystem={effectivePrivacySettings.unitSystem}
                      vetWeightPoints={vetWeightReferencePoints}
                      ownerEntries={effectiveOwnerEntries}
                      onSaveNutritionPlan={async (petId, payload: NutritionPlanPayload) => {
                        await handleSaveOwnerEntry({
                          petId,
                          entryType: 'nutrition_plan',
                          entryDate: new Date().toISOString().slice(0, 10),
                          title: `Plan nutricional: ${payload.foodBrand}`,
                          payload,
                          fixedId: `nutplan_${petId}`,
                        });
                      }}
                      onLogNutritionIntake={async (petId, date, payload: NutritionLogPayload) => {
                        await handleSaveOwnerEntry({
                          petId,
                          entryType: 'nutrition_log',
                          entryDate: date,
                          title: `${payload.mealLabel} (${payload.gramsServed} g)`,
                          payload,
                        });
                      }}
                      onLogOwnerWeight={async (petId, date, payload: OwnerWeightPayload) => {
                        await handleSaveOwnerEntry({
                          petId,
                          entryType: 'owner_weight',
                          entryDate: date,
                          title: `Pesaje en casa: ${payload.weightKg} kg`,
                          payload,
                        });
                      }}
                      onLogWellnessEntry={async (petId, date, payload: WellnessLogPayload) => {
                        await handleSaveOwnerEntry({
                          petId,
                          entryType: 'wellness_log',
                          entryDate: date,
                          title: `Diario: ${payload.mood} · ${payload.appetite}`,
                          payload,
                        });
                      }}
                      onDeleteOwnerEntry={(entryId) => handleDeleteOwnerEntry(entryId)}
                      onShareWellnessSummaryWithClinic={handleShareWellnessSummaryWithClinic}
                    />
                  ) : null}

                  {zoovioPetSection === 'calendario' ? (
                    <CareCalendarNotificationsSection
                      clinicalFollowUps={ownerClinicalFollowUps}
                      onSelectPet={(petId) => { if (isCloudMode) setActiveCloudPetId(petId); else setActiveLocalPetId(petId); }}
                      activePetId={currentPetSummary.id}
                      activePetName={currentPetSummary.name}
                      petNamesById={petNamesById}
                      appointments={effectiveOwnerAppointments}
                      vaccineAlerts={upcomingVaccineAlertsForOwners}
                      medicationPlans={effectiveMedPlans}
                      ownerEntries={effectiveOwnerEntries}
                      notifications={smartOwnerNotifications}
                      pushPermission={isCloudMode ? getBrowserPermissionStatus() : guestPushPermission}
                      pushEnabled={Boolean(pushAlerts.activeSubscription)}
                      onEnablePush={isCloudMode ? () => pushAlerts.subscribe() : undefined}
                      onCreatePersonalReminder={async (
                        petId,
                        title,
                        payload: PersonalReminderPayload
                      ) => {
                        await handleSaveOwnerEntry({
                          petId,
                          entryType: 'personal_reminder',
                          entryDate: payload.dueDate,
                          title,
                          payload,
                        });
                      }}
                      onTogglePersonalReminderComplete={async (entry, completed) => {
                        const parsed = parseEntryPayload<PersonalReminderPayload>(entry, {
                          category: 'otro',
                          dueDate: entry.entryDate,
                          dueTime: '09:00',
                          repeatDays: 0,
                          completed: false,
                          notes: '',
                        });
                        await handleSaveOwnerEntry({
                          petId: entry.petId,
                          entryType: 'personal_reminder',
                          entryDate: entry.entryDate,
                          title: entry.title,
                          payload: { ...parsed, completed },
                          fixedId: entry.id,
                        });
                      }}
                      onDeleteOwnerEntry={(entryId) => handleDeleteOwnerEntry(entryId)}
                      onNavigateSection={handleSelectZoovioPetSection}
                    />
                  ) : null}

                  {zoovioPetSection === 'extraviada' ? (
                    <>
                    <LostPetEmergencySection
                      activePetId={currentPetSummary.id}
                      activePetName={currentPetSummary.name}
                      activePetSpecies={currentPetSummary.species}
                      activePetBreed={activePetFullMeta?.breed || ''}
                      activePetPhotoUrl={currentPetSummary.photoUrl}
                      activePassport={activePassport}
                      lostReports={effectiveLostReports}
                      sightingsByReportId={effectiveSightingsByReportId}
                      clinics={effectiveOwnerClinics}
                      onCreateLostReport={handleCreateLostReport}
                      onMarkLostReportFound={handleMarkLostReportFound}
                      onOpenLostPublicPreview={openLostReportPublicPreview}
                      onOpenQuickEmergencyQr={() => void handleOpenQuickEmergencyQr()}
                      onContactClinicChat={async (clinic, contextNote) => {
                        await ensureDirectChatThread(
                          clinic,
                          currentPetSummary.id,
                          currentPetSummary.name,
                          'owner',
                          contextNote
                        );
                        navigateOwnerTab('chat');
                      }}
                      onGoToReservations={() => handleSelectZoovioPetSection('reservas_chat')}
                    />
                    {user ? (
                      <LostPetNetworkSection
                        role="owner"
                        userUid={user.uid}
                        userName={user.displayName || 'Propietario Zoovio'}
                      />
                    ) : null}
                    </>
                  ) : null}

                  {zoovioPetSection === 'adopciones' && user ? (
                    <AdoptionNetworkSection
                      userUid={user.uid}
                      publisherType="owner"
                      publisherName={cloudUserProfile?.displayName || user.displayName || 'Propietario Zoovio'}
                      onContactByChat={handleOpenAdoptionChat}
                    />
                  ) : null}

                  {zoovioPetSection === 'documentos_seguros' ? (
                    <DocumentsInsurancePrivacySection
                      key={currentPetWorkspaceScope}
                      petId={currentPetSummary.id}
                      petName={currentPetSummary.name}
                      userId={user?.uid || 'guest'}
                      isCloudMode={isCloudMode}
                      clinicalDocs={activePetDocumentsResolved}
                      getIdToken={getAuthIdToken}
                      ownerEntries={effectiveOwnerEntries}
                      privacySettings={effectivePrivacySettings}
                      onSaveInsurancePolicy={async (petId, payload: InsurancePolicyPayload) => {
                        await handleSaveOwnerEntry({
                          petId,
                          entryType: 'insurance_policy',
                          entryDate: payload.validUntil || new Date().toISOString().slice(0, 10),
                          title: `${payload.insurerName} · ${payload.policyNumber || payload.planName}`,
                          payload,
                        });
                      }}
                      onSaveOwnerVaultDocument={async (
                        petId,
                        date,
                        title,
                        payload: OwnerDocumentPayload
                      ) => {
                        await handleSaveOwnerEntry({
                          petId,
                          entryType: 'owner_document',
                          entryDate: date,
                          title,
                          payload,
                        });
                      }}
                      onDeleteOwnerEntry={handleDeleteOwnerEntry}
                      onSavePrivacySettings={handleSavePrivacySettings}
                      onExportFullPortabilityJson={handleExportFullPortabilityJson}
                    />
                  ) : null}

                  {zoovioPetSection === 'expediente' ? (
                  <>
                  {/* 2. SECOND: Acciones Rápidas Clínicas */}
                  <QuickClinicalActions
                    petName={currentPetSummary.name}
                    canEditWeight={weightWritePermission.allowed}
                    canEditVaccines={documentsClinicalPermission.allowed}
                    canSwitchToVetPortal={accessDecision.canAccessVetWorkspace}
                    onRegisterWeight={() => {
                      setHealthWorkspaceSection('peso');
                      setOwnerIntentModule('zoovio_health');
                      setExpedienteViewMode('timeline');
                      scrollElementIntoViewCleanly('expedienteSection');
                    }}
                    onAddVaccine={() => openDocumentDialog(null, 'Vacuna')}
                    onCreateClinicalSummary={() => setSummaryModalOpen(true)}
                    onSwitchToVetPortal={() => {
                      setAdminConsoleOpen(false);
                      setPortalMode('vet');
                    }}
                    onOpenClinicContact={() => navigateOwnerTab('chat')}
                  />

                  {ownerIntentModule === 'zoovio_health' &&
                  activeZoovioHealthProfile &&
                  activePetAsPetObj ? (
                    <section
                      id="expedienteSection"
                      className="zh-section-shell"
                      aria-label={`Zoovio Health · Expediente longitudinal de ${currentPetSummary.name}`}
                    >
                      <ZoovioHealthWorkspace
                        key={activePetAsPetObj.id}
                        pet={activePetAsPetObj}
                        passport={activePassport}
                        profile={activeZoovioHealthProfile}
                        records={activePetRecordsResolved}
                        documents={activePetDocumentsResolved}
                        timelineEvents={timelineEvents}
                        treatmentEvents={unifiedTreatmentEvents}
                        weightPoints={chartWeightPoints}
                        theme={theme}
                        clinics={effectiveOwnerClinics}
                        appointments={effectiveOwnerAppointments}
                        medicationPlans={effectiveMedPlans}
                        doseLogs={effectiveDoseLogs}
                        ownerAdherenceLogs={effectiveOwnerAdherenceLogs}
                        canManageClinicalProtected={
                          visitClinicalPermission.allowed && documentsClinicalPermission.allowed
                        }
                        isOwnerPortal={portalMode === 'owner'}
                        isCloudMode={isCloudMode}
                        initialSection={ownerCareTarget?.petId === activePetAsPetObj.id ? 'historial' : healthWorkspaceSection}
                        requestedSection={healthDrawerRequest?.petId === activePetAsPetObj.id ? healthDrawerRequest.section : undefined}
                        onRequestedSectionHandled={clearHealthDrawerRequest}
                        focusedFollowUp={ownerCareTarget}
                        onClearFollowUp={() => setOwnerCareTarget(null)}
                        onBackToPet={() => setOwnerIntentModule('zoovio_pet')}
                        onOpenShareModal={(mode) => setShareModalState({ open: true, mode })}
                        onOpenQuickRecord={() => openVisitDialog(null)}
                        onLogTimelineEvent={handleLogTimelineEvent}
                        onOpenAddendumModal={handleOpenAddendumModalForTimelineEvent}
                        onVerifyPendingRecord={
                          visitClinicalPermission.allowed ? handleVerifyPendingRecord : undefined
                        }
                        onRevokeGrant={handleRevokeGrant}
                        onRespondAccessRequest={handleRespondAccessRequest}
                        onMarkNoKnownAllergies={handleMarkNoKnownAllergies}
                        onAddOwnerAllergyNote={handleAddOwnerAllergyNote}
                        onUploadDocumentModal={() => openDocumentDialog(null)}
                        onPreviewDocument={(docItem) =>
                          setPreviewDoc({
                            workspaceScope: currentPetWorkspaceScope,
                            title: docItem.title,
                            fileName: docItem.fileName || 'documento-zoovio',
                            mimeType:
                              /^data:([^;]+);/i.exec(docItem.fileDataUrl || '')?.[1] || '',
                            fileDataUrl: docItem.fileDataUrl,
                          })
                        }
                        onDownloadDocument={(fileName, fileDataUrl) =>
                          triggerDownload(fileDataUrl, fileName)
                        }
                        onAddManualWeightCheckpoint={(input) =>
                          handleAddManualWeightCheckpoint({
                            ...input,
                            petId: currentPetSummary.id,
                          })
                        }
                        onCreateMedicationPlan={
                          portalMode === 'vet' ? handleCreateMedicationPlan : undefined
                        }
                        onUpdateMedicationPlanStatus={
                          portalMode === 'vet' ? handleUpdateMedicationPlanStatus : undefined
                        }
                        onToggleDoseTaken={portalMode === 'vet' ? handleToggleDoseTaken : undefined}
                        onToggleOwnerAdherence={handleToggleOwnerAdherence}
                        onContactClinicFromPlan={async (plan) => {
                          const resolved = resolveClinicForMedicationPlan(
                            plan,
                            effectiveOwnerClinics
                          );
                          if (!resolved.clinic) {
                            navigateOwnerTab('chat');
                            return;
                          }
                          await ensureDirectChatThread(
                            resolved.clinic,
                            plan.petId,
                            plan.petName,
                            'owner',
                            `Consulta sobre tratamiento ${plan.medicationName} (${plan.dosage})`
                          );
                          navigateOwnerTab('chat');
                        }}
                        onExportQuickFormat={(format) =>
                          handleExportHealthBundle({
                            format,
                            categories: [...DEFAULT_SHARED_CATEGORIES],
                          })
                        }
                      />
                    </section>
                  ) : (
                  /* 3. THIRD: Unified Expediente (Buscador contextual + Filtros desplegables + Registros + Historial de salud y peso) */
                  <section
                    className="card expediente-unified-card"
                    id="expedienteSection"
                    aria-labelledby="expedienteHeading"
                  >
                    <div className="bar">
                      <div>
                        <h2 id="expedienteHeading">Expediente de {currentPetSummary.name}</h2>
                        <p className="muted completeness-meta tabular-nums">
                          Completitud documental al {activeCompletenessReport?.percentage ?? 0}% ·{' '}
                          {timelineEvents.length}{' '}
                          {timelineEvents.length === 1 ? 'registro' : 'registros'} en línea clínica y documentos
                        </p>
                      </div>
                      <div className="controls">
                        <input
                          ref={historialOcrInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          className="pet-photo-input-hidden"
                          aria-hidden="true"
                          tabIndex={-1}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (f) void handleAnalyzeDocumentForOcrReview(f);
                          }}
                        />
                        <button
                          type="button"
                          id="openZoovioHealthBtn"
                          className="pp-btn"
                          onClick={() => {
                            setHealthWorkspaceSection('resumen');
                            setOwnerIntentModule('zoovio_health');
                            scrollElementIntoViewCleanly('expedienteSection');
                          }}
                        >
                          <Activity size={16} aria-hidden="true" />
                          Núcleo Zoovio Health
                        </button>
                        <button
                          type="button"
                          id="openHealthShareBtn"
                          className="pp-btn alt"
                          onClick={() => setShareModalState({ open: true, mode: 'grant' })}
                        >
                          Exportar / Autorizar
                        </button>
                        <button
                          type="button"
                          id="prepareConsultBtn"
                          className="pp-btn alt"
                          onClick={() => {
                            const petId = effectiveHistoryPetFilter !== 'all'
                              ? displayedPets.find((p) => p.id === effectiveHistoryPetFilter)?.id
                              : currentPetSummary?.id;
                            if (!petId) return;
                            setPrepareConsultSourcePetId(petId);
                            setPrepareConsultOpen(true);
                          }}
                        >
                          <Stethoscope size={16} aria-hidden="true" />
                          Preparar consulta
                        </button>
                        {documentsClinicalPermission.allowed ? (
                          <button
                            type="button"
                            id="scanDocOcrBtn"
                            className="pp-btn alt"
                            disabled={ocrAnalyzing}
                            onClick={() => historialOcrInputRef.current?.click()}
                          >
                            <ScanLine size={16} aria-hidden="true" />
                            {ocrAnalyzing ? 'Analizando OCR…' : 'Digitalizar con OCR'}
                          </button>
                        ) : null}
                        {visitClinicalPermission.allowed ? (
                          <button
                            type="button"
                            id="addVisit"
                            className="pp-btn"
                            onClick={() => openVisitDialog(null)}
                          >
                            Registrar consulta
                          </button>
                        ) : null}
                        {documentsClinicalPermission.allowed ? (
                          <button
                            type="button"
                            id="addDoc"
                            className="pp-btn alt"
                            onClick={() => openDocumentDialog(null)}
                          >
                            Añadir documento
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {!documentsClinicalPermission.allowed ? (
                      <ClinicalPermissionAlert
                        compact
                        title={documentsClinicalPermission.title}
                        message={documentsClinicalPermission.message}
                      />
                    ) : null}

                    <div className="expediente-unified-toolbar">
                      <PredictiveHistorySearch
                        embedded
                        petName={currentPetSummary.name}
                        items={predictiveSearchItems}
                        onSelectItem={handlePredictiveSelectItem}
                        onPreviewDocument={handlePredictivePreviewDocument}
                        onDownloadDocument={handlePredictiveDownloadDocument}
                        onEditItem={handlePredictiveEditItem}
                        onApplyFilterToHistory={handlePredictiveApplyFilter}
                        onApplyVoiceFilter={handleApplyVoiceFilter}
                        onClearVoiceFilter={handleClearVoiceFilter}
                        onOpenInTimeline={handlePredictiveOpenInTimeline}
                        canEditClinicalRecords={
                          visitClinicalPermission.allowed && documentsClinicalPermission.allowed
                        }
                        onQuickRegisterVisit={
                          visitClinicalPermission.allowed ? () => openVisitDialog(null) : undefined
                        }
                        onQuickAddDocument={
                          documentsClinicalPermission.allowed
                            ? () => openDocumentDialog(null)
                            : undefined
                        }
                      />
                    </div>

                    <div
                      className="expediente-subtabs"
                      role="tablist"
                      aria-label="Vistas del expediente"
                    >
                      <button
                        type="button"
                        id="expedienteTabRecords"
                        role="tab"
                        aria-selected={expedienteViewMode === 'records'}
                        aria-controls="expedientePanelRecords"
                        className={`expediente-subtab-btn ${
                          expedienteViewMode === 'records' ? 'is-active' : ''
                        }`}
                        onClick={() => setExpedienteViewMode('records')}
                      >
                        <FileText size={15} aria-hidden="true" />
                        <span>Registros y documentos ({filteredEntries.length})</span>
                      </button>
                      <button
                        type="button"
                        id="expedienteTabTimeline"
                        role="tab"
                        aria-selected={expedienteViewMode === 'timeline'}
                        aria-controls="expedientePanelTimeline"
                        className={`expediente-subtab-btn ${
                          expedienteViewMode === 'timeline' ? 'is-active' : ''
                        }`}
                        onClick={() => setExpedienteViewMode('timeline')}
                      >
                        <Activity size={15} aria-hidden="true" />
                        <span>Historial de salud y peso ({timelineEvents.length})</span>
                      </button>
                    </div>

                    {navState.visitedExpedienteViews.includes('records') ? (
                      <div
                        id="expedientePanelRecords"
                        role="tabpanel"
                        aria-labelledby="expedienteTabRecords"
                        className="expediente-records-panel"
                        hidden={expedienteViewMode !== 'records'}
                        aria-hidden={expedienteViewMode !== 'records'}
                      >
                        <div className="expediente-filters-toggle-bar">
                          <button
                            type="button"
                            id="toggleHistoryFiltersBtn"
                            className="pp-btn alt"
                            aria-expanded={showHistoryFilters || hasActiveHistoryFilters}
                            onClick={() => setShowHistoryFilters((prev) => !prev)}
                          >
                            <SlidersHorizontal size={15} aria-hidden="true" />
                            <span>
                              {showHistoryFilters || hasActiveHistoryFilters
                                ? 'Ocultar filtros'
                                : 'Filtros desplegables'}
                              {hasActiveHistoryFilters ? ' (activos)' : ''}
                            </span>
                          </button>
                          {hasActiveHistoryFilters ? (
                            <button
                              type="button"
                              id="clearHistoryFilters"
                              className="pp-btn alt"
                              onClick={() => {
                                setSearchQuery('');
                                setHistoryPetFilter('all');
                                setTypeFilter('');
                                setFacilityFilter('all');
                                setDateFrom('');
                                setDateTo('');
                              }}
                            >
                              Limpiar filtros
                            </button>
                          ) : null}
                        </div>

                        {showHistoryFilters || hasActiveHistoryFilters ? (
                          <div className="expediente-collapsible-filters">
                            <div className="filter-select-row">
                              <label className="pp-label">
                                Filtrar por palabra
                                <input
                                  className="pp-input"
                                  id="query"
                                  type="search"
                                  placeholder="Ej. vacuna"
                                  value={searchQuery}
                                  onChange={(e) => setSearchQuery(e.target.value)}
                                />
                              </label>

                              <label className="pp-label">
                                Mascota
                                <select
                                  className="pp-select"
                                  id="historyPetFilter"
                                  value={effectiveHistoryPetFilter}
                                  onChange={(e) => setHistoryPetFilter(e.target.value)}
                                >
                                  <option value="all">Todas las mascotas</option>
                                  {displayedPets.map((pet) => (
                                    <option key={pet.id} value={pet.id}>
                                      {pet.name} ({displaySpecies(pet.species)})
                                    </option>
                                  ))}
                                </select>
                              </label>

                              <label className="pp-label">
                                Tipo
                                <select
                                  className="pp-select"
                                  id="filter"
                                  value={typeFilter}
                                  onChange={(e) => setTypeFilter(e.target.value as FilterCategoryLabel)}
                                >
                                  <option value="">Todos</option>
                                  {DOC_CATEGORIES.map((type) => (
                                    <option key={type} value={type}>
                                      {type}
                                    </option>
                                  ))}
                                  <option value="Consulta">Consulta</option>
                                </select>
                              </label>
                            </div>

                            <div className="filter-date-row" role="group" aria-label="Filtrar por rango de fechas">
                              <label className="pp-label">
                                Desde
                                <input
                                  className="pp-input"
                                  id="filterDateFrom"
                                  type="date"
                                  value={dateFrom}
                                  max={dateTo || undefined}
                                  onChange={(e) => setDateFrom(e.target.value)}
                                />
                              </label>
                              <label className="pp-label">
                                Hasta
                                <input
                                  className="pp-input"
                                  id="filterDateTo"
                                  type="date"
                                  value={dateTo}
                                  min={dateFrom || undefined}
                                  onChange={(e) => setDateTo(e.target.value)}
                                />
                              </label>
                            </div>

                            <div
                              className="history-facility-filter-bar"
                              role="group"
                              aria-label="Filtrar historial por tipo de veterinaria"
                            >
                              <span className="facility-filter-label">Tipo de veterinaria:</span>
                              <div className="facility-filter-group">
                                {(
                                  [
                                    {
                                      id: 'all',
                                      label: `Todas (${historyFacilityCounts.all})`,
                                    },
                                    {
                                      id: 'clinica',
                                      label: `Clínica (${historyFacilityCounts.clinica})`,
                                    },
                                    {
                                      id: 'consultorio',
                                      label: `Consultorio (${historyFacilityCounts.consultorio})`,
                                    },
                                  ] as const
                                ).map((opt) => (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    aria-pressed={facilityFilter === opt.id}
                                    className={`facility-filter-btn ${
                                      facilityFilter === opt.id ? 'active' : ''
                                    }`}
                                    onClick={() => setFacilityFilter(opt.id)}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>
                        ) : null}

                        <div id="records">
                          {filteredEntries.length === 0 ? (
                            'No hay registros para mostrar.'
                          ) : (
                            filteredEntries.map((entry) => {
                              const isVisit = entry.typeLabel === 'Consulta';
                              const isClinicalRecord =
                                entry.source === 'record' ||
                                entry.rawLocal?.kind === 'visit' ||
                                isVisit;
                              const isProtectedClinicalEntry = isClinicalRecord
                                ? !visitClinicalPermission.allowed
                                : !documentsClinicalPermission.allowed;
                              const primaryLabel = isVisit
                                ? 'Editar'
                                : entry.hasFile || entry.sample
                                ? 'Descargar'
                                : 'Adjuntar';
                              const isConfirmingDelete = confirmDeleteKey === entry.key;
                              const vaccineWarning =
                                entry.typeLabel === 'Vacuna'
                                  ? evaluateVaccineRecordWarning({
                                      typeLabel: entry.typeLabel,
                                      sample: entry.sample,
                                      hasFile: entry.hasFile,
                                      fileDataUrl: entry.fileDataUrl,
                                      followUp: entry.followUp,
                                      statusLabel: entry.statusLabel,
                                      recordStatus: entry.rawRecord?.status,
                                    })
                                  : null;

                              return (
                                <div
                                  key={entry.key}
                                  className={`row ${
                                    highlightedEntryKey === entry.key ? 'row-search-highlighted' : ''
                                  } ${vaccineWarning?.hasWarning ? 'row-vaccine-warning' : ''}`}
                                >
                                  <div>
                                    <div className="vaccine-record-title-line">
                                      <strong>{entry.title}</strong>
                                      {vaccineWarning?.hasWarning ? (
                                        <span
                                          className={`vaccine-record-warning-badge ${
                                            vaccineWarning.severity === 'danger' ? 'is-danger' : ''
                                          }`}
                                          title={`Advertencia de vacuna: ${vaccineWarning.summaryText}`}
                                          aria-label={`Advertencia: ${vaccineWarning.summaryText}`}
                                        >
                                          <AlertTriangle size={14} aria-hidden="true" />
                                          <span>{vaccineWarning.summaryText}</span>
                                        </span>
                                      ) : null}
                                    </div>
                                    <small>
                                      {[
                                        entry.petName,
                                        entry.typeLabel,
                                        formatClinicalDate(entry.date),
                                        entry.clinic,
                                        entry.weightKg ? `Peso: ${formatWeightKg(entry.weightKg)}` : '',
                                        entry.statusLabel,
                                      ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                    </small>
                                    {isVisit && entry.notes ? (
                                      <p className="visit-notes">{entry.notes}</p>
                                    ) : null}
                                    {entry.followUp ? (
                                      <small>
                                        {entry.typeLabel === 'Vacuna' ? 'Próxima vacuna' : 'Próximo control'}:{' '}
                                        {formatClinicalDate(entry.followUp)}
                                      </small>
                                    ) : null}
                                    {entry.facilityType && entry.facilityType !== 'sin_especificar' ? (
                                      <span className={`vet-facility-badge facility-${entry.facilityType}`}>
                                        {VET_FACILITY_LABEL[entry.facilityType]}
                                      </span>
                                    ) : null}
                                    {entry.pendingSync ? (
                                      <span className="pending-sync-tag">
                                        <Clock size={12} aria-hidden="true" />
                                        Pendiente de sincronizar
                                      </span>
                                    ) : null}
                                  </div>

                                  <div className="controls">
                                    {isProtectedClinicalEntry ? (
                                      <>
                                        {entry.hasFile && entry.fileDataUrl ? (
                                          <>
                                            <button
                                              type="button"
                                              className="pp-btn alt"
                                              onClick={() =>
                                                setPreviewDoc({
                                                  workspaceScope: currentPetWorkspaceScope,
                                                  title: entry.title,
                                                  fileName: entry.fileName || 'documento-zoovio-pet',
                                                  mimeType:
                                                    entry.rawDoc?.mimeType ||
                                                    (/^data:([^;]+);/i.exec(entry.fileDataUrl || '')?.[1] ||
                                                      ''),
                                                  fileDataUrl: entry.fileDataUrl || '',
                                                  notes: entry.notes,
                                                })
                                              }
                                            >
                                              Ver
                                            </button>
                                            <button
                                              type="button"
                                              className="pp-btn alt"
                                              onClick={() =>
                                                triggerDownload(
                                                  entry.fileDataUrl!,
                                                  entry.fileName || 'documento-zoovio-pet'
                                                )
                                              }
                                            >
                                              Descargar
                                            </button>
                                          </>
                                        ) : entry.sample ? (
                                          <button
                                            type="button"
                                            className="pp-btn alt"
                                            onClick={() =>
                                              downloadTextFile(
                                                `Zoovio Pet · ${entry.title} de ${entry.petName} · Documento ficticio`,
                                                'vacuna-de-ejemplo.txt'
                                              )
                                            }
                                          >
                                            Descargar
                                          </button>
                                        ) : (
                                          <span className="readonly-clinic-badge">
                                            {isClinicalRecord
                                              ? 'Evento clínico · Solo clínica'
                                              : 'Solo clínica veterinaria'}
                                          </span>
                                        )}
                                      </>
                                    ) : (
                                      <>
                                      {entry.hasFile && entry.fileDataUrl ? (
                                        <DocumentPreviewAction title={entry.title} source={{ fileDataUrl: entry.fileDataUrl, fileName: entry.fileName || entry.title, mimeType: entry.rawDoc?.mimeType }} />
                                      ) : null}
                                      <button
                                        type="button"
                                        className="pp-btn alt"
                                        onClick={() => {
                                          if (isVisit) {
                                            openVisitDialog(entry);
                                          } else if (entry.sample) {
                                            downloadTextFile(
                                              `Zoovio Pet · ${entry.title} de ${entry.petName} · Documento ficticio`,
                                              'vacuna-de-ejemplo.txt'
                                            );
                                          } else if (entry.fileDataUrl && entry.fileName) {
                                            triggerDownload(entry.fileDataUrl, entry.fileName);
                                          } else {
                                            openDocumentDialog(entry);
                                          }
                                        }}
                                      >
                                        {primaryLabel}
                                      </button>
                                      </>
                                    )}

                                    {entry.followUp ||
                                    (entry.typeLabel === 'Vacuna' &&
                                      /^\d{4}-\d{2}-\d{2}$/.test(entry.date)) ? (
                                      <button
                                        type="button"
                                        className="pp-btn alt"
                                        onClick={() => handleExportCalendarIcs(entry)}
                                      >
                                        Agregar a mi calendario
                                      </button>
                                    ) : null}

                                    {entry.hasFile && canShareFiles ? (
                                      <button
                                        type="button"
                                        className="pp-btn alt"
                                        onClick={() => void handleShareEntry(entry)}
                                      >
                                        Compartir
                                      </button>
                                    ) : null}

                                    {isProtectedClinicalEntry ? null : isConfirmingDelete ? (
                                      <>
                                        <button
                                          type="button"
                                          className="pp-btn"
                                          onClick={() => void handleDeleteEntry(entry)}
                                        >
                                          Confirmar
                                        </button>
                                        <button
                                          type="button"
                                          className="pp-btn alt"
                                          onClick={() => setConfirmDeleteKey(null)}
                                        >
                                          Cancelar
                                        </button>
                                      </>
                                    ) : (
                                      <button
                                        type="button"
                                        className="pp-btn alt"
                                        aria-label={`Eliminar ${entry.title}`}
                                        onClick={() => setConfirmDeleteKey(entry.key)}
                                      >
                                        Eliminar
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>

                        <div className="controls dialog-actions-spaced">
                          <button
                            type="button"
                            className="pp-btn"
                            id="exportClinicalPdf"
                            disabled={generatingPdf}
                            onClick={handleDownloadClinicalPdf}
                          >
                            {generatingPdf ? 'Generando PDF…' : 'Generar historial PDF'}
                          </button>
                          <button
                            type="button"
                            className="pp-btn alt"
                            id="openSummary"
                            onClick={() => setSummaryModalOpen(true)}
                          >
                            Preparar resumen de salud
                          </button>
                        </div>

                        <p id="status" role="status">
                          {statusMessage === 'Documento guardado.' ? (
                            <WorkspaceSuccess>{statusMessage}</WorkspaceSuccess>
                          ) : statusMessage}
                        </p>
                      </div>
                    ) : null}

                    {navState.visitedExpedienteViews.includes('timeline') ? (
                      <div
                        id="expedientePanelTimeline"
                        role="tabpanel"
                        aria-labelledby="expedienteTabTimeline"
                        className="unified-health-weight-panel"
                        hidden={expedienteViewMode !== 'timeline'}
                        aria-hidden={expedienteViewMode !== 'timeline'}
                      >
                        <div className="unified-health-weight-header">
                          <h3>Historial de salud y peso de {currentPetSummary.name}</h3>
                          <p className="muted">
                            Evolución del peso corporal integrada con la línea cronológica de consultas, vacunas, exámenes y documentos.
                          </p>
                        </div>

                        <WeightEvolutionTimelineCard
                          embedded
                          petName={currentPetSummary.name}
                          points={chartWeightPoints}
                          theme={theme}
                          canEditWeight={weightWritePermission.allowed}
                          savingManualWeight={savingManualWeight}
                          onAddManualWeight={(input: {
                            date: string;
                            weightKg: number;
                            notes?: string;
                          }) =>
                            handleAddManualWeightCheckpoint({
                              ...input,
                              petId: currentPetSummary.id,
                            })
                          }
                          selectedPointKey={selectedWeightPointKey}
                          onSelectPointKey={setSelectedWeightPointKey}
                          onInspectInTimeline={handleInspectWeightInTimeline}
                        />

                        <PetTimelinePanel
                          embedded
                          petName={currentPetSummary.name}
                          petSpecies={currentPetSummary.species}
                          petBirthDate={currentPetSummary.birth}
                          events={timelineEvents}
                          pendingRecordIds={pendingHistoryIds}
                          externalSearch={timelineExternalSearch}
                          canManageClinicalProtected={
                            visitClinicalPermission.allowed && documentsClinicalPermission.allowed
                          }
                          addendaByRecordId={mergedAddendaByRecordId}
                          onLogEvent={(draft) => handleLogTimelineEvent(draft)}
                          onDownloadDocument={(dataUrl, fileName) => triggerDownload(dataUrl, fileName)}
                          onOpenAddendumModal={handleOpenAddendumModalForTimelineEvent}
                          onVerifyPendingRecord={
                            visitClinicalPermission.allowed ? handleVerifyPendingRecord : undefined
                          }
                          onEditSourceEntry={(sourceType, sourceId) => {
                            const matched = allEntries.find((e) => e.id === sourceId);
                            if (!matched) return;
                            if (sourceType === 'document') {
                              if (!documentsClinicalPermission.allowed) {
                                setStatusMessage(documentsClinicalPermission.message);
                                return;
                              }
                              openDocumentDialog(matched);
                            } else {
                              if (!visitClinicalPermission.allowed) {
                                setStatusMessage(visitClinicalPermission.message);
                                return;
                              }
                              openVisitDialog(matched);
                            }
                          }}
                        />

                        <React.Suspense fallback={<WorkspaceLoading label="Cargando Zoovio Intelligence…" />}>
                          <ZoovioIntelligenceEnginePanel
                            portalMode="owner"
                            petId={currentPetSummary.id}
                            petName={currentPetSummary.name}
                            species={displaySpecies(currentPetSummary.species)}
                            weightKg={typeof currentPetSummary.weightKg === 'number' ? currentPetSummary.weightKg : null}
                            allergies={activePassport?.allergies}
                            noKnownAllergies={activePassport?.noKnownAllergies}
                            chronicConditions={activePassport?.chronicConditions}
                            timelineEvents={timelineEvents}
                            medicationPlans={effectiveMedPlans.filter((m) => m.petId === currentPetSummary.id)}
                            labOrders={[]}
                            imagingStudies={[]}
                            appointments={effectiveOwnerAppointments.filter((a) => a.petId === currentPetSummary.id)}
                            getIdToken={async () => (auth.currentUser ? auth.currentUser.getIdToken() : null)}
                            onStatusFeedback={(msg) => setStatusMessage(msg)}
                          />
                        </React.Suspense>
                      </div>
                    ) : null}
                  </section>
                  )}

                  {/* 3. THIRD: Upcoming controls */}
                  <UpcomingHealthCard
                    petName={currentPetSummary.name}
                    items={upcomingHealthItems}
                    canManageControls={false}
                    onInspectItem={handleInspectUpcomingItem}
                    onOpenSchedule={() => navigateOwnerTab('reservas')}
                  />
                  </>
                  ) : null}
                </div>
              ) : null}

              {navState.visitedTabs.includes('pasaporte') && activePassport && activePetFullMeta ? (
                <div
                  className="workspace-tab-panel" data-workspace-content
                  hidden={ownerTab !== 'pasaporte'}
                  aria-hidden={ownerTab !== 'pasaporte'}
                >
                  <PetPassportSection
                    revealRequest={ownerTab === 'pasaporte' ? identificationReveal : 0}
                    petId={currentPetSummary.id}
                    petName={currentPetSummary.name}
                    species={currentPetSummary.species}
                    breed={activePetFullMeta.breed}
                    sex={activePetFullMeta.sex}
                    birthDate={activePetFullMeta.birthRaw}
                    weightKg={growthHistory.latestWeightKg}
                    microchip={activePetFullMeta.microchip}
                    neutered={activePetFullMeta.neutered}
                    photoUrl={currentPetSummary.photoUrl}
                    canEditWeight={weightWritePermission.allowed}
                    passport={activePassport}
                    vaccinesList={activeVaccinesSummaryList}
                    tokens={activePetQrTokens}
                    auditLogs={activePetAuditLogs}
                    onSavePassportEdit={handleSavePassportEdit}
                    onCreateQrToken={handleCreateQrToken}
                    onRevokeQrToken={handleRevokeQrToken}
                    onOpenPublicToken={openPublicPassportPreview}
                    onExportFullMedicalHistoryPdf={handleExportFullPetHistoryPdf}
                    exportingFullPdf={generatingPdf}
                    onOpenPhotoUpload={() => setPhotoModalOpen(true)}
                  />
                </div>
              ) : null}

              {navState.visitedTabs.includes('reservas') ? (
                <div
                  className="workspace-tab-panel" data-workspace-content
                  hidden={ownerTab !== 'reservas'}
                  aria-hidden={ownerTab !== 'reservas'}
                >
                  <BookingsServicesSection
                    key={user?.uid || "guest"}
                    catalogOpenRequest={ownerTab === 'reservas' ? catalogOpenRequest : 0}
                    appointmentRevealId={ownerTab === 'reservas' ? appointmentRevealId : ''}
                    onAppointmentRevealed={id => setAppointmentRevealId(current => current === id ? '' : current)}
                    onCatalogRequestCompleted={handleCatalogRequestCompleted}
                    chatOpenRequest={ownerTab === 'reservas' ? chatOpenRequest : 0}
                    onChatRequestCompleted={handleChatRequestCompleted}
                    isCloudMode={isCloudMode}
                    currentUid={user?.uid || 'guest'}
                    activePetId={currentPetSummary.id}
                    activePetName={currentPetSummary.name}
                    clinics={effectiveOwnerClinics}
                    customServices={effectiveOwnerServices}
                    appointments={effectiveOwnerAppointments}
                    packets={isCloudMode ? ownerPackets : localPackets}
                    onSeedPilotClinic={
                      user && canActivateVetClinic
                        ? async () => {
                            const { seedPilotWorkspace } = await import('./lib/pilotSeed');
                            await seedPilotWorkspace(user.uid, user.displayName || 'Tutor Zoovio Pet');
                          }
                        : undefined
                    }
                    getAuthToken={getAuthIdToken}
                    geocodeEnabled={ownerTab === 'reservas'}
                    onCreateAppointment={handleCreateAppointment}
                    onRescheduleAppointment={handleRescheduleAppointment}
                    onCancelAppointment={handleCancelAppointment}
                    onOpenDirectChat={async (clinic, petId, petName) => {
                      const revision = committedPetWorkspace.current.revision;
                      const stillCurrent = () => isCurrentPetWorkspace(revision);
                      await ensureDirectChatThread(clinic, petId, petName, 'owner', undefined, stillCurrent);
                      if (stillCurrent()) openOwnerDirectChat();
                    }}
                    embeddedChat={renderOwnerDirectChat(currentPetSummary, chatResetNonce, ownerTab === 'reservas' && !floatingOwnerChatOpen)}
                    onExportAppointmentIcs={handleExportAppointmentIcs}
                    syncableEventsCount={allSyncableCalendarEvents.length}
                    activePetSyncableEventsCount={activePetSyncableCalendarEvents.length}
                    onSyncAllCalendarEvents={handleSyncAllCalendarEvents}
                  />
                </div>
              ) : null}

              {navState.visitedTabs.includes('tratamientos') ? (
                <div
                  className="workspace-tab-panel" data-workspace-content
                  hidden={ownerTab !== 'tratamientos'}
                  aria-hidden={ownerTab !== 'tratamientos'}
                >
                  <TreatmentsRemindersSection
                    showCalendarSection={false}
                    activePetId={currentPetSummary.id}
                    activePetName={currentPetSummary.name}
                    events={unifiedTreatmentEvents}
                    medicationPlans={effectiveMedPlans}
                    doseLogs={effectiveDoseLogs}
                    ownerAdherenceLogs={effectiveOwnerAdherenceLogs}
                    onToggleOwnerAdherence={handleToggleOwnerAdherence}
                    isCloudMode={isCloudMode}
                    canEdit={false}
                    clinics={effectiveOwnerClinics}
                    onContactClinic={async (plan) => {
                      const resolved = resolveClinicForMedicationPlan(plan, effectiveOwnerClinics);
                      if (!resolved.clinic) {
                        navigateOwnerTab('chat');
                        return;
                      }
                      await ensureDirectChatThread(
                        resolved.clinic,
                        plan.petId,
                        plan.petName,
                        'owner',
                        `Consulta sobre tratamiento ${plan.medicationName} (${plan.dosage})`
                      );
                      navigateOwnerTab('chat');
                    }}
                    pushSubscription={pushAlerts.activeSubscription}
                    pushPermission={isCloudMode ? getBrowserPermissionStatus() : guestPushPermission}
                    pushSubscribing={pushAlerts.subscribing}
                    pushStatusNotice={isCloudMode ? pushAlerts.statusNotice : guestPushNotice}
                    dueMedicationAlerts={pushAlerts.dueMedicationAlerts}
                    nextScheduledDose={pushAlerts.nextScheduledDose}
                    onSubscribeMedicationPush={async () => {
                      if (isCloudMode) {
                        await pushAlerts.subscribe();
                        return;
                      }
                      if (typeof window === 'undefined' || !('Notification' in window)) {
                        setGuestPushPermission('unsupported');
                        setGuestPushNotice('Este navegador no admite notificaciones del sistema.');
                        return;
                      }
                      const nextPerm = await window.Notification.requestPermission();
                      setGuestPushPermission(nextPerm);
                      if (nextPerm === 'granted') {
                        await registerMessagingServiceWorker();
                        setGuestPushNotice(
                          'Permiso concedido en el navegador. Ya puedes probar y recibir recordatorios de dosis.'
                        );
                      } else {
                        setGuestPushNotice(
                          'El navegador bloqueó el permiso de notificaciones. Puedes habilitarlo en la configuración del sitio.'
                        );
                      }
                    }}
                    onUpdateMedicationPushPrefs={async (notifyEnabled, leadMinutes) => {
                      if (!isCloudMode) return;
                      const sub = pushAlerts.activeSubscription;
                      await pushAlerts.updatePreferences({
                        enabled: Boolean(sub?.enabled),
                        notifyUpcomingAppointments: sub?.notifyUpcomingAppointments ?? true,
                        appointmentLeadMinutes: sub?.appointmentLeadMinutes ?? 1440,
                        notifyConfirmedExams: sub?.notifyConfirmedExams ?? true,
                        notifyUpcomingVaccines: sub?.notifyUpcomingVaccines ?? true,
                        vaccineLeadDays: sub?.vaccineLeadDays ?? 7,
                        notifyMedicationDoses: notifyEnabled,
                        medicationLeadMinutes: leadMinutes,
                      });
                    }}
                    onSendTestMedicationPush={async (sampleDose) => {
                      if (isCloudMode) {
                        await pushAlerts.sendTestAlert(
                          'medicamento_dosis',
                          sampleDose?.petName || currentPetSummary.name,
                          sampleDose
                            ? {
                                medicationName: sampleDose.medicationName,
                                dosage: sampleDose.dosage,
                                scheduledTime: sampleDose.scheduledTime,
                              }
                            : undefined
                        );
                        return;
                      }
                      if (typeof window !== 'undefined' && 'Notification' in window) {
                        let perm = window.Notification.permission;
                        if (perm === 'default') {
                          perm = await window.Notification.requestPermission();
                          setGuestPushPermission(perm);
                        }
                        if (perm === 'granted') {
                          await registerMessagingServiceWorker();
                          const petLabel = sampleDose?.petName || currentPetSummary.name;
                          const medLabel = sampleDose?.medicationName || 'Amoxicilina veterinaria';
                          const dosageLabel = sampleDose?.dosage || '1 tableta';
                          const timeLabel = sampleDose?.scheduledTime || '08:00';
                          await showSystemNotification({
                            title: `Hora de medicamento · ${petLabel}`,
                            body: `${medLabel} (${dosageLabel}) · Hora programada: ${timeLabel}.`,
                            tag: `guest_med_test_${Date.now()}`,
                            data: {
                              alertType: 'medicamento_dosis',
                              petId: currentPetSummary.id,
                            },
                          });
                          setGuestPushNotice('Notificación de prueba de medicamento enviada al navegador.');
                          return;
                        }
                      }
                      setGuestPushNotice(
                        'Habilita las notificaciones del navegador o inicia sesión para recibir recordatorios push FCM.'
                      );
                    }}
                    onSnoozeMedicationDose={(planId, doseDate, slotIndex) =>
                      pushAlerts.snoozeMedicationDose(planId, doseDate, slotIndex, 15)
                    }
                  />
                </div>
              ) : null}


              </div>
              ) : accessDecision.screen === 'owner_workspace' && cloudPetsLoaded && !currentPetSummary ? (
                zoovioPetSection === 'adopciones' && user ? (
                  <div className="zv-owner-adoption-empty-state">
                    <AdoptionNetworkSection
                      userUid={user.uid}
                      publisherType="owner"
                      publisherName={cloudUserProfile?.displayName || user.displayName || 'Propietario Zoovio'}
                      onContactByChat={handleOpenAdoptionChat}
                    />
                    {effectiveOwnerChatThreads.some((t) => t.threadContext === 'adoption') ? (
                      <section className="card" style={{ marginTop: '1.25rem' }}>
                        <DirectChatSection
                          compactLayout
                          viewerRole="owner"
                          currentUserUid={user?.uid}
                          isCloudMode={isCloudMode}
                          isOnline={isOnline}
                          isSyncingOutbox={isSyncingOutbox}
                          pendingCountByThread={pendingChatCounts}
                          onTriggerSync={() => void flushOutboxNow(true)}
                          threads={effectiveOwnerChatThreads}
                          selectedThreadId={effectiveOwnerThreadId}
                          onSelectThread={setSelectedOwnerThreadId}
                          messages={effectiveOwnerMessages}
                          attachments={effectiveOwnerAttachments}
                          messagesByThread={ownerMessagesByThread}
                          readStateStorageKey={`owner_${user.uid}`}
                          getIdToken={getAuthIdToken}
                          onTranscribeAttachment={handleTranscribeChatAttachment}
                          clinics={effectiveOwnerClinics}
                          appointments={effectiveOwnerAppointments}
                          packets={isCloudMode ? ownerPackets : localPackets}
                          activePetId=""
                          activePetName=""
                          onStartThreadWithClinic={async (clinic, petId, petName) =>
                            ensureDirectChatThread(clinic, petId, petName, 'owner')
                          }
                          onSendMessage={handleSendDirectChatMessage}
                          onToggleArchiveThread={(thr, archived) =>
                            handleToggleArchiveChatThread(thr, archived, 'owner')
                          }
                          onMarkThreadRead={(thr) => handleMarkChatThreadRead(thr, 'owner')}
                        />
                      </section>
                    ) : null}
                    <section className="card zpa-empty-owner" aria-labelledby="zpaFirstPetTitle">
                      <div className="zpa-empty-owner-icon"><Plus size={24} aria-hidden="true" /></div>
                      <h2 id="zpaFirstPetTitle">Registra tu primera mascota</h2>
                      <p>También puedes registrar una mascota para organizar su historial, documentos y citas.</p>
                      <button type="button" className="pp-btn" onClick={() => openProgressiveWizard('create')}>Registrar mascota</button>
                    </section>
                  </div>
                ) : (
                  <section className="card zpa-empty-owner" aria-labelledby="zpaFirstPetTitle">
                    <div className="zpa-empty-owner-icon"><Plus size={24} aria-hidden="true" /></div>
                    <h2 id="zpaFirstPetTitle">Registra tu primera mascota</h2>
                    <p>Tu espacio está listo. Agrega una mascota para organizar su historial, documentos y citas. No se crearán registros de ejemplo en tu cuenta.</p>
                    <button type="button" className="pp-btn" onClick={() => openProgressiveWizard('create')}>Registrar mascota</button>
                  </section>
                )
              ) : null}
            </div>


          </>
        )}
        <AppFooter
          onOpenHelpCenter={() => setPilotHelpOpen(true)}
          onOpenFeedbackModal={() => setPilotFeedbackOpen(true)}
        />
      </main>

      {/* Progressive 3-Step Registration / Edit Wizard (Módulo 5) */}
      <ProgressivePetModal
        open={petWizardOpen}
        mode={petWizardMode}
        initialStep={petWizardStep}
        initialDraft={progressiveInitialDraft}
        existingPets={displayedPets.map((p) => {
          const cp = isCloudMode ? cloudPets.find((c) => c.id === p.id) : null;
          const lp = !isCloudMode ? localPets.find((l) => l.id === p.id) : null;
          return {
            id: p.id,
            name: p.name,
            species: p.species,
            microchip: cp?.microchip || lp?.microchip || '',
            birthDate: p.birth,
          };
        })}
        canEditWeight={weightWritePermission.allowed}
        saving={savingWizardPet}
        onClose={() => setPetWizardOpen(false)}
        onSave={handleSaveProgressivePet}
      />

      {/* Configurable Health Summary Modal (Módulo 13) */}
      <HealthSummaryModal
        open={summaryModalOpen}
        summaryInput={healthSummaryInput}
        onClose={() => setSummaryModalOpen(false)}
        onCreateProtectedLink={async (accessLevel, recipientLabel, hours) => {
          const token = await handleCreateQrToken(accessLevel, recipientLabel, hours);
          return buildPassportVerificationUrl(token.tokenId);
        }}
        onExportJson={() =>
          handleExportHealthBundle({
            format: 'json',
            categories: [...DEFAULT_SHARED_CATEGORIES],
          })
        }
        onExportCsv={() =>
          handleExportHealthBundle({
            format: 'csv',
            categories: [...DEFAULT_SHARED_CATEGORIES],
          })
        }
      />

      {/* Dialog: Añadir / Adjuntar documento */}
      <dialog ref={docDialogRef} className="pp-dialog" id="docDialog" onClose={() => setDocumentDraftFile(null)}>
        <form
          id="docForm"
          className={!documentsClinicalPermission.allowed ? 'is-permission-locked' : undefined}
          onSubmit={handleSaveDocument}
        >
          <h2>{editingEntry ? 'Adjuntar archivo' : 'Añadir documento'}</h2>
          <p className="muted">
            Mascota:{' '}
            {editingEntry?.petName ||
              (docTargetPetId
                ? displayedPets.find((p) => p.id === docTargetPetId)?.name || currentPetSummary?.name
                : effectiveHistoryPetFilter !== 'all'
                ? displayedPets.find((p) => p.id === effectiveHistoryPetFilter)?.name ||
                  currentPetSummary?.name
                : currentPetSummary?.name)}
          </p>
          {!documentsClinicalPermission.allowed ? (
            <ClinicalPermissionAlert
              title={documentsClinicalPermission.title}
              message={documentsClinicalPermission.message}
            />
          ) : null}
          <label className="pp-label">
            Tipo
            <select
              className="pp-select"
              name="type"
              id="types"
              disabled={!documentsClinicalPermission.allowed || savingDoc}
              value={docCategory}
              onChange={(e) => {
                if (!documentsClinicalPermission.allowed) return;
                const nextCat = e.target.value as DocCategoryLabel;
                setDocCategory(nextCat);
                if (nextCat === 'Vacuna') {
                  const inferred = inferVaccineProtocolId(docTitle, currentPetSummary?.species);
                  setDocVaccineProtocolId(inferred);
                  if (!docManualNextVaccine && !docNextVaccineDate) {
                    const sug = suggestNextVaccineDose({
                      protocolId: inferred,
                      applicationDate: docDate,
                      regimen: docVaccineRegimen,
                    });
                    setDocNextVaccineDate(sug.suggestedDate);
                  }
                }
              }}
            >
              {DOC_CATEGORIES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </label>
          <label className="pp-label">
            Fecha
            <input
              className="pp-input"
              type="date"
              name="date"
              required
              disabled={!documentsClinicalPermission.allowed || savingDoc}
              readOnly={!documentsClinicalPermission.allowed}
              value={docDate}
              onChange={(e) => {
                if (!documentsClinicalPermission.allowed) return;
                const nextDate = e.target.value;
                setDocDate(nextDate);
                if (docCategory === 'Vacuna' && !docManualNextVaccine) {
                  const sug = suggestNextVaccineDose({
                    protocolId: docVaccineProtocolId,
                    applicationDate: nextDate,
                    regimen: docVaccineRegimen,
                  });
                  setDocNextVaccineDate(sug.suggestedDate);
                }
              }}
            />
          </label>
          {docCategory === 'Vacuna' && documentsClinicalPermission.allowed ? (
            <VaccineSuggestionPanel
              species={currentPetSummary?.species}
              protocolId={docVaccineProtocolId}
              regimen={docVaccineRegimen}
              applicationDate={docDate}
              currentNextDueDate={docNextVaccineDate}
              titleValue={docTitle}
              onSelectProtocol={(nextId, nextTitle, suggestedDueDate) => {
                setDocVaccineProtocolId(nextId);
                setDocTitle(nextTitle);
                setDocManualNextVaccine(false);
                setDocNextVaccineDate(suggestedDueDate);
              }}
              onChangeRegimen={(nextReg, suggestedDueDate) => {
                setDocVaccineRegimen(nextReg);
                setDocManualNextVaccine(false);
                setDocNextVaccineDate(suggestedDueDate);
              }}
              onApplySuggestedDate={(suggestedDueDate) => {
                setDocManualNextVaccine(false);
                setDocNextVaccineDate(suggestedDueDate);
              }}
            />
          ) : null}
          <label className="pp-label">
            Nombre
            <input
              className="pp-input"
              name="title"
              required
              maxLength={120}
              disabled={!documentsClinicalPermission.allowed || savingDoc}
              readOnly={!documentsClinicalPermission.allowed}
              placeholder={
                docCategory === 'Vacuna'
                  ? 'Ej. Vacuna antirrábica o Séxtuple'
                  : 'Ej. Hemograma o Fórmula médica'
              }
              value={docTitle}
              onChange={(e) => {
                if (!documentsClinicalPermission.allowed) return;
                const nextTitle = e.target.value;
                setDocTitle(nextTitle);
                if (docCategory === 'Vacuna') {
                  const inferred = inferVaccineProtocolId(nextTitle, currentPetSummary?.species);
                  if (inferred !== 'personalizada' && inferred !== docVaccineProtocolId) {
                    setDocVaccineProtocolId(inferred);
                    if (!docManualNextVaccine) {
                      const sug = suggestNextVaccineDose({
                        protocolId: inferred,
                        applicationDate: docDate,
                        regimen: docVaccineRegimen,
                      });
                      setDocNextVaccineDate(sug.suggestedDate);
                    }
                  }
                }
              }}
            />
          </label>
          <label className="pp-label">
            Veterinaria (opcional)
            <input
              className="pp-input"
              name="clinic"
              maxLength={100}
              disabled={!documentsClinicalPermission.allowed || savingDoc}
              readOnly={!documentsClinicalPermission.allowed}
              value={docClinic}
              onChange={(e) => {
                if (!documentsClinicalPermission.allowed) return;
                setDocClinic(e.target.value);
              }}
            />
          </label>
          <label className="pp-label">
            Tipo de veterinaria
            <select
              className="pp-select"
              name="docFacilityType"
              disabled={!documentsClinicalPermission.allowed || savingDoc}
              value={docFacilityType}
              onChange={(e) => {
                if (!documentsClinicalPermission.allowed) return;
                setDocFacilityType(e.target.value as VetFacilitySelection);
              }}
            >
              <option value="auto">Detectar automáticamente según nombre</option>
              <option value="clinica">Clínica veterinaria</option>
              <option value="consultorio">Consultorio / médico veterinario</option>
            </select>
          </label>
          {docCategory === 'Vacuna' ? (
            <label className="pp-label">
              Próxima vacuna (sugerida o personalizada)
              <input
                className="pp-input"
                type="date"
                name="nextVaccineDate"
                disabled={!documentsClinicalPermission.allowed || savingDoc}
                readOnly={!documentsClinicalPermission.allowed}
                value={docNextVaccineDate}
                onChange={(e) => {
                  if (!documentsClinicalPermission.allowed) return;
                  setDocManualNextVaccine(true);
                  setDocNextVaccineDate(e.target.value);
                }}
              />
            </label>
          ) : null}
          <label className="pp-label">
            Archivo (opcional, hasta 2 MB)
            <input
              ref={docFileInputRef}
              onChange={(e) => setDocumentDraftFile(e.target.files?.[0] ?? null)}
              className="pp-input"
              type="file"
              name="file"
              disabled={!documentsClinicalPermission.allowed || savingDoc}
              accept="application/pdf,image/jpeg,image/png"
            />
          </label>
          {documentDraftFile && documentsClinicalPermission.allowed ? <DocumentPreviewAction source={{ file: documentDraftFile }} /> : null}
          <p className="muted">Si dejas el archivo vacío, se registra como pendiente.</p>
          {!editingEntry && documentsClinicalPermission.allowed ? (
            <div className="ocr-doc-dialog-hint">
              <button
                type="button"
                className="pp-btn alt"
                onClick={() => {
                  docDialogRef.current?.close();
                  historialOcrInputRef.current?.click();
                }}
              >
                <ScanLine size={15} aria-hidden="true" />
                Extraer campos automáticamente con OCR
              </button>
            </div>
          ) : null}
          <p role="alert" id="docError">
            {docError}
          </p>
          <div className="controls">
            <button
              type="submit"
              className="pp-btn"
              disabled={!documentsClinicalPermission.allowed || savingDoc}
            >
              Guardar documento
            </button>
            <button
              type="button"
              className="pp-btn alt"
              onClick={() => docDialogRef.current?.close()}
            >
              Cancelar
            </button>
          </div>
        </form>
      </dialog>

      {/* Dialog: Registrar / Editar consulta */}
      <dialog ref={visitDialogRef} className="pp-dialog" id="visitDialog" aria-labelledby="visitTitle">
        <form
          id="visitForm"
          className={!visitClinicalPermission.allowed ? 'is-permission-locked' : undefined}
          onSubmit={handleSaveVisit}
        >
          <h2 id="visitTitle">{editingVisitEntry ? 'Editar consulta' : 'Registrar consulta'}</h2>
          <p className="muted">
            Mascota:{' '}
            {editingVisitEntry?.petName ||
              (effectiveHistoryPetFilter !== 'all'
                ? displayedPets.find((p) => p.id === effectiveHistoryPetFilter)?.name ||
                  currentPetSummary?.name
                : currentPetSummary?.name)}{' '}
            · Registro clínico verificado en el historial de salud.
          </p>
          {!visitClinicalPermission.allowed ? (
            <ClinicalPermissionAlert
              title={visitClinicalPermission.title}
              message={visitClinicalPermission.message}
            />
          ) : null}
          <label className="pp-label">
            Fecha de la consulta
            <input
              className="pp-input"
              name="date"
              type="date"
              required
              disabled={!visitClinicalPermission.allowed || savingVisit}
              readOnly={!visitClinicalPermission.allowed}
              value={visitDate}
              onChange={(e) => {
                if (!visitClinicalPermission.allowed) return;
                setVisitDate(e.target.value);
              }}
            />
          </label>
          <label className="pp-label">
            Motivo
            <input
              className="pp-input"
              name="title"
              maxLength={120}
              disabled={!visitClinicalPermission.allowed || savingVisit}
              readOnly={!visitClinicalPermission.allowed}
              placeholder="Ej. Control de vacunas"
              required
              value={visitTitle}
              onChange={(e) => {
                if (!visitClinicalPermission.allowed) return;
                setVisitTitle(e.target.value);
              }}
            />
          </label>
          <label className="pp-label">
            Veterinaria (opcional)
            <input
              className="pp-input"
              name="clinic"
              maxLength={100}
              disabled={!visitClinicalPermission.allowed || savingVisit}
              readOnly={!visitClinicalPermission.allowed}
              value={visitClinic}
              onChange={(e) => {
                if (!visitClinicalPermission.allowed) return;
                setVisitClinic(e.target.value);
              }}
            />
          </label>
          <label className="pp-label">
            Tipo de veterinaria
            <select
              className="pp-select"
              name="visitFacilityType"
              disabled={!visitClinicalPermission.allowed || savingVisit}
              value={visitFacilityType}
              onChange={(e) => {
                if (!visitClinicalPermission.allowed) return;
                setVisitFacilityType(e.target.value as VetFacilitySelection);
              }}
            >
              <option value="auto">Detectar automáticamente según nombre</option>
              <option value="clinica">Clínica veterinaria</option>
              <option value="consultorio">Consultorio / médico veterinario</option>
            </select>
          </label>
          <label className="pp-label">
            Peso actual en kg (opcional)
            <input
              className={`pp-input${!weightWritePermission.allowed ? ' is-permission-locked' : ''}`}
              name="weightKg"
              type="number"
              step="0.01"
              min="0.01"
              max="250"
              disabled={!weightWritePermission.allowed || !visitClinicalPermission.allowed || savingVisit}
              readOnly={!weightWritePermission.allowed || !visitClinicalPermission.allowed}
              placeholder={weightWritePermission.allowed ? 'Ej. 12.8' : 'Solo clínica veterinaria'}
              value={visitWeight}
              onChange={(e) => {
                if (!weightWritePermission.allowed || !visitClinicalPermission.allowed) return;
                setVisitWeight(e.target.value);
              }}
            />
            {!weightWritePermission.allowed ? (
              <ClinicalPermissionAlert
                compact
                title={weightWritePermission.title}
                message={weightWritePermission.message}
              />
            ) : null}
          </label>
          <label className="pp-label">
            Resumen de la atención (opcional)
            <textarea
              className="pp-textarea"
              name="notes"
              maxLength={FIELD_LIMITS.RECORD_NOTES_MAX}
              disabled={!visitClinicalPermission.allowed || savingVisit}
              readOnly={!visitClinicalPermission.allowed}
              value={visitNotes}
              onChange={(e) => {
                if (!visitClinicalPermission.allowed) return;
                setVisitNotes(e.target.value);
              }}
            />
          </label>
          <label className="pp-label">
            Próximo control (opcional)
            <input
              className="pp-input"
              name="followUp"
              type="date"
              disabled={!visitClinicalPermission.allowed || savingVisit}
              readOnly={!visitClinicalPermission.allowed}
              value={visitFollowUp}
              onChange={(e) => {
                if (!visitClinicalPermission.allowed) return;
                setVisitFollowUp(e.target.value);
              }}
            />
          </label>
          {/^\d{4}-\d{2}-\d{2}$/.test(visitFollowUp) ? (
            <div className="controls">
              <button
                type="button"
                className="pp-btn alt"
                onClick={handleExportVisitDraftIcs}
              >
                Exportar próximo control (.ics)
              </button>
            </div>
          ) : null}
          <p id="visitError" role="alert">
            {visitError}
          </p>
          <div className="controls">
            <button
              type="submit"
              className="pp-btn"
              disabled={!visitClinicalPermission.allowed || savingVisit}
            >
              Guardar consulta
            </button>
            <button
              type="button"
              className="pp-btn alt"
              onClick={() => visitDialogRef.current?.close()}
            >
              Cancelar
            </button>
          </div>
        </form>
      </dialog>

      {/* Dialog: Resumen rápido en texto plano */}
      <dialog
        ref={quickSummaryDialogRef}
        className="pp-dialog"
        id="quickSummaryDialog"
        aria-labelledby="quickSummaryTitle"
      >
        <h2 id="quickSummaryTitle">Resumen rápido del perfil</h2>
        <p className="muted">
          Texto plano listo para pegar y enviar por WhatsApp o chat.
        </p>
        <label className="pp-label">
          Resumen en texto plano
          <textarea
            readOnly
            className="pp-textarea quick-summary-textarea"
            value={quickPetSummaryText}
            onFocus={(e) => e.currentTarget.select()}
          />
        </label>
        <p className="quick-summary-status" role="status">
          {quickSummaryCopyStatus}
        </p>
        <div className="controls dialog-actions-spaced">
          <button
            type="button"
            id="copyQuickSummaryBtn"
            className="pp-btn"
            onClick={() => void handleCopyQuickSummary()}
          >
            Copiar al portapapeles
          </button>
          <button
            type="button"
            className="pp-btn alt"
            onClick={() => quickSummaryDialogRef.current?.close()}
          >
            Cerrar
          </button>
        </div>
      </dialog>

      {prepareConsultTargetPet ? (
        <PrepareConsultModal
          key={`${user?.uid || 'guest'}:${prepareConsultTargetPet.id}`}
          open={prepareConsultOpen}
          petId={prepareConsultTargetPet.id}
          petName={prepareConsultTargetPet.name}
          speciesLabel={displaySpecies(prepareConsultTargetPet.species)}
          historyEntries={prepareConsultEntries}
          draft={
            consultPrepByPet[`${user?.uid || 'guest'}:${prepareConsultTargetPet.id}`] || createEmptyConsultPrepDraft()
          }
          availableClinics={effectiveOwnerClinics}
          appointment={nextPatientAppointment(effectiveOwnerAppointments, prepareConsultTargetPet.id, localDateIso(new Date()))}
          resolvedClinicInfo={resolvedConsultClinicInfo}
          onChangeDraft={(petId, nextDraft) => {
            if ((auth.currentUser?.uid || 'guest') !== (user?.uid || 'guest') || petId !== prepareConsultTargetPet.id) return;
            setConsultPrepByPet((prev) => ({ ...prev, [`${user?.uid || 'guest'}:${petId}`]: nextDraft }));
          }}
          sendMemory={consultPrepSendMemory}
          sendScope={`${user?.uid || 'guest'}:${prepareConsultTargetPet.id}`}
          onSendToClinic={handleSendConsultPrepToClinic}
          onClose={() => {
            setPrepareConsultOpen(false);
            setPrepareConsultSourcePetId('');
          }}
        />
      ) : null}

      <AuthRegistrationModal
        open={authModalOpen}
        initialView={authModalView}
        initialAccountType={authModalAccountType}
        initialRecoveryEmail={authModalRecoveryEmail}
        currentUser={user}
        onClose={() => setAuthModalOpen(false)}
        onAuthFeedback={(msg) => setAuthMessage(msg)}
        onEmailVerifiedRefresh={handleRefreshEmailVerification}
        onVetApplicationSubmitted={() => setPortalMode('vet')}
      />

      {previewDoc && previewDoc.workspaceScope === currentPetWorkspaceScope ? <DocumentPreviewModal
        open={true}
        isOpen={true}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc.title}
        fileName={previewDoc.fileName}
        mimeType={previewDoc.mimeType}
        fileDataUrl={previewDoc.fileDataUrl}
        notes={previewDoc.notes}
      /> : null}

      {currentPetSummary ? (
        <PetPhotoUploadModal
          open={photoModalOpen}
          petName={currentPetSummary.name}
          currentPhotoUrl={currentPetSummary.photoUrl}
          onClose={() => setPhotoModalOpen(false)}
          onSavePhoto={handleSavePetAvatarPhoto}
        />
      ) : null}

      {currentPetSummary ? (
        <QuickEmergencyQrModal
          open={emergencyQrOpen}
          petName={currentPetSummary.name}
          petSpeciesLabel={displaySpecies(currentPetSummary.species)}
          petPhotoUrl={currentPetSummary.photoUrl}
          creating={creatingEmergencyQr}
          token={emergencyQrToken?.petId === currentPetSummary.id ? emergencyQrToken : null}
          errorMsg={emergencyQrError}
          emergencyProfile={emergencyQrOpen && activePassport && portalMode === 'owner' ? {
            passportCode: activePassport.passportCode,
            physicalTraits: activePassport.publicVisibility?.showPhysicalTraits === false ? '' : activePassport.physicalTraits,
            allergiesSummary: activePassport.publicVisibility?.showAllergies === false ? [] : activePassport.allergies,
            habitualClinic: activePassport.publicVisibility?.showHabitualClinic === false ? '' :
              [activePassport.habitualClinicName, activePassport.habitualClinicPhone].filter(Boolean).join(' · '),
            emergencyContactLine: activePassport.publicVisibility?.showEmergencyContact === false ? '' :
              [activePassport.emergencyContactName, activePassport.emergencyContactPhone].filter(Boolean).join(' · '),
          } : null}
          onClose={closeEmergencyQr}
          onRegenerate={() => void handleOpenQuickEmergencyQr()}
          onRevoke={async (tok) => {
            await handleRevokeQrToken(tok);
            setEmergencyQrToken((prev) =>
              prev && prev.tokenId === tok.tokenId ? { ...prev, revoked: true } : prev
            );
          }}
          onOpenPublicToken={(tokenId) => {
            closeEmergencyQr();
            openPublicPassportPreview(tokenId);
          }}
          onResolvePassportCode={handleResolvePassportCode}
        />
      ) : null}

      <OcrReviewModal
        open={ocrReviewOpen}
        draft={ocrReviewDraft}
        ownerPets={displayedPets.map((p) => ({
          id: p.id,
          name: p.name,
          species: displaySpecies(p.species),
        }))}
        duplicateMatches={ocrDuplicateMatches}
        analyzing={ocrAnalyzing}
        saving={ocrSaving}
        errorMsg={ocrReviewError}
        onClose={() => {
          setOcrReviewOpen(false);
          setOcrReviewError('');
        }}
        onChangeDraft={(updater) => setOcrReviewDraft((prev) => updater(prev))}
        onReuploadFile={handleAnalyzeDocumentForOcrReview}
        onConfirmSave={handleConfirmOcrReviewSave}
      />

      {user && isEmailVerified ? (
        <PushAlertsModal
          open={pushAlertsOpen}
          isOpen={pushAlertsOpen}
          onClose={() => setPushAlertsOpen(false)}
          subscription={pushAlerts.activeSubscription?.uid === user.uid ? pushAlerts.activeSubscription : null}
          alerts={profilePushAlerts}
          profile={alertRole}
          contextAlerts={contextAlerts}
          receipts={contextReceipts}
          onMarkContext={markContextAlerts}
          contextEnabled={contextAlertsEnabled}
          onContextEnabledChange={(enabled) => {
            if (!user) return;
            writeContextAlertsEnabled(user.uid, enabled);
            setAlertPreference({uid:user.uid, enabled});
            if (!enabled && pushAlerts.activeSubscription?.enabled) void pushAlerts.unsubscribe();
          }}
          onContextAlert={(alert) => {
            setPushAlertsOpen(false);
            setAdminConsoleOpen(false);
            if (alertRole === 'vet' && accessDecision.canAccessVetWorkspace) {
              if (alert.category === 'mensaje') {
                if (effectiveVetThreads.some(thread => thread.id === alert.target)) {
                  setSelectedVetThreadId(alert.target);
                  setVetChatOpenRequest(request => request + 1);
                }
                setFloatingVetChatOpen(false);
                setZoovioVetSection('mensajes');
              } else setZoovioVetSection(alert.target === 'triaje' ? 'triaje' : 'agenda');
            } else if (alertRole === 'owner' && accessDecision.canAccessOwnerWorkspace) {
              if (alert.petId) setActiveCloudPetId(alert.petId);
              if (alert.category === 'mensaje') {setSelectedOwnerThreadId(alert.target); openOwnerDirectChat();}
              else if (alert.category === 'cita') handleSelectZoovioPetSection('reservas_chat');
              else handleSelectZoovioPetSection(alert.target as ZoovioPetSectionId);
            }
          }}
          upcomingVaccineAlerts={alertRole === 'owner' ? pushAlerts.upcomingVaccineAlerts : []}
          tomorrowAppointmentAlerts={alertRole === 'owner' ? pushAlerts.tomorrowAppointmentAlerts : []}
          dueMedicationAlerts={alertRole === 'owner' ? pushAlerts.dueMedicationAlerts : []}
          unreadCount={profileUnreadCount}
          subscribing={pushAlerts.subscribing}
          savingPreferences={pushAlerts.savingPreferences}
          statusNotice={pushAlerts.statusNotice}
          samplePetName={currentPetSummary?.name}
          onSubscribe={() => pushAlerts.subscribe()}
          onUnsubscribe={() => pushAlerts.unsubscribe()}
          onUpdatePreferences={(prefs) => pushAlerts.updatePreferences(prefs)}
          onSendTestAlert={(kind, petName) => pushAlerts.sendTestAlert(kind, petName)}
          onMarkRead={(id) => pushAlerts.markRead(id)}
          onMarkAllRead={() => pushAlerts.markAllRead()}
          onDeleteAlert={(id) => pushAlerts.deleteAlert(id)}
          onOpenAlertTarget={(alert) => {
            if (alert.petId) setActiveCloudPetId(alert.petId);
            setPushAlertsOpen(false);
            setPortalMode('owner');
            if (alert.alertType === 'cita_proxima') navigateOwnerTab('reservas');
            else if (alert.alertType === 'medicamento_dosis') navigateOwnerTab('tratamientos');
            else if (alert.alertType === 'vacuna_proxima') {
              handleSelectZoovioPetSection('prevencion');
            } else if (alert.alertType === 'examen_confirmado') {
              handleSelectZoovioPetSection('documentos_seguros');
            } else {
              navigateOwnerTab('timeline');
            }
          }}
        />
      ) : null}

      <ClinicalAddendumModal
        open={Boolean(addendumTarget)}
        target={addendumTarget}
        clinicName={
          activeVetClinic?.name ||
          user?.displayName ||
          'Clínica Veterinaria'
        }
        professionalName={
          activeVetClinic?.vetName || user?.displayName || ''
        }
        onClose={() => setAddendumTarget(null)}
        onSubmitAddendum={handleSubmitClinicalAddendum}
      />

      {currentPetSummary ? (
        <HealthTransferShareModal
          open={shareModalState.open}
          initialMode={shareModalState.mode}
          petName={currentPetSummary.name}
          zoovioId={
            activeZoovioHealthProfile?.universalIdentity.zoovioId ||
            `ZV-PET-${currentPetSummary.id}`
          }
          clinics={effectiveOwnerClinics}
          activeGrants={activeZoovioHealthProfile?.accessControl.activeGrants || []}
          onClose={() => setShareModalState((prev) => ({ ...prev, open: false }))}
          onSaveHealthGrant={handleSaveHealthGrant}
          onExportBundle={handleExportHealthBundle}
        />
      ) : null}

      <div ref={setVetChatDock} className={`zoovio-floating-actions ${petBotModuleOpen ? 'is-petbot-open' : ''}`}>
      {accessDecision.screen === 'owner_workspace' && !adminConsoleOpen && currentPetSummary ? (
        <OwnerFloatingChat
          key={floatingOwnerChatAccount}
          open={floatingOwnerChatOpen}
          unreadCount={ownerUnreadChatCount}
          onOpen={() => {
            if (petBotModuleOpen) setPetBotMinimizeNonce((previous) => previous + 1);
            setFloatingOwnerChatScope(floatingOwnerChatAccount);
          }}
          onMinimize={() => setFloatingOwnerChatScope(null)}
        >
          {renderOwnerDirectChat(currentPetSummary, 0, floatingOwnerChatOpen, true)}
        </OwnerFloatingChat>
      ) : null}

      {accessDecision.showPetBot ? (
        <PetBotWidget
          key={JSON.stringify([user?.uid || 'guest', portalMode, portalMode === 'vet' ? effectiveClinicOwnerUid : ''])}
          portalMode={portalMode === 'vet' ? 'vet' : 'owner'}
          shoppingMode={tiendasOpen || portalMode === 'store'}
          shoppingContext={portalMode === 'vet' ? null : marketShoppingContext}
          userDisplayName={user?.displayName || undefined}
          onVetToolsHostChange={portalMode === 'vet' ? setPetBotToolsHost : undefined}
          petPassContext={petBotContext}
          petContextsById={ownerPetContextsById}
          ownerPets={displayedPets.map((p) => ({
            id: p.id,
            name: p.name,
            species: displaySpecies(p.species),
          }))}
          activePetId={currentPetSummary?.id || ''}
          getAuthToken={async () => (auth.currentUser ? auth.currentUser.getIdToken() : null)}
          onSaveOcrRecord={handleSavePetBotOcrRecord}
          onOpenOcrReview={(draft) => {
            setOcrReviewDraft(draft);
            setOcrReviewError('');
            setOcrReviewOpen(true);
          }}
          onSaveReminder={handleSavePetBotReminder}
          onNavigateOwnerTab={handlePetBotNavigate}
          onUpdatePetProfile={async (patch) => {
            await handleUpdatePetExtendedMeta(patch.petId, {
              size: patch.size,
              color: patch.color,
              habitualClinicName: patch.habitualClinicName,
            });
          }}
          onRequestAppointment={async (draft) => {
            handlePetBotNavigate('reservas');
            setStatusMessage(
              `Solicitud preparada para ${draft.clinicName || 'tu clínica'} (${draft.date}${draft.time ? ` · ${draft.time}` : ''}): ${draft.reason}. Revisa y confirma el envío en Reservas.`
            );
          }}
          knownClinics={effectiveVetClinics.map((c) => c.name).filter(Boolean)}
          canSaveClinicalOcr={documentsClinicalPermission.allowed}
          openTriggerNonce={petBotTriggerNonce}
          minimizeTriggerNonce={petBotMinimizeNonce}
          onViewOpenChange={onPetBotViewOpenChange}
        />
      ) : null}
      </div>

      {user && isEmailVerified ? (
        <>
          <PilotGuidedTour
            open={pilotTourOpen}
            steps={getPilotTourSteps(portalMode === 'vet' ? 'vet' : 'owner')}
            currentStepIndex={pilotTourStepIndex}
            onChangeStep={setPilotTourStepIndex}
            onComplete={async () => {
              setPilotTourOpen(false);
              const nowIso = new Date().toISOString();
              const roleCtx = portalMode === 'vet' ? 'vet' : 'owner';
              await setDoc(
                doc(db, 'users', user.uid, 'onboarding', 'pilot'),
                {
                  uid: user.uid,
                  roleContext: roleCtx,
                  completedSteps: cloudPilotOnboarding?.completedSteps || [],
                  setupCompleted: cloudPilotOnboarding?.setupCompleted ?? false,
                  tourCompleted: true,
                  tourStep: getPilotTourSteps(roleCtx).length,
                  clinicNameHint: cloudPilotOnboarding?.clinicNameHint || '',
                  preferredReminderLead: cloudPilotOnboarding?.preferredReminderLead || '24h',
                  emergencyContactHint: cloudPilotOnboarding?.emergencyContactHint || '',
                  updatedAtIso: nowIso,
                  createdAt: cloudPilotOnboarding?.createdAt || serverTimestamp(),
                  updatedAt: serverTimestamp(),
                },
                { merge: true }
              ).catch(() => {});
              if (canTrackPilotUsage(analyticsConsentRef.current, user.uid, auth.currentUser?.uid, navigator.onLine, false)) await setDoc(doc(db, 'pilotAnalyticsEvents', sanitizeDocId('paev')), {
                uid: user.uid,
                roleContext: roleCtx,
                moduleId: activeModuleId,
                eventType: 'tour_complete',
                actionName: 'guided_tour_finished',
                dayKey: nowIso.slice(0, 10),
                createdAtIso: nowIso,
                createdAt: serverTimestamp(),
              }).catch(() => {});
              setStatusMessage('Recorrido guiado completado.');
            }}
            onClose={() => setPilotTourOpen(false)}
          />

          <OwnerProfileModal
            open={ownerProfileOpen && mobileOwnerShellActive && cloudUserProfile?.accountType === 'owner'}
            displayName={cloudUserProfile?.displayName || user.displayName || ''}
            email={user.email || ''}
            phone={user.phoneNumber || ''}
            emailVerified={isEmailVerified}
            photoURL={cloudUserProfile?.photoURL || user.photoURL || ''}
            createdAtLabel={cloudUserProfile?.createdAt?.toDate?.().toLocaleDateString('es-CO', { year: 'numeric', month: 'long' }) || ''}
            saving={savingOwnerProfile}
            onSave={handleSaveOwnerProfile}
            onClose={() => setOwnerProfileOpen(false)}
          />

          <PilotSetupWizardModal
            open={pilotSetupOpen}
            roleContext={portalMode === 'vet' ? 'vet' : 'owner'}
            state={
              cloudPilotOnboarding || {
                uid: user.uid,
                roleContext: portalMode === 'vet' ? 'vet' : 'owner',
                completedSteps: [],
                setupCompleted: false,
                tourCompleted: false,
                tourStep: 0,
                clinicNameHint: '',
                preferredReminderLead: portalMode === 'vet' ? '08:00-18:00' : '24h',
                emergencyContactHint: '',
                updatedAtIso: new Date().toISOString(),
              }
            }
            onSave={async (nextState) => {
              const nowIso = new Date().toISOString();
              await setDoc(
                doc(db, 'users', user.uid, 'onboarding', 'pilot'),
                {
                  ...nextState,
                  uid: user.uid,
                  updatedAtIso: nowIso,
                  createdAt: cloudPilotOnboarding?.createdAt || serverTimestamp(),
                  updatedAt: serverTimestamp(),
                },
                { merge: true }
              );
              if (canTrackPilotUsage(analyticsConsentRef.current, user.uid, auth.currentUser?.uid, navigator.onLine, false)) await setDoc(doc(db, 'pilotAnalyticsEvents', sanitizeDocId('paev')), {
                uid: user.uid,
                roleContext: nextState.roleContext,
                moduleId: activeModuleId,
                eventType: nextState.setupCompleted ? 'onboarding_complete' : 'onboarding_step',
                actionName: nextState.setupCompleted ? 'setup_completed' : 'setup_saved',
                dayKey: nowIso.slice(0, 10),
                createdAtIso: nowIso,
                createdAt: serverTimestamp(),
              }).catch(() => {});
              setStatusMessage('Asistente de configuración guardado.');
            }}
            onOpenHelpLegal={() => setPilotHelpOpen(true)}
            onClose={() => setPilotSetupOpen(false)}
          />

          <HelpCenterModal
            open={pilotHelpOpen}
            publishedLegalDocs={cloudPublishedLegalDocs}
            canLaunchTour={true}
            canLaunchSetup={true}
            canReportFeedback={true}
            contextLabel={portalMode === 'vet' ? 'Ayuda para tu clínica' : 'Ayuda para propietarios'}
            onStartTour={() => {
              setPilotTourStepIndex(0);
              setPilotTourOpen(true);
            }}
            onOpenSetup={() => setPilotSetupOpen(true)}
            onOpenFeedback={() => setPilotFeedbackOpen(true)}
            onClose={() => setPilotHelpOpen(false)}
          />

          <PilotFeedbackModal
            key={user.uid + ':' + portalMode}
            open={pilotFeedbackOpen}
            defaultModuleId={activeModuleId}
            portalMode={adminConsoleOpen && isAdminUser ? 'admin' : portalMode === 'vet' ? 'vet' : 'owner'}
            isDemoMode={false}
            recentFeedback={cloudUserFeedback}
            onSubmitFeedback={async (draft) => {
              if (!navigator.onLine || auth.currentUser?.uid !== user.uid) throw new Error('Sesión o conexión no disponible.');
              const nowIso = new Date().toISOString();
              const fbId = sanitizeDocId('pfb');
              await setDoc(doc(db, 'pilotFeedback', fbId), {
                authorUid: user.uid,
                authorName: (user.displayName || user.email || 'Participante Zoovio').slice(0, 80),
                portalMode: adminConsoleOpen && isAdminUser ? 'admin' : portalMode === 'vet' ? 'vet' : 'owner',
                moduleId: draft.moduleId,
                category: draft.category,
                severity: draft.severity,
                status: 'nuevo',
                title: draft.title,
                description: draft.description,
                stepsToReproduce: draft.stepsToReproduce,
                createdAtIso: nowIso,
                updatedAtIso: nowIso,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              if (canTrackPilotUsage(analyticsConsentRef.current, user.uid, auth.currentUser?.uid, navigator.onLine, false)) await setDoc(doc(db, 'pilotAnalyticsEvents', sanitizeDocId('paev')), {
                uid: user.uid,
                roleContext: adminConsoleOpen && isAdminUser ? 'admin' : portalMode === 'vet' ? 'vet' : 'owner',
                moduleId: draft.moduleId,
                eventType: 'feedback_submit',
                actionName: draft.category,
                dayKey: nowIso.slice(0, 10),
                createdAtIso: nowIso,
                createdAt: serverTimestamp(),
              }).catch(() => {});
            }}
            onClose={() => setPilotFeedbackOpen(false)}
          />

          <LegalConsentPromptModal
            open={
              !legalPromptDismissed &&
              getPendingPublishedLegalDocsForUser(
                cloudPublishedLegalDocs,
                cloudUserLegalAcceptances,
                user.uid
              ).length > 0
            }
            pendingDocs={getPendingPublishedLegalDocsForUser(
              cloudPublishedLegalDocs,
              cloudUserLegalAcceptances,
              user.uid
            )}
            onAcceptAll={async (docsToAccept) => {
              const nowIso = new Date().toISOString();
              const batch = writeBatch(db);
              for (const dItem of docsToAccept) {
                const acceptanceId = `${user.uid}_${dItem.id}`;
                batch.set(doc(db, 'legalAcceptances', acceptanceId), {
                  uid: user.uid,
                  docId: dItem.id,
                  docType: dItem.docType,
                  version: dItem.version,
                  roleContext: adminConsoleOpen && isAdminUser ? 'admin' : portalMode === 'vet' ? 'vet' : 'owner',
                  acceptedAtIso: nowIso,
                  createdAt: serverTimestamp(),
                });
              }
              await batch.commit();
              setStatusMessage('Aceptación legal registrada correctamente.');
            }}
            onDismissLater={() => setLegalPromptDismissed(true)}
          />
        </>
      ) : null}

      {mobileOwnerShellActive && mobileOwnerDecision.screen === 'owner-workspace' && accessDecision.canAccessOwnerWorkspace ? (
        <MobileOwnerTabBar activeTab={mobileOwnerActiveTab} onSelect={handleMobileOwnerTabSelect} />
      ) : null}

      {!mobileOwnerShellActive && user && isEmailVerified && accessDecision.screen !== 'email_verification' ? (
        <MobileBottomNav
          items={buildMobileBottomNavItems({
            portalMode,
            tiendasOpen,
            adminConsoleOpen,
            activeOwnerSection: zoovioPetSection,
            activeVetSection: zoovioVetSection,
            drawerOpen: moduleDrawerOpen,
            chatOpen: portalMode === 'vet' ? floatingVetChatOpen : floatingOwnerChatOpen,
            petBotOpen: petBotModuleOpen,
            showPetBot: Boolean(accessDecision.showPetBot),
            showDirectChat:
              (accessDecision.screen === 'owner_workspace' && !adminConsoleOpen && Boolean(currentPetSummary)) ||
              (accessDecision.screen === 'vet_workspace' && portalMode === 'vet'),
            unreadChatCount: portalMode === 'owner' ? ownerUnreadChatCount : 0,
            onSelectOwnerSection: (sec) => {
              if (petBotModuleOpen) setPetBotMinimizeNonce((prev) => prev + 1);
              setFloatingOwnerChatScope(null);
              handleSelectZoovioPetSection(sec);
            },
            onSelectVetSection: (sec) => {
              if (petBotModuleOpen) setPetBotMinimizeNonce((prev) => prev + 1);
              setFloatingVetChatOpen(false);
              setAdminConsoleOpen(false);
              setTiendasOpen(false);
              setPortalMode('vet');
              setZoovioVetSection(sec);
              scrollElementIntoViewCleanly('vetOverviewTitle');
            },
            onOpenMarket: () => {
              if (petBotModuleOpen) setPetBotMinimizeNonce((prev) => prev + 1);
              setFloatingOwnerChatScope(null);
              handleSelectModule('zoovio_tiendas');
            },
            onToggleChat: () => {
              if (portalMode === 'vet') {
                if (!floatingVetChatOpen && petBotModuleOpen) {
                  setPetBotMinimizeNonce((prev) => prev + 1);
                }
                setFloatingVetChatOpen((prev) => !prev);
              } else {
                if (!floatingOwnerChatOpen && petBotModuleOpen) {
                  setPetBotMinimizeNonce((prev) => prev + 1);
                }
                setFloatingOwnerChatScope((prev) =>
                  prev === floatingOwnerChatAccount ? null : floatingOwnerChatAccount
                );
              }
            },
            onTogglePetBot: () => {
              if (petBotModuleOpen) {
                setPetBotMinimizeNonce((prev) => prev + 1);
              } else {
                setFloatingOwnerChatScope(null);
                setFloatingVetChatOpen(false);
                setPetBotTriggerNonce((prev) => prev + 1);
              }
            },
            onToggleDrawer: () => setModuleDrawerOpen((prev) => !prev),
          })}
        />
      ) : null}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <ZoovioPetApp />
      </MotionConfig>
    </ErrorBoundary>
  );
}
