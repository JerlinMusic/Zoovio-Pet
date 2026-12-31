import { PetBotWidget } from '../PetBotWidget';
import { demoCalendarEvents, downloadDemoCalendar } from '../../lib/demoCalendar';
import { PushAlertsModal } from '../PushAlertsModal';
import { useContextReceipts, isContextUnread } from '../../lib/smartExperience';
import { collectContextAlerts, type ContextAlert } from '../../lib/contextAlerts';
import { Timestamp } from 'firebase/firestore';
import { buildClinicalFollowUps, type ClinicalFollowUp } from '../../lib/intelligentContinuity';
import { queueWorkspaceReveal } from '../../lib/workspaceViewport';
import { useModuleDrawerOpen } from '../../hooks/useModuleDrawerOpen';
import { WorkspaceMotion } from '../shell/WorkspaceMotion';
const DemoZoovioTiendasWorkspace = React.lazy(() =>
  import('../zoovioTiendas/ZoovioTiendasWorkspace').then((m) => ({ default: m.ZoovioTiendasWorkspace }))
);
import { UniversalSearchModal } from '../shell/UniversalSearchModal';
import { buildOwnerSearchSections } from '../../lib/workspaceSearchSections';
import { CareCalendarNotificationsSection } from '../zoovioPet/CareCalendarNotificationsSection';
import { mapSectionToOwnerTab, secondarySiblingTabs, ZOOVIO_PET_ALL_SECTIONS, ZOOVIO_PET_SECONDARY_PARENT } from '../../lib/workspaceNavigation';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  HeartPulse,
  IdCard,
  PawPrint,
  Sparkles,
} from 'lucide-react';
import {
  createIsolatedPilotDemoState,
  type IsolatedPilotDemoState,
} from '../../lib/pilotDemoData';
import { clearConsultationDraft, resetSyntheticConsultationDrafts } from '../../lib/zoovioVet';
import { getPilotTourSteps } from '../../lib/pilotResources';
import { buildUnifiedTreatmentEvents } from '../../lib/careHub';
import { buildPetTimelineEvents } from '../../lib/timeline';
import { buildLongitudinalHealthProfile } from '../../lib/zoovioHealth';
import { resolveInstitutionalMembership } from '../../lib/zoovioVetPermissions';
import type { ZoovioModuleDefinition, ZoovioModuleId } from '../../modules/registry';
import type {
  Appointment,
  ChatThread,
  ChatMessage,
  Clinic,
  ClinicService,
  PetDocument,
  MedicalRecord,
  PilotDemoRole,
  PilotFeedbackCategory,
  PilotFeedbackItem,
  PilotFeedbackSeverity,
  PilotOnboardingState,
  QrAccessToken,
} from '../../types/zoovioPet';
import type { ZoovioPetSectionId, ZoovioVetSectionId, OwnerWorkspaceTab } from '../../lib/workspaceNavigation';
import type { WeightChartPoint } from '../PetWeightChart';
import { InstitutionalHeader } from '../shell/InstitutionalHeader';
import { ModuleDrawer } from '../shell/ModuleDrawer';
import { MobileBottomNav, buildMobileBottomNavItems } from '../shell/MobileBottomNav';
import { SecondarySectionTabs } from '../shell/SecondarySectionTabs';
import { AppFooter } from '../shell/AppFooter';
import { ZoovioPetDashboard } from '../zoovioPet/ZoovioPetDashboard';
import { PrepareConsultModal } from '../PrepareConsultModal';
import { buildConsultationPrepSummaryNotes, createEmptyConsultPrepDraft, selectRecentConsultAntecedents } from '../../lib/consultPrep';
import { localDateIso, nextPatientAppointment } from '../../lib/zoovioDesign';
import type { ConsultPrepDraft, LostPetReport, OwnerPetEntry, PetCollaborator, SharedPacket } from '../../types/zoovioPet';
import { DocumentsInsurancePrivacySection } from '../zoovioPet/DocumentsInsurancePrivacySection';
import { ZoovioHealthWorkspace } from '../ZoovioHealthWorkspace';
import { BookingsServicesSection } from '../BookingsServicesSection';
import { TreatmentsRemindersSection } from '../TreatmentsRemindersSection';
import { DirectChatSection, type DirectChatDrafts } from '../DirectChatSection';
import { OwnerFloatingChat } from '../OwnerFloatingChat';
import { PetPassportSection } from '../PetPassportSection';
import { OwnerPreventiveHealthView } from '../zoovioPet/OwnerPreventiveHealthView';
import { evaluateUpcomingVaccines, formatVaccineCountdownEs } from '../../lib/vaccineAlerts';
import { PetManagementSection } from '../zoovioPet/PetManagementSection';
import { PetWellnessWorkspace } from '../zoovioPet/PetWellnessWorkspace';
import { LostPetEmergencySection } from '../zoovioPet/LostPetEmergencySection';
import { evaluateCompleteness } from '../../lib/completeness';
import { COLLABORATOR_ROLE_DEFAULTS } from '../../lib/zoovioPet';
import { DemoReminderPreferences, DEFAULT_DEMO_REMINDERS } from './DemoReminderPreferences';
import type { ConsultPrepSendIntent } from '../../lib/consultPrepSendIntent';
import { VetWorkspaceSection } from '../VetWorkspaceSection';
import { PilotUsabilityPanel } from './PilotUsabilityPanel';
import { PilotDemoBanner } from './PilotDemoBanner';
import { PilotGuidedTour } from './PilotGuidedTour';
import { PilotSetupWizardModal } from './PilotSetupWizardModal';
import { HelpCenterModal } from './HelpCenterModal';
import { PilotFeedbackModal } from './PilotFeedbackModal';

interface PilotDemoWorkspaceProps {
  initialRole: PilotDemoRole;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onExitDemo: () => void;
}

const DEMO_MODULES_OWNER: ZoovioModuleDefinition[] = [
  {
    id: 'zoovio_pet',
    name: 'Zoovio Pet',
    shortLabel: 'Pet',
    tagline: 'Perfil, identificación QR y bienestar',
    audience: 'owner',
  },
  {
    id: 'zoovio_health',
    name: 'Zoovio Health',
    shortLabel: 'Health',
    tagline: 'Expediente longitudinal y permisos',
    audience: 'shared',
  },
  {
    id: 'zoovio_connect',
    name: 'Zoovio Connect',
    shortLabel: 'Connect',
    tagline: 'Citas, tratamientos y chat directo',
    audience: 'shared',
  },
  {
    id: 'zoovio_tiendas',
    name: 'Zoovio Market',
    shortLabel: 'Market',
    tagline: 'Comida, ropa, accesorios y servicios no veterinarios',
    audience: 'shared',
  },
];

const DEMO_MODULES_VET: ZoovioModuleDefinition[] = [
  {
    id: 'zoovio_vet',
    name: 'Zoovio Vet',
    shortLabel: 'Vet',
    tagline: 'Operación clínica e historia veterinaria',
    audience: 'vet',
  },
  {
    id: 'zoovio_health',
    name: 'Zoovio Health',
    shortLabel: 'Health',
    tagline: 'Expedientes compartidos',
    audience: 'shared',
  },
  {
    id: 'zoovio_connect',
    name: 'Zoovio Connect',
    shortLabel: 'Connect',
    tagline: 'Agenda y mensajes directos',
    audience: 'shared',
  },
  {
    id: 'zoovio_tiendas',
    name: 'Zoovio Market',
    shortLabel: 'Market',
    tagline: 'Comida, ropa, accesorios y servicios no veterinarios',
    audience: 'shared',
  },
];

function extractRecordWeightKg(payloadJson?: string): number | undefined {
  if (!payloadJson) return undefined;
  try {
    const parsed = JSON.parse(payloadJson) as { weightKg?: unknown };
    return typeof parsed.weightKg === 'number' && parsed.weightKg > 0
      ? parsed.weightKg
      : undefined;
  } catch {
    return undefined;
  }
}

export const PilotDemoWorkspace: React.FC<PilotDemoWorkspaceProps> = ({
  initialRole,
  theme,
  onToggleTheme,
  onExitDemo,
}) => {
  const [studyResetEpoch,setStudyResetEpoch]=useState(0);
  useEffect(() => () => resetSyntheticConsultationDrafts(), []);
  const [demoSearchOpen,setDemoSearchOpen]=useState(false);
  const [demoRole, setDemoRole] = useState<PilotDemoRole>(initialRole);
  const [demoState, setDemoState] = useState<IsolatedPilotDemoState>(() =>
    createIsolatedPilotDemoState()
  );
  const [activePetId, setActivePetId] = useState<string>('demo_pet_luna');
  const [ownerCareTarget, setOwnerCareTarget] = useState<ClinicalFollowUp | null>(null);
  const [ownerHealthShortcut, setOwnerHealthShortcut] = useState<{
    petId: string;
    section: 'documentos' | 'historial';
  } | null>(null);
  const [ownerSection, setOwnerSection] = useState<ZoovioPetSectionId>('resumen');
  const [ownerTab, updateOwnerTab] = useState<OwnerWorkspaceTab>('inicio');
  const [ownerConnectView, setOwnerConnectView] = useState<'reservas' | 'catalogo'>('reservas');
  const [identificationReveal, setIdentificationReveal] = useState(0);
  const [ownerDestination, setOwnerDestination] = useState<{ id: string } | null>(null);
  const [demoChatOpenRequest, setDemoChatOpenRequest] = useState(0);
  const [demoChatWindowOpen, setDemoChatWindowOpen] = useState(false);
  const [demoVetChatDock, setDemoVetChatDock] = useState<HTMLDivElement | null>(null);
  const [demoVetChatOpen, setDemoVetChatOpen] = useState(false);
  const [demoPetBotToolsHost, setDemoPetBotToolsHost] = useState<HTMLDivElement | null>(null);
  const [demoPetBotOpen, setDemoPetBotOpen] = useState(false);
  const [demoPetBotTriggerNonce, setDemoPetBotTriggerNonce] = useState(0);
  const [demoPetBotMinimizeNonce, setDemoPetBotMinimizeNonce] = useState(0);
  const handleDemoPetBotOpen = useCallback((open: boolean) => {
    setDemoPetBotOpen(open);
    if (open) setDemoVetChatOpen(false);
  }, []);
  const [demoChatDrafts, setDemoChatDrafts] = useState<DirectChatDrafts>({});
  const demoChatSendingRef = useRef(false);
  const demoChatSequence = useRef(0);
  const setOwnerTab = (target: OwnerWorkspaceTab, view: 'reservas' | 'catalogo' = 'reservas', reveal = true) => {
    const id = target === 'tratamientos' ? 'medAdherenceTitle'
      : target === 'reservas' && view !== 'catalogo' ? 'appointmentsListTitle' : '';
    setAppointmentRevealId('');
    setOwnerDestination(reveal && id ? { id } : null);
    if (reveal && target === 'pasaporte') setIdentificationReveal(nonce => nonce + 1);
    setOwnerConnectView(view);
    if (view !== 'catalogo') setCatalogOpenRequest(0);
    if (target === 'chat') setDemoChatWindowOpen(false);
    setDemoChatOpenRequest(target === 'chat' ? ++demoChatSequence.current : 0);
    updateOwnerTab(target === 'chat' ? 'reservas' : target);
  };
  useEffect(() => {
    if (!ownerDestination || demoRole !== 'owner') return;
    return queueWorkspaceReveal(() => document.getElementById(ownerDestination.id), true);
  }, [ownerDestination, demoRole]);
  const [appointmentRevealId, setAppointmentRevealId] = useState('');
  const [catalogOpenRequest, setCatalogOpenRequest] = useState(0);
  const catalogRequestSequence = useRef(0);
  const openOwnerCatalog = () => {
    setOwnerSection('reservas_chat');
    setOwnerTab('reservas', 'catalogo');
    setCatalogOpenRequest(++catalogRequestSequence.current);
  };
  const [vetChatOpenRequest, setVetChatOpenRequest] = useState(0);
  const [vetSection, setVetSection] = useState<ZoovioVetSectionId>('dashboard');
  const [selectedThreadId, setSelectedThreadId] = useState<string>('demo_thread_1');
  const [demoAlertsOpen,setDemoAlertsOpen]=useState(false);
  const [demoAlertsEnabled,setDemoAlertsEnabled]=useState({owner:true,vet:true});
  const [reminders, setReminders] = useState(DEFAULT_DEMO_REMINDERS);
  const [lostReports, setLostReports] = useState<LostPetReport[]>([]);
  const [demoCollaborators, setDemoCollaborators] = useState<PetCollaborator[]>([]);
  const consultSendMemory = useRef(new Map<string, ConsultPrepSendIntent>());
  const ownerReceipts=useContextReceipts('demo:owner:'+studyResetEpoch,false);
  const vetReceipts=useContextReceipts('demo:vet:'+studyResetEpoch,false);
  const {receipts:demoReceipts,mark:markDemoAlerts}=demoRole==='owner'?ownerReceipts:vetReceipts;
  const vaccineAlerts = useMemo(() => reminders.vaccines ? evaluateUpcomingVaccines(
    demoState.pets, demoState.recordsByPetId, reminders.vaccineLead, new Date(), demoState.documentsByPetId
  ) : [], [demoState.pets, demoState.recordsByPetId, demoState.documentsByPetId, reminders.vaccines, reminders.vaccineLead]);
  const today = localDateIso(new Date());
  const demoContextAlerts: ContextAlert[] = collectContextAlerts({
    uid: demoRole==='owner'?demoState.demoOwnerUid:demoState.demoVetOwnerUid, role:demoRole,
    clinicOwnerId:demoState.demoVetOwnerUid, clinicId:demoState.demoClinic.id, threads:demoState.chatThreads,
    appointments:demoState.appointments, clinicOps:demoState.clinicVetOps, today,
  });
  if (demoRole === 'owner') demoContextAlerts.push(...vaccineAlerts.map(item => ({
    id: 'demo-vaccine:' + item.recordId, category: 'alerta' as const, title: item.vaccineTitle,
    petId: item.petId, target: 'prevencion', priority: item.daysRemaining <= 1 ? 'alta' as const : 'media' as const,
    body: item.petName + ' · ' + formatVaccineCountdownEs(item.daysRemaining), revision: item.nextDueDate,
  })));
  const { mobileOpen: drawerOpen, setMobileOpen: setDrawerOpen, expanded: drawerExpanded } = useModuleDrawerOpen();

  useEffect(() => {
    if (ownerCareTarget && (demoRole !== 'owner' || ownerSection !== 'expediente' ||
      ownerCareTarget.petId !== activePetId)) setOwnerCareTarget(null);
  }, [ownerCareTarget, demoRole, ownerSection, activePetId]);

  // Pilot overlays inside isolated demo
  const [prepOpen, setPrepOpen] = useState(false);
  const [prepDrafts,setPrepDrafts]=useState<Record<string,ConsultPrepDraft>>({});
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStepIndex, setTourStepIndex] = useState(0);
  const [setupOpen, setSetupOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [demoNotice, setDemoNotice] = useState('');
  const [tiendasOpen, setTiendasOpen] = useState(false);

  const authorizedModules =
    demoRole === 'vet' ? DEMO_MODULES_VET : DEMO_MODULES_OWNER;

  const activeModuleId: ZoovioModuleId = useMemo(() => {
    if (tiendasOpen) return 'zoovio_tiendas';
    if (demoRole === 'vet') return vetSection === 'historia' ? 'zoovio_health' : ['mensajes', 'seguimientos'].includes(vetSection) ? 'zoovio_connect' : 'zoovio_vet';
    if (ownerSection === 'expediente') return 'zoovio_health';
    if (ownerTab === 'reservas' || ownerTab === 'tratamientos' || ownerTab === 'chat') {
      return 'zoovio_connect';
    }
    return 'zoovio_pet';
  }, [tiendasOpen, demoRole, ownerSection, ownerTab, vetSection]);

  const activePet = useMemo(
    () => demoState.pets.find((p) => p.id === activePetId) || demoState.pets[0],
    [demoState.pets, activePetId]
  );

  const demoExportableEvents = demoCalendarEvents(demoState.appointments);
  const managedDemoPets = useMemo(() => demoState.pets.map(pet => ({
    ...pet, habitualClinicName: pet.habitualClinicName ?? '',
    completenessPercent: evaluateCompleteness({
      ...pet, petName: pet.name, neuteredKnown: true, passport: demoState.passportsByPetId[pet.id],
      ownerName: demoState.demoOwnerName, documentCount: demoState.documentsByPetId[pet.id]?.length ?? 0,
      vaccineCount: (demoState.recordsByPetId[pet.id] ?? []).filter(record => record.category === 'vacuna').length,
    }).percentage,
  })), [demoState.pets, demoState.passportsByPetId, demoState.documentsByPetId, demoState.recordsByPetId, demoState.demoOwnerName]);

  const activeRecords = demoState.recordsByPetId[activePet.id] || [];
  const clinicalFollowUps = buildClinicalFollowUps(Object.values(demoState.recordsByPetId).flat(),demoState.pets.map(p=>p.id));
  const activeDocs = demoState.documentsByPetId[activePet.id] || [];
  const activePassport = demoState.passportsByPetId[activePet.id] || null;
  const activeMedPlans = demoState.medicationPlans.filter((m) => m.petId === activePet.id);
  const activeDoseLogs = activeMedPlans.flatMap((m) => demoState.doseLogsByPlan[m.id] || []);
  const activeOwnerAdherence = activeMedPlans.flatMap(
    (m) => demoState.ownerAdherenceLogsByPlan[m.id] || []
  );

  const healthProfile = useMemo(
    () =>
      buildLongitudinalHealthProfile({
        pet: activePet,
        passport: activePassport,
        records: activeRecords,
        documents: activeDocs,
        medicationPlans: activeMedPlans,
        doseLogs: activeDoseLogs,
        ownerAdherenceLogs: activeOwnerAdherence,
        appointments: demoState.appointments.filter((a) => a.petId === activePet.id),
      }),
    [
      activePet,
      activePassport,
      activeRecords,
      activeDocs,
      activeMedPlans,
      activeDoseLogs,
      activeOwnerAdherence,
      demoState.appointments,
    ]
  );

  const demoTimelineByPet = useMemo(()=>Object.fromEntries(demoState.pets.map(pet=>[pet.id,buildPetTimelineEvents({
    petId:pet.id,petName:pet.name,speciesLabel:pet.species,petBirthDate:pet.birthDate,initialWeightKg:pet.weightKg,
    entries:(demoState.recordsByPetId[pet.id]||[]).map(r=>({
      id:r.id,source:'record' as const,title:r.title,typeLabel:r.category==='vacuna'?'Vacuna':'Consulta',
      date:r.date,clinic:r.clinicOrVet,statusLabel:'Registro clínico verificado',weightKg:extractRecordWeightKg(r.structuredPayloadJson),
      notes:r.notes,followUp:r.nextDueDate,rawRecord:r
    })),
    appointments:demoState.appointments.filter(a=>a.petId===pet.id)
  })])),[demoState.pets,demoState.recordsByPetId,demoState.appointments]);

  const timelineEvents = useMemo(
    () =>
      buildPetTimelineEvents({
        petId: activePet.id,
        petName: activePet.name,
        speciesLabel: activePet.species,
        petBirthDate: activePet.birthDate,
        initialWeightKg: activePet.weightKg,
        entries: [
          ...activeRecords.map((r) => ({
            id: r.id,
            source: 'record' as const,
            title: r.title,
            typeLabel: r.category === 'vacuna' ? 'Vacuna' : 'Consulta',
            date: r.date,
            clinic: r.clinicOrVet,
            statusLabel: 'Registro clínico verificado',
            weightKg: extractRecordWeightKg(r.structuredPayloadJson),
            notes: r.notes,
            followUp: r.nextDueDate,
            rawRecord: r,
          })),
          ...activeDocs.map((d: PetDocument) => ({
            id: d.id,
            source: 'document' as const,
            title: d.title,
            typeLabel: d.docType === 'carne_vacunas' ? 'Vacuna' : 'Examen',
            date: d.date,
            clinic: d.clinicSource,
            statusLabel: 'Registro clínico verificado',
            notes: d.notes,
            fileName: d.fileName,
            fileDataUrl: d.fileDataUrl,
            sample: true,
            rawDoc: d,
          })),
        ],
        appointments: demoState.appointments.filter((a) => a.petId === activePet.id),
      }),
    [activePet, activeRecords, activeDocs, demoState.appointments]
  );

  const treatmentEvents = useMemo(
    () =>
      buildUnifiedTreatmentEvents({
        records: activeRecords.map((r) => ({
          id: r.id,
          petId: r.petId,
          petName: activePet.name,
          category: r.category,
          title: r.title,
          date: r.date,
          nextDueDate: r.nextDueDate,
          clinic: r.clinicOrVet,
          status: r.status,
        })),
        appointments: demoState.appointments,
        medicationPlans: demoState.medicationPlans,
        doseLogs: Object.values(demoState.doseLogsByPlan).flat(),
      }),
    [
      activeRecords,
      activePet.name,
      demoState.appointments,
      demoState.medicationPlans,
      demoState.doseLogsByPlan,
    ]
  );

  const weightPoints = useMemo<WeightChartPoint[]>(() => {
    const pts: WeightChartPoint[] = [];
    activeRecords.forEach((r, idx) => {
      const w = extractRecordWeightKg(r.structuredPayloadJson);
      if (w) {
        pts.push({
          key: `rec_${r.id}_${idx}`,
          date: r.date,
          label: r.date,
          weightKg: w,
          clinic: r.clinicOrVet,
          notes: r.notes,
          typeLabel: 'Consulta clínica',
        });
      }
    });

    demoState.ownerEntries.forEach((e, idx) => {
      if (e.petId !== activePet.id || e.entryType !== 'owner_weight') return;
      const w = extractRecordWeightKg(e.payloadJson);
      if (w) {
        pts.push({
          key: `own_${e.id}_${idx}`,
          date: e.entryDate,
          label: e.entryDate,
          weightKg: w,
          clinic: 'Pesaje en casa',
          notes: e.notes,
          typeLabel: 'Aporte propietario',
        });
      }
    });

    return pts.sort((a, b) => a.date.localeCompare(b.date));
  }, [activeRecords, demoState.ownerEntries, activePet.id]);

  const latestHomeWeightKg = useMemo(() => {
    const entry = demoState.ownerEntries.find(
      (e) => e.petId === activePet.id && e.entryType === 'owner_weight'
    );
    return entry ? extractRecordWeightKg(entry.payloadJson) || null : null;
  }, [demoState.ownerEntries, activePet.id]);

  const tourSteps = useMemo(() => getPilotTourSteps(demoRole), [demoRole]);
  const vetInstitutionalAccess = useMemo(
    () =>
      resolveInstitutionalMembership({
        callerUid: demoState.demoVetOwnerUid,
        activeClinic: demoState.demoClinic,
        memberships: [],
        fallbackOwnerName: demoState.demoVetName,
      }),
    [demoState.demoVetOwnerUid, demoState.demoClinic, demoState.demoVetName]
  );

  const openOwnerHealthSection = (section: 'documentos' | 'historial') => {
    setOwnerCareTarget(null);
    setOwnerHealthShortcut({ petId: activePet.id, section });
    setOwnerSection('expediente');
    setOwnerTab('inicio');
  };

  const navigateOwnerSection = (section: ZoovioPetSectionId) => {
    setOwnerSection(section);
    setOwnerTab(mapSectionToOwnerTab(section));
  };

  const saveDemoOwnerEntry = async (
    petId: string, entryType: OwnerPetEntry['entryType'], entryDate: string, title: string, payload: unknown,
    id = 'demo_entry_' + crypto.randomUUID(),
  ) => {
    const now = new Date().toISOString();
    setDemoState(prev => {
      if (!prev.pets.some(pet => pet.id === petId)) return prev;
      const existing = prev.ownerEntries.find(entry => entry.id === id);
      const entry: OwnerPetEntry = { id, ownerId: prev.demoOwnerUid, petId, entryType, entryDate, title,
        payloadJson: JSON.stringify(payload), sourceOrigin: 'aporte_propietario', createdAtIso: existing?.createdAtIso ?? now, updatedAtIso: now };
      return { ...prev, ownerEntries: [entry, ...prev.ownerEntries.filter(item => item.id !== id)] };
    });
  };

  const deleteDemoOwnerEntry = async (id: string) =>
    setDemoState(prev => ({ ...prev, ownerEntries: prev.ownerEntries.filter(entry => entry.id !== id) }));

  const makeDemoThread = (clinic: Clinic, petId: string, petName: string): ChatThread => ({
    id: `demo_thread_${clinic.id}_${petId}`, ownerId: demoState.demoOwnerUid, ownerName: demoState.demoOwnerName,
    petId, petName, clinicId: clinic.id, clinicName: clinic.name, clinicOwnerId: clinic.ownerId,
    lastMessage: '', lastSenderRole: 'owner',
  });

  const getDemoThread = (state: IsolatedPilotDemoState, candidate: ChatThread) =>
    state.chatThreads.find(thread => thread.clinicId === candidate.clinicId && thread.petId === candidate.petId) ?? candidate;

  const startDemoThread = async (clinic: Clinic, petId: string, petName: string) => {
    const candidate = makeDemoThread(clinic, petId, petName);
    const thread = getDemoThread(demoState, candidate);
    setDemoState(prev => getDemoThread(prev, candidate) === candidate
      ? { ...prev, chatThreads: [candidate, ...prev.chatThreads] } : prev);
    setActivePetId(petId);
    setSelectedThreadId(thread.id);
    return thread.id;
  };

  const openDemoChat = async (clinic: Clinic, petId: string, petName: string) => {
    await startDemoThread(clinic, petId, petName);
    setOwnerSection('reservas_chat');
    setOwnerTab('chat');
  };

  const sendDemoMessage = async (role: PilotDemoRole, params: Pick<ChatMessage, 'text' | 'messageType' | 'healthStatus'> & {
    thread: ChatThread; attachmentPacketId?: string; attachmentTitle?: string;
  }) => {
    const stamp = Timestamp.now();
    const id = 'demo_msg_' + crypto.randomUUID();
    setDemoState(prev => {
      const thread = prev.chatThreads.find(item => item.id === params.thread.id);
      if (!thread) return prev;
      const message: ChatMessage = {
        id, threadId: thread.id, ownerId: thread.ownerId, clinicOwnerId: thread.clinicOwnerId,
        senderRole: role, senderId: role === 'owner' ? prev.demoOwnerUid : prev.demoVetOwnerUid,
        senderName: role === 'owner' ? prev.demoOwnerName : prev.demoVetName, messageType: params.messageType,
        healthStatus: params.healthStatus, text: params.text, createdAt: stamp,
        attachmentPacketId: params.attachmentPacketId || '', attachmentTitle: params.attachmentTitle || '',
      };
      const countKey = role === 'owner' ? 'unreadVetCount' : 'unreadOwnerCount';
      return { ...prev, chatThreads: prev.chatThreads.map(item => item.id === thread.id ? {
        ...item, lastMessage: message.text, lastSenderRole: role, lastMessageAt: stamp,
        [countKey]: (item[countKey] || 0) + 1,
      } : item), messagesByThread: {
        ...prev.messagesByThread, [thread.id]: [...(prev.messagesByThread[thread.id] || []), message],
      } };
    });
  };

  const markDemoThreadRead = (role: PilotDemoRole, thread: ChatThread) => {
    const key = role === 'owner' ? 'unreadOwnerCount' : 'unreadVetCount';
    setDemoState(prev => prev.chatThreads.some(item => item.id === thread.id && !!item[key]) ? {
      ...prev, chatThreads: prev.chatThreads.map(item => item.id === thread.id ? { ...item, [key]: 0 } : item),
    } : prev);
  };

  const prepareHistory = activeRecords.map(record => ({
    id: record.id, title: record.title, typeLabel: record.category, date: record.date,
    clinic: record.clinicOrVet, notes: record.notes,
  }));
  const sendDemoPreparation = async ({ clinic, draft, requestId }: { clinic: Clinic; draft: ConsultPrepDraft; requestId: string }) => {
    if (!demoState.clinics.some(item => item.id === clinic.id)) throw new Error('Selecciona una clínica de la demo.');
    const ts = Timestamp.now();
    const reason = draft.reason.trim() || 'Preparación de consulta veterinaria';
    const packet: SharedPacket = {
      id: requestId, ownerId: demoState.demoOwnerUid, petId: activePet.id, petName: activePet.name,
      petSpecies: activePet.species, petBreed: activePet.breed, petWeightKg: activePet.weightKg, petPhotoUrl: '',
      clinicId: clinic.id, clinicName: clinic.name, clinicOwnerId: clinic.ownerId, reason,
      summaryNotes: buildConsultationPrepSummaryNotes(draft, selectRecentConsultAntecedents(prepareHistory)),
      allergiesSnapshot: activePassport?.allergies ?? [], medicationsSnapshot: activePassport?.permanentMedications ?? [],
      vaccinesSnapshot: activeRecords.filter(record => record.category === 'vacuna').map(record => record.title),
      attachedDocumentTitles: activeDocs.map(item => item.title), status: 'activo', createdAt: ts, updatedAt: ts,
    };
    const candidate = makeDemoThread(clinic, activePet.id, activePet.name);
    setDemoState(prev => {
      if (prev.sharedPackets.some(item => item.id === packet.id)) return prev;
      const thread = getDemoThread(prev, candidate);
      const text = 'Preparación de consulta (demo): ' + reason;
      const updatedThread: ChatThread = { ...thread, lastMessage: text, lastMessageAt: ts, lastSenderRole: 'owner',
        unreadVetCount: (thread.unreadVetCount || 0) + 1 };
      return { ...prev, sharedPackets: [packet, ...prev.sharedPackets],
        chatThreads: [updatedThread, ...prev.chatThreads.filter(item => item.id !== thread.id)],
        messagesByThread: { ...prev.messagesByThread, [thread.id]: [...(prev.messagesByThread[thread.id] || []), {
          id: 'demo_msg_' + requestId, threadId: thread.id, ownerId: prev.demoOwnerUid, clinicOwnerId: clinic.ownerId,
          senderId: prev.demoOwnerUid, senderName: prev.demoOwnerName, senderRole: 'owner', messageType: 'texto',
          text, attachmentPacketId: requestId, attachmentTitle: 'Preparación de consulta (demo)', createdAt: ts,
        }] },
      };
    });
    return { clinicName: clinic.name, packetId: requestId, chatConfirmed: true };
  };

  const handleSelectModule = (modId: ZoovioModuleId) => {
    if (modId === 'zoovio_tiendas') {
      setTiendasOpen(true);
      return;
    }
    setTiendasOpen(false);
    if (modId === 'zoovio_vet') {
      setDemoRole('vet');
      setVetSection('dashboard');
      return;
    }
    // Shared modules retain the clinical context, just as in the authenticated workspace.
    if (demoRole === 'vet' && (modId === 'zoovio_health' || modId === 'zoovio_connect')) {
      if (modId === 'zoovio_connect') setDemoVetChatOpen(false);
      setVetSection(modId === 'zoovio_health' ? 'historia' : 'seguimientos');
      return;
    }
    setDemoRole('owner');
    if (modId === 'zoovio_health') {
      setOwnerSection('expediente');
      setOwnerTab('inicio');
    } else if (modId === 'zoovio_connect') {
      setOwnerSection('reservas_chat');
      setOwnerTab('reservas');
    } else {
      setOwnerSection('resumen');
      setOwnerTab('inicio');
    }
  };

  const closeDemoOverlays = () => {
    setPrepOpen(false); setTourOpen(false); setSetupOpen(false); setHelpOpen(false);
    setFeedbackOpen(false); setDemoSearchOpen(false); setDemoAlertsOpen(false); setOwnerCareTarget(null);
    setOwnerHealthShortcut(null);
    setDemoChatWindowOpen(false);
    setDemoVetChatOpen(false);
    setTiendasOpen(false);
  };
  const switchDemoRole = (role: PilotDemoRole) => {
    if (role === demoRole) return;
    closeDemoOverlays();
    setDemoRole(role);
    setDemoNotice('Perfil de demostración cambiado. Los registros ficticios permanecen aislados.');
  };
  const exitDemo = () => { resetSyntheticConsultationDrafts(); onExitDemo(); };

  const handleResetDemo = () => {
    resetSyntheticConsultationDrafts();
    closeDemoOverlays();
    for (const pet of demoState.pets) clearConsultationDraft(demoState.demoVetOwnerUid, pet.id);
    setStudyResetEpoch(v=>v+1);
    setReminders(DEFAULT_DEMO_REMINDERS);
    setDemoAlertsEnabled({ owner: true, vet: true });
    setLostReports([]);
    setDemoCollaborators([]);
    setSelectedThreadId('demo_thread_1');
    setDemoChatDrafts({});
    setCatalogOpenRequest(0);
    consultSendMemory.current.clear();
    setDemoState(createIsolatedPilotDemoState());
    setPrepOpen(false);
    setPrepDrafts({});
    setActivePetId('demo_pet_luna');
    setOwnerSection('resumen');
    setOwnerTab('inicio');
    setVetSection('dashboard');
    setDemoNotice('Datos sintéticos del modo demostración reiniciados a su estado inicial.');
  };

  const handleSaveDemoSetup = (nextState: PilotOnboardingState) => {
    setDemoState((prev) =>
      demoRole === 'vet'
        ? { ...prev, onboardingVet: nextState }
        : { ...prev, onboardingOwner: nextState }
    );
    setDemoNotice('Asistente de configuración guardado en memoria temporal de la demo.');
  };

  const handleSubmitDemoFeedback = (draft: {
    moduleId: string;
    category: PilotFeedbackCategory;
    severity: PilotFeedbackSeverity;
    title: string;
    description: string;
    stepsToReproduce: string;
  }) => {
    const nowIso = new Date().toISOString();
    const item: PilotFeedbackItem = {
      id: `demo_fb_${crypto.randomUUID()}`,
      authorUid: demoRole === 'vet' ? demoState.demoVetOwnerUid : demoState.demoOwnerUid,
      authorName: demoRole === 'vet' ? demoState.demoVetName : demoState.demoOwnerName,
      portalMode: demoRole,
      moduleId: draft.moduleId,
      category: draft.category,
      severity: draft.severity,
      status: 'nuevo',
      title: draft.title,
      description: draft.description,
      stepsToReproduce: draft.stepsToReproduce,
      isDemoOnly: true,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    setDemoState((prev) => ({
      ...prev,
      feedbackItems: [item, ...prev.feedbackItems],
    }));
  };

  const handleCreateDemoAppointment = async (params: {
    clinic: Clinic;
    service: ClinicService | null;
    requestedDate: string;
    requestedTime: string;
    reason: string;
    ownerNotes: string;
    packetId?: string;
  }) => {
    const nextAppt: Appointment = {
      id: `demo_appt_${Date.now()}`,
      ownerId: demoState.demoOwnerUid,
      ownerName: demoState.demoOwnerName,
      petId: activePet.id,
      petName: activePet.name,
      petSpecies: activePet.species,
      clinicId: params.clinic.id,
      clinicName: params.clinic.name,
      clinicOwnerId: params.clinic.ownerId,
      packetId: params.packetId || '',
      requestedDate: params.requestedDate,
      requestedTime: params.requestedTime,
      reason: params.service && params.reason !== params.service.name
        ? `${params.service.name} · ${params.reason}`
        : params.reason,
      status: 'solicitada',
      clinicNotes: '',
      ownerNotes: params.ownerNotes,
      durationMinutes: params.service?.durationMinutes || 30,
    };
    setDemoState((prev) => ({
      ...prev,
      appointments: [nextAppt, ...prev.appointments],
    }));
    setDemoNotice('Cita creada únicamente en el entorno aislado de demostración.');
  };

  const handleToggleOwnerAdherence = async (params: {
    plan: (typeof activeMedPlans)[number];
    doseDate: string;
    slotIndex: number;
    scheduledTime: string;
    taken: boolean;
    adherenceStatus?: 'tomada' | 'omitida';
    notes?: string;
  }) => {
    const logId = `demo_adh_${Date.now()}`;
    setDemoState((prev) => ({
      ...prev,
      ownerAdherenceLogsByPlan: {
        ...prev.ownerAdherenceLogsByPlan,
        [params.plan.id]: [
          ...(prev.ownerAdherenceLogsByPlan[params.plan.id] || []),
          {
            id: logId,
            planId: params.plan.id,
            petId: params.plan.petId,
            ownerId: demoState.demoOwnerUid,
            doseDate: params.doseDate,
            slotIndex: params.slotIndex,
            scheduledTime: params.scheduledTime,
            takenByOwnerReport: params.taken,
            adherenceStatus: params.adherenceStatus || (params.taken ? 'tomada' : 'omitida'),
            administeredAtIso: new Date().toISOString(),
            notes: params.notes || '',
            recordedByRole: 'owner',
          },
        ],
      },
    }));
  };

  const currentOnboardingState =
    demoRole === 'vet' ? demoState.onboardingVet : demoState.onboardingOwner;

  const demoUnreadChatCount = demoState.chatThreads.reduce((count, thread) =>
    thread.archivedByOwner ? count : count + (thread.unreadOwnerCount ?? 0), 0);
  const ownerChatProps = {
    demo: true,
    compactLayout: true,
    interactionActive: !demoChatWindowOpen,
    sharedComposer: { drafts: demoChatDrafts, setDrafts: setDemoChatDrafts, sendingRef: demoChatSendingRef },
    viewerRole: 'owner',
    isCloudMode: false,
    isOnline: true,
    threads: demoState.chatThreads,
    selectedThreadId,
    onSelectThread: setSelectedThreadId,
    messages: demoState.messagesByThread[selectedThreadId] || [],
    attachments: [],
    messagesByThread: demoState.messagesByThread,
    clinics: demoState.clinics,
    appointments: demoState.appointments,
    packets: demoState.sharedPackets,
    activePetId: activePet.id,
    activePetName: activePet.name,
    onStartThreadWithClinic: startDemoThread,
    onSendMessage: params => sendDemoMessage('owner', params),
    onMarkThreadRead: thread => markDemoThreadRead('owner', thread),
  } satisfies React.ComponentProps<typeof DirectChatSection>;

  return (
    <>
      <a href="#main-content" className="skip-link">
        Saltar al contenido principal
      </a>

      <PushAlertsModal demo isOpen={demoAlertsOpen} onClose={()=>setDemoAlertsOpen(false)}
        profile={demoRole} demoPreferences={demoRole==='owner' ? <DemoReminderPreferences value={reminders} onChange={setReminders} appointment={nextPatientAppointment(demoState.appointments,activePet.id,today)} /> : undefined} contextAlerts={demoContextAlerts} receipts={demoReceipts} onMarkContext={markDemoAlerts} contextEnabled={demoAlertsEnabled[demoRole]}
        onContextEnabledChange={enabled=>setDemoAlertsEnabled(prev=>({...prev,[demoRole]:enabled}))}
        onContextAlert={alert=>{setDemoAlertsOpen(false); if(demoRole==='vet'){if(alert.category==='mensaje'){setDemoVetChatOpen(false);setSelectedThreadId(alert.target);setVetChatOpenRequest(request => request + 1);setVetSection('mensajes');}else setVetSection(alert.target==='triaje'?'triaje':'agenda');}
          else {if(alert.petId)setActivePetId(alert.petId);if(alert.category==='mensaje'){setSelectedThreadId(alert.target);setOwnerSection('reservas_chat');setOwnerTab('chat');}else if(alert.target==='prevencion'){navigateOwnerSection('prevencion');}else {navigateOwnerSection('reservas_chat');}}}}
        subscription={null} alerts={[]} upcomingVaccineAlerts={[]} tomorrowAppointmentAlerts={[]} unreadCount={0} subscribing={false} statusNotice={null}
        onSubscribe={async()=>{}} onUnsubscribe={async()=>{}} onUpdatePreferences={async()=>{}} onSendTestAlert={async()=>{}} onMarkRead={async()=>{}} onMarkAllRead={async()=>{}} onDeleteAlert={async()=>{}} onOpenAlertTarget={()=>{}} />
      <InstitutionalHeader
        authorizedModules={authorizedModules}
        activeModuleId={activeModuleId}
        onSelectModule={handleSelectModule}
        onToggleDrawer={() => setDrawerOpen((prev) => !prev)}
        drawerOpen={drawerExpanded}
        onOpenContextualSearch={()=>demoRole==='vet'?window.dispatchEvent(new Event('zoovio-vet-search')):setDemoSearchOpen(true)}
        contextualSearchLabel="Buscar en Zoovio PET"
        isOnline={true}
        syncOutboxCount={0}
        showAlerts={true}
        unreadAlertsCount={demoAlertsEnabled[demoRole] ? demoContextAlerts.reduce((sum,a)=>sum+(isContextUnread(a,demoReceipts)?(a.category==='mensaje'?(a.count||0):1):0),0) : 0}
        activeConditionAlertsCount={0}
        onOpenAlerts={() => setDemoAlertsOpen(true)}
        canSwitchPortals={true}
        canAccessOwnerWorkspace={true}
        portalMode={demoRole}
        onSwitchPortal={(mode) => {
          if (mode === 'owner' || mode === 'vet') switchDemoRole(mode);
        }}
        theme={theme}
        onToggleTheme={onToggleTheme}
        userDisplayName={demoRole === 'vet' ? demoState.demoVetName : demoState.demoOwnerName}
        userSecondaryLabel="Sesión demostración aislada"
        userRoleLabel={
          demoRole === 'vet' ? 'Demo Veterinaria Independiente' : 'Demo Propietario'
        }
        isAdminUser={false}
        onOpenHelpCenter={() => setHelpOpen(true)}
        onOpenFeedbackModal={() => setFeedbackOpen(true)}
        onOpenSetupWizard={() => setSetupOpen(true)}
        onStartGuidedTour={() => {
          setTourStepIndex(0);
          setTourOpen(true);
        }}
        onSignOut={exitDemo}
        signOutLabel="Salir de demo"
      />

      <UniversalSearchModal open={demoSearchOpen&&demoRole==='owner'} onClose={()=>setDemoSearchOpen(false)} results={[
        ...buildOwnerSearchSections(navigateOwnerSection, openOwnerCatalog),
        ...demoState.pets.map(p=>({id:'pet:'+p.id,group:'Mascotas',title:p.name,detail:p.species,action:()=>{setActivePetId(p.id);setOwnerSection('resumen');setOwnerTab('inicio')}})),
        ...activeDocs.map(d=>({id:'doc:'+d.id,group:'Documentos',title:d.title,detail:d.date,action:()=>openOwnerHealthSection('documentos')})),
        ...activeRecords.map(r=>({id:'record:'+r.id,group:'Historial',title:r.title,detail:r.date,action:()=>openOwnerHealthSection('historial')})),
        ...demoState.appointments.map(a=>({id:'appt:'+a.id,group:'Citas',title:a.reason,detail:a.petName+' · '+a.requestedDate,action:()=>{setActivePetId(a.petId);setOwnerSection('calendario');setOwnerTab('inicio')}}))
      ]}/>
      <ModuleDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        authorizedModules={authorizedModules}
        activeModuleId={activeModuleId}
        portalMode={demoRole}
        ownerTab={ownerTab}
        ownerConnectView={ownerConnectView}
        expedienteViewMode="records"
        activeZoovioPetSection={ownerSection}
        onSelectZoovioPetSection={(sec) => {
          setDemoRole('owner');
          setOwnerSection(sec);
          if (sec === 'pasaporte') setOwnerTab('pasaporte');
          else if (sec === 'tratamientos') setOwnerTab('tratamientos');
          else if (sec === 'reservas_chat') setOwnerTab('reservas');
          else setOwnerTab('inicio');
        }}
        activeZoovioVetSection={vetSection}
        onSelectZoovioVetSection={(sec) => {
          setDemoRole('vet');
          setVetSection(sec);
        }}
        unreadChatCount={0}
        onNavigateOwnerView={(target) => {
          setDemoRole('owner');
          if (target === 'records' || target === 'timeline') {
            openOwnerHealthSection(target === 'records' ? 'documentos' : 'historial');
          } else if (target === 'catalogo') {
            openOwnerCatalog();
          } else {
            if (target === 'reservas' || target === 'chat') setOwnerSection('reservas_chat');
            if (target === 'tratamientos') setOwnerSection('tratamientos');
            setOwnerTab(target);
          }
        }}
        onSelectModule={handleSelectModule}
        onOpenHelpCenter={() => setHelpOpen(true)}
        onOpenFeedbackModal={() => setFeedbackOpen(true)}
        onOpenSetupWizard={() => setSetupOpen(true)}
        onStartGuidedTour={() => {
          setTourStepIndex(0);
          setTourOpen(true);
        }}
      />

      <main className="zoovio-main" id="main-content" tabIndex={-1}>
        <WorkspaceMotion route={[activeModuleId, demoRole, demoRole === "vet" ? vetSection : ownerSection, ownerTab].join(":")} />
        <PilotDemoBanner
          demoRole={demoRole}
          onSwitchDemoRole={switchDemoRole}
          onStartTour={() => {
            setTourStepIndex(0);
            setTourOpen(true);
          }}
          onOpenSetup={() => setSetupOpen(true)}
          onOpenHelp={() => setHelpOpen(true)}
          onOpenFeedback={() => setFeedbackOpen(true)}
          onResetDemo={handleResetDemo}
          onExitDemo={exitDemo}
        />

        <PilotUsabilityPanel role={demoRole} resetEpoch={studyResetEpoch}/>
        <p id="demoStatusNotice" className="zrf-demo-notice" role="status">{demoNotice}</p>

        {tiendasOpen ? (
          <React.Suspense fallback={<div className="p-6 text-sm text-[var(--text-muted)]">Cargando Zoovio Market…</div>}>
            <DemoZoovioTiendasWorkspace
              activePetName={activePet?.name}
              activePetSpecies={activePet?.species}
              userDisplayName={demoRole === 'vet' ? demoState.demoVetName : demoState.demoOwnerName}
              onStatusMessage={(msg) => setDemoNotice(msg)}
            />
          </React.Suspense>
        ) : demoRole === 'vet' ? (
          <div className="vet-workspace-stack">
            <VetWorkspaceSection demo key={studyResetEpoch}
              signedIn={true}
              verifiedAccount={true}
              petBotToolsHost={demoPetBotToolsHost}
              onPetBotToolsNavigate={() => setDemoPetBotMinimizeNonce(n => n + 1)}
              vetChatDock={demoVetChatDock}
              vetChatOpen={demoVetChatOpen}
              onOpenVetChat={() => {
                setDemoVetChatOpen(true);
                setDemoPetBotMinimizeNonce(n => n + 1);
              }}
              onMinimizeVetChat={() => setDemoVetChatOpen(false)}
              isOnline={true}
              canActivateClinic={true}
              vetApprovalStatus="aprobado"
              institutionalMembership={vetInstitutionalAccess}
              userUid={demoState.demoVetOwnerUid}
              userName={demoState.demoVetName}
              clinics={demoState.clinics}
              clinicServices={demoState.clinicServices}
              appointments={demoState.appointments}
              packets={demoState.sharedPackets}
              chatThreads={demoState.chatThreads.filter(thread => thread.clinicOwnerId === demoState.demoVetOwnerUid)}
              onToggleArchiveChatThread={(thread, archivedByVet) => setDemoState(current => ({
                ...current,
                chatThreads: current.chatThreads.map(item => item.id === thread.id
                  && item.clinicOwnerId === current.demoVetOwnerUid ? { ...item, archivedByVet } : item),
              }))}
              chatOpenRequestNonce={vetChatOpenRequest}
              onChatOpenRequestHandled={() => setVetChatOpenRequest(0)}
              activeThreadMessages={demoState.messagesByThread[selectedThreadId] || []}
              activeThreadAttachments={[]}
              messagesByThread={demoState.messagesByThread}
              selectedThreadId={selectedThreadId}
              onSelectThread={setSelectedThreadId}
              ownedPetIds={demoState.pets.map((p) => p.id)}
              ownedPets={demoState.pets}
              grantedPets={demoState.pets}
              passportsByPetId={demoState.passportsByPetId}
              clinicVetOps={demoState.clinicVetOps}
              timelineEventsByPet={demoTimelineByPet}
              onLogTimelineEvent={async (petId,draft)=>{
                const pet=demoState.pets.find(p=>p.id===petId);
                if(!pet) throw new Error('Paciente sintético no disponible.');
                const now=Timestamp.now();
                const weight=Number(draft.weightKg.replace(',','.'));
                const record:MedicalRecord={
                  id:'demo_rec_'+crypto.randomUUID(),petId,ownerId:pet.ownerId,category:draft.category,
                  title:draft.title,date:draft.date,clinicOrVet:draft.clinicName+' · '+draft.professionalName,
                  severityOrDose:draft.weightInPrimaryRecord&&Number.isFinite(weight)&&weight>0?`${weight} kg`:draft.severityOrDose,nextDueDate:draft.nextDueDate,
                  status:draft.nextDueDate?'vigente':'completado',notes:draft.notes,
                  clinicId:demoState.demoClinic.id,clinicOwnerId:demoState.demoVetOwnerUid,creatorUid:demoState.demoVetOwnerUid,
                  sourceType:'clinic_emr',verificationStatus:'registro_clinico_verificado',verifiedByUid:demoState.demoVetOwnerUid,
                  verifiedAtIso:now.toDate().toISOString(),createdAt:now,updatedAt:now,
                  ...(Number.isFinite(weight)&&weight>0?{structuredPayloadJson:JSON.stringify({weightKg:weight})}:{})
                };
                setDemoState(prev=>({...prev,recordsByPetId:{...prev.recordsByPetId,[petId]:[record,...(prev.recordsByPetId[petId]||[])]}}));
              }}
              activeSection={vetSection}
              onSelectSection={setVetSection}
              medicationPlans={demoState.medicationPlans}
              doseLogs={Object.values(demoState.doseLogsByPlan).flat()}
              ownerAdherenceLogs={Object.values(demoState.ownerAdherenceLogsByPlan).flat()}
              treatmentEvents={treatmentEvents}
              clinicTheme={theme}
              onRefreshSeedFeedback={(msg) => setDemoNotice(msg)}
              onCreateService={async (draft) => {
                const srv: ClinicService = {
                  id: `demo_srv_${Date.now()}`,
                  clinicId: draft.clinic.id,
                  ownerId: demoState.demoVetOwnerUid,
                  category: draft.category,
                  name: draft.name,
                  description: draft.description,
                  durationMinutes: draft.durationMinutes,
                  priceCop: draft.priceCop,
                  isActive: true,
                };
                setDemoState((prev) => ({
                  ...prev,
                  clinicServices: [srv, ...prev.clinicServices],
                }));
              }}
              onToggleServiceActive={async (srv) => {
                setDemoState((prev) => ({
                  ...prev,
                  clinicServices: prev.clinicServices.map((s) =>
                    s.id === srv.id ? { ...s, isActive: !s.isActive } : s
                  ),
                }));
              }}
              onEditService={async (srv, changes) => {
                setDemoState(prev => ({ ...prev, clinicServices: prev.clinicServices.map(s => s.id === srv.id ? { ...s, ...changes } : s) }));
              }}
              onDeleteService={async (srv) => {
                setDemoState(prev => ({ ...prev, clinicServices: prev.clinicServices.map(s => s.id === srv.id ? { ...s, isActive: false, isArchived: true } : s) }));
              }}
              onConfirmAppointment={async (appt) => {
                setDemoState((prev) => ({
                  ...prev,
                  appointments: prev.appointments.map((a) =>
                    a.id === appt.id ? { ...a, status: 'confirmada' } : a
                  ),
                }));
              }}
              onRescheduleAppointment={async (appt, newDate, newTime, note) => {
                setDemoState((prev) => ({
                  ...prev,
                  appointments: prev.appointments.map((a) =>
                    a.id === appt.id
                      ? { ...a, requestedDate: newDate, requestedTime: newTime, clinicNotes: note, status: 'reprogramada' }
                      : a
                  ),
                }));
              }}
              onCancelAppointment={async (appt, note) => {
                setDemoState((prev) => ({
                  ...prev,
                  appointments: prev.appointments.map((a) =>
                    a.id === appt.id ? { ...a, status: 'cancelada', clinicNotes: note } : a
                  ),
                }));
              }}
              onCompleteAppointment={async (appt, note) => {
                setDemoState((prev) => ({
                  ...prev,
                  appointments: prev.appointments.map((a) =>
                    a.id === appt.id ? { ...a, status: 'completada', clinicNotes: note } : a
                  ),
                }));
              }}
              onSendDirectChatMessage={params => sendDemoMessage('vet', params)}
              onMarkChatThreadRead={thread => markDemoThreadRead('vet', thread)}
              onMarkPacketReviewed={async packet => setDemoState(prev => ({ ...prev, sharedPackets: prev.sharedPackets.map(item =>
                item.id === packet.id ? { ...item, status: 'revisado', updatedAt: Timestamp.now() } : item) }))}
              onSaveVetOp={async (input) => {
                const nowIso = new Date().toISOString();
                const opId = input.id || `demo_vetop_${Date.now()}`;
                const nextOp = {
                  id: opId,
                  clinicId: demoState.demoClinic.id,
                  clinicOwnerId: demoState.demoVetOwnerUid,
                  branchId: input.branchId || 'demo_branch_main',
                  opType: input.opType,
                  opDate: input.opDate,
                  title: input.title,
                  status: input.status,
                  petId: input.petId,
                  ownerId: input.ownerId,
                  parentOpId: input.parentOpId,
                  actorUid: demoState.demoVetOwnerUid,
                  actorName: demoState.demoVetName,
                  payloadJson: JSON.stringify(input.payload),
                  createdAtIso: nowIso,
                  updatedAtIso: nowIso,
                };
                setDemoState((prev) => ({
                  ...prev,
                  clinicVetOps: [
                    nextOp,
                    ...prev.clinicVetOps.filter((o) => o.id !== opId),
                  ],
                }));
                setDemoNotice('Registro clínico demo actualizado en memoria temporal.');
                return nextOp;
              }}
              onDeleteVetOp={async (opId) => {
                setDemoState((prev) => ({
                  ...prev,
                  clinicVetOps: prev.clinicVetOps.filter((o) => o.id !== opId),
                }));
              }}
            />
          </div>
        ) : (
          <div className="portal-transition-panel">
            {/* Active Pet Quick Bar */}
            <section
              id="activePetProfileSection"
              className="card active-pet-profile-card"
              aria-labelledby="demoPetProfileTitle"
            >
              <div className="bar">
                <div className="active-pet-title-col">
                  <span className="active-pet-kicker">
                    <PawPrint size={13} aria-hidden="true" />
                    <span>Modo Demostración · Propietario</span>
                  </span>
                  <h1 id="demoPetProfileTitle">{activePet.name}</h1>
                  <p className="muted completeness-meta tabular-nums">
                    {activePet.species} · {activePet.breed} · {activePet.weightKg} kg · ID{' '}
                    {activePassport?.passportCode}
                  </p>
                </div>

                <div className="controls">
                  {demoState.pets.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={`pp-btn ${activePet.id === p.id ? '' : 'alt'}`}
                      aria-pressed={activePet.id === p.id}
                      onClick={() => setActivePetId(p.id)}
                    >
                      {p.name}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="pp-btn alt"
                    aria-current={ownerTab === 'pasaporte' ? 'page' : undefined}
                    onClick={() => navigateOwnerSection('pasaporte')}
                  >
                    <IdCard size={16} aria-hidden="true" />
                    Identificación QR
                  </button>
                </div>
              </div>

              {!(ownerSection === 'resumen' && ownerTab === 'inicio') && (
                <div className="controls">
                  <button type="button" className="pp-btn alt" onClick={() => navigateOwnerSection('resumen')}>
                    Volver al inicio
                  </button>
                </div>
              )}
            </section>

            <SecondarySectionTabs
              tabs={secondarySiblingTabs(ownerSection, ZOOVIO_PET_SECONDARY_PARENT, ZOOVIO_PET_ALL_SECTIONS)}
              activeId={ownerSection}
              onSelect={(section) => navigateOwnerSection(section)}
              extra={ownerSection === 'reservas_chat' || ownerSection === 'calendario' ? (
                <button type="button" className="zv-vet-subtab" onClick={openOwnerCatalog}>
                  Catálogo de servicios
                </button>
              ) : undefined}
            />

            <div data-workspace-content>
            {ownerSection === 'expediente' ? (
              <section id="expedienteSection" className="zh-section-shell">
                <ZoovioHealthWorkspace
                  key={activePet.id}
                  initialSection={ownerCareTarget?.petId === activePet.id ? 'historial' : 'resumen'}
                  requestedSection={ownerHealthShortcut?.petId === activePet.id ? ownerHealthShortcut.section : undefined}
                  onRequestedSectionHandled={() => setOwnerHealthShortcut(null)}
                  focusedFollowUp={ownerCareTarget}
                  onClearFollowUp={() => setOwnerCareTarget(null)}
                  pet={activePet}
                  passport={activePassport}
                  profile={healthProfile}
                  records={activeRecords}
                  documents={activeDocs}
                  timelineEvents={timelineEvents}
                  treatmentEvents={treatmentEvents}
                  weightPoints={weightPoints}
                  theme={theme}
                  clinics={demoState.clinics}
                  appointments={demoState.appointments}
                  medicationPlans={activeMedPlans}
                  doseLogs={activeDoseLogs}
                  ownerAdherenceLogs={activeOwnerAdherence}
                  canManageClinicalProtected={false}
                  isOwnerPortal={true}
                  isCloudMode={false}
                  onBackToPet={() => setOwnerSection('resumen')}
                  onOpenShareModal={() =>
                    setDemoNotice(
                      'En el entorno real, «Exportar / Autorizar» crea permisos temporales por categoría para una clínica verificada.'
                    )
                  }
                  onOpenAddendumModal={() =>
                    setDemoNotice(
                      'Las adendas clínicas oficiales están disponibles para clínicas verificadas en el entorno autenticado.'
                    )
                  }
                  onRevokeGrant={async () => {}}
                  onRespondAccessRequest={async () => {}}
                  onMarkNoKnownAllergies={async () => {
                    setDemoNotice('Preferencia de alergias actualizada en memoria demo.');
                  }}
                  onPreviewDocument={() =>
                    setDemoNotice('Documento sintético de ejemplo en modo demostración.')
                  }
                  onDownloadDocument={() =>
                    setDemoNotice('Descarga deshabilitada para archivos sintéticos de ejemplo.')
                  }
                  onAddManualWeightCheckpoint={async (input) => {
                    const entryId = `demo_w_${Date.now()}`;
                    const nowIso = new Date().toISOString();
                    setDemoState((prev) => ({
                      ...prev,
                      ownerEntries: [
                        {
                          id: entryId,
                          petId: activePet.id,
                          ownerId: demoState.demoOwnerUid,
                          entryType: 'owner_weight',
                          entryDate: input.date,
                          title: 'Pesaje en casa (Demo)',
                          notes: input.notes || '',
                          sourceOrigin: 'aporte_propietario',
                          payloadJson: JSON.stringify({ weightKg: input.weightKg }),
                          createdAtIso: nowIso,
                          updatedAtIso: nowIso,
                        },
                        ...prev.ownerEntries,
                      ],
                    }));
                    setDemoNotice('Pesaje en casa agregado en memoria temporal de la demo.');
                  }}
                  onToggleOwnerAdherence={handleToggleOwnerAdherence}
                  onContactClinicFromPlan={() => {
                    setOwnerTab('chat');
                    setOwnerSection('reservas_chat');
                  }}
                  onExportQuickFormat={async (format) => {
                    setDemoNotice(
                      `Vista previa de exportación ${format.toUpperCase()} generada solo para datos sintéticos.`
                    );
                  }}
                />
              </section>
            ) : ownerSection === 'prevencion' ? (
              <OwnerPreventiveHealthView
                key={activePet.id}
                petId={activePet.id}
                petName={activePet.name}
                clinicalVaccines={activeRecords.filter((record) => record.category === 'vacuna').map((record) => ({
                  id: record.id,
                  title: record.title,
                  date: record.date,
                  clinic: record.clinicOrVet || 'Sin clínica registrada',
                  nextDueDate: record.nextDueDate || undefined,
                  verificationLabel: 'Registro clínico de demostración',
                }))}
                upcomingAlerts={evaluateUpcomingVaccines([activePet], demoState.recordsByPetId, 7)}
                ownerDewormingEntries={demoState.ownerEntries}
                onSaveOwnerDeworming={async (petId, date, payload) => {
                  const now = new Date().toISOString();
                  const id = `demo_deworming_${Date.now()}`;
                  setDemoState((prev) => ({
                    ...prev,
                    ownerEntries: [{
                      id,
                      petId,
                      ownerId: prev.demoOwnerUid,
                      entryType: 'deworming_owner',
                      entryDate: date,
                      title: `${payload.productName} (${payload.kind})`,
                      payloadJson: JSON.stringify(payload),
                      sourceOrigin: 'aporte_propietario',
                      createdAtIso: now,
                      updatedAtIso: now,
                    }, ...prev.ownerEntries],
                  }));
                }}
                onDeleteOwnerEntry={async (entryId) => setDemoState((prev) => ({
                  ...prev,
                  ownerEntries: prev.ownerEntries.filter((entry) =>
                    entry.id !== entryId || entry.petId !== activePet.id || entry.entryType !== 'deworming_owner'
                  ),
                }))}
                onScheduleVaccineConsult={() => {
                  setOwnerSection('reservas_chat');
                  setOwnerTab('reservas');
                }}
                onChatHabitualClinic={() => {
                  setOwnerSection('reservas_chat');
                  setOwnerTab('chat');
                }}
              />
            ) : ownerTab === 'pasaporte' && activePassport ? (
              <PetPassportSection
                revealRequest={identificationReveal}
                petId={activePet.id}
                petName={activePet.name}
                species={activePet.species}
                breed={activePet.breed || 'Mestizo'}
                sex={activePet.sex || 'Hembra'}
                birthDate={activePet.birthDate || ''}
                weightKg={activePet.weightKg}
                microchip={activePet.microchip || ''}
                neutered={Boolean(activePet.neutered)}
                photoUrl={activePet.photoUrl || ''}
                canEditWeight={false}
                passport={activePassport}
                vaccinesList={activeDocs
                  .filter((d) => d.docType === 'carne_vacunas')
                  .map((d) => `${d.title} (${d.date})`)}
                tokens={demoState.qrTokens.filter((t) => t.petId === activePet.id)}
                auditLogs={[]}
                onSavePassportEdit={async (draft) => {
                  setDemoState((prev) => ({
                    ...prev,
                    passportsByPetId: {
                      ...prev.passportsByPetId,
                      [activePet.id]: {
                        ...prev.passportsByPetId[activePet.id],
                        ownerDisplayName: draft.ownerDisplayName,
                        emergencyContactName: draft.emergencyContactName,
                        emergencyContactRelation: draft.emergencyContactRelation,
                        emergencyContactPhone: draft.emergencyContactPhone,
                        physicalTraits: draft.physicalTraits,
                        allergies: draft.allergiesText
                          .split(/[\n,]+/)
                          .map((s) => s.trim())
                          .filter(Boolean),
                        noKnownAllergies: draft.noKnownAllergies,
                        updatedAtIso: new Date().toISOString(),
                      },
                    },
                  }));
                  setDemoNotice('Identificación demo actualizada en memoria temporal.');
                }}
                onCreateQrToken={async (accessLevel, recipientLabel, expiresHours, publicVisibility) => {
                  const newTok: QrAccessToken = {
                    id: `demo_qr_${Date.now()}`,
                    tokenId: `demo_qr_${Date.now()}_sintetico_token`,
                    petId: activePet.id,
                    ownerId: demoState.demoOwnerUid,
                    passportCode: activePassport.passportCode,
                    accessLevel,
                    recipientLabel: recipientLabel || 'Lectura demo',
                    revoked: false,
                    expiresAtIso: new Date(
                      Date.now() + expiresHours * 3600 * 1000
                    ).toISOString(),
                    petName: activePet.name,
                    petSpecies: activePet.species,
                    petBreed: activePet.breed,
                    petSex: activePet.sex,
                    petBirthDate: activePet.birthDate,
                    petWeightLabel: `${activePet.weightKg} kg`,
                    petPhotoUrl: activePet.photoUrl,
                    physicalTraits: activePassport.physicalTraits,
                    microchip: activePet.microchip,
                    habitualClinic: activePassport.habitualClinicName,
                    emergencyContactLine: `${activePassport.emergencyContactName} · ${activePassport.emergencyContactPhone}`,
                    allergiesSummary: activePassport.allergies,
                    chronicSummary: activePassport.chronicConditions,
                    medicationsSummary: activePassport.permanentMedications,
                    vaccinesSummary: activeDocs
                      .filter((d) => d.docType === 'carne_vacunas')
                      .map((d) => d.title),
                    recentClinicalSummary: activeRecords.map((r) => `${r.title} (${r.date})`),
                    publicVisibility: publicVisibility || activePassport.publicVisibility,
                    createdByName: demoState.demoOwnerName,
                    createdAtIso: new Date().toISOString(),
                  };
                  setDemoState((prev) => ({
                    ...prev,
                    qrTokens: [newTok, ...prev.qrTokens],
                  }));
                  return newTok;
                }}
                onRevokeQrToken={async (tok) => {
                  setDemoState((prev) => ({
                    ...prev,
                    qrTokens: prev.qrTokens.map((t) =>
                      t.tokenId === tok.tokenId ? { ...t, revoked: true } : t
                    ),
                  }));
                }}
                onOpenPublicToken={() =>
                  setDemoNotice(
                    'Los tokens de demostración no consultan el enlace público real.'
                  )
                }
              />
            ) : ownerTab === 'reservas' ? (
              <BookingsServicesSection
                chatOpenRequest={demoChatOpenRequest}
                onChatRequestCompleted={request => setDemoChatOpenRequest(value => value === request ? 0 : value)}
                embeddedChat={<DirectChatSection {...ownerChatProps} />}
                catalogOpenRequest={catalogOpenRequest}
                onCatalogRequestCompleted={request => setCatalogOpenRequest(value => value === request ? 0 : value)}
                isCloudMode={false}
                currentUid={demoState.demoOwnerUid}
                activePetId={activePet.id}
                activePetName={activePet.name}
                clinics={demoState.clinics}
                customServices={demoState.clinicServices}
                appointments={demoState.appointments}
                packets={demoState.sharedPackets}
                appointmentRevealId={appointmentRevealId}
                onAppointmentRevealed={id => setAppointmentRevealId(current => current === id ? '' : current)}
                onCreateAppointment={handleCreateDemoAppointment}
                onRescheduleAppointment={async (appt, newDate, newTime, note) => {
                  setDemoState((prev) => ({
                    ...prev,
                    appointments: prev.appointments.map((a) =>
                      a.id === appt.id
                        ? { ...a, requestedDate: newDate, requestedTime: newTime, ownerNotes: note, status: 'reprogramada' }
                        : a
                    ),
                  }));
                }}
                onCancelAppointment={async (appt, note) => {
                  setDemoState((prev) => ({
                    ...prev,
                    appointments: prev.appointments.map((a) =>
                      a.id === appt.id ? { ...a, status: 'cancelada', ownerNotes: note } : a
                    ),
                  }));
                }}
                onOpenDirectChat={openDemoChat}
                onExportAppointmentIcs={appt => {
                  const result = downloadDemoCalendar(demoCalendarEvents([appt]));
                  setDemoNotice(result ? 'Archivo de demostración descargado.' : 'Solo se exportan citas futuras y vigentes de la demo.');
                }}
                syncableEventsCount={demoExportableEvents.length}
                activePetSyncableEventsCount={demoExportableEvents.filter(event => event.petId === activePet.id).length}
                onSyncAllCalendarEvents={scope => downloadDemoCalendar(demoCalendarEvents(demoState.appointments,
                  scope === 'active' ? activePet.id : undefined))}
              />
            ) : ownerTab === 'tratamientos' ? (
              <TreatmentsRemindersSection
                showCalendarSection={false}
                activePetId={activePet.id}
                activePetName={activePet.name}
                events={treatmentEvents}
                medicationPlans={activeMedPlans}
                doseLogs={activeDoseLogs}
                ownerAdherenceLogs={activeOwnerAdherence}
                isCloudMode={false}
                canEdit={false}
                clinics={demoState.clinics}
                onToggleOwnerAdherence={handleToggleOwnerAdherence}
                onContactClinic={plan => openDemoChat(demoState.clinics.find(clinic => clinic.id === plan.clinicId) || demoState.demoClinic, activePet.id, activePet.name)}
              />
            ) : ownerSection === 'mascotas' ? (
              <PetManagementSection demo key={activePet.id} pets={managedDemoPets} activePet={managedDemoPets.find(pet => pet.id === activePet.id) || null} activePassport={activePassport}
                correctionEntries={demoState.ownerEntries.filter(entry => entry.entryType === 'id_correction_request')}
                sentCollaborators={demoCollaborators} receivedCollaboratorInvites={[]} onSelectPet={setActivePetId}
                onUpdatePetExtendedMeta={async (petId, patch) => setDemoState(prev => ({
                  ...prev, pets: prev.pets.map(pet => pet.id === petId ? { ...pet, ...patch } : pet),
                }))}
                onSubmitIdCorrectionRequest={(petId, payload) => saveDemoOwnerEntry(petId, 'id_correction_request', today, 'Corrección de identidad', payload)}
                onInviteCollaborator={async draft => {
                  if (!draft.collaboratorEmail.endsWith('.invalid')) throw new Error('Usa un correo ficticio terminado en .invalid para la demo.');
                  const now = new Date().toISOString();
                  setDemoCollaborators(prev => [...prev, { ...draft, id: 'demo_collab_' + crypto.randomUUID(),
                    ownerId: demoState.demoOwnerUid, ownerName: demoState.demoOwnerName, petName: activePet.name,
                    permissions: COLLABORATOR_ROLE_DEFAULTS[draft.role].permissions, status: 'pendiente', createdAtIso: now, updatedAtIso: now }]);
                }}
                onRevokeCollaborator={async collaborator => setDemoCollaborators(prev => prev.map(item =>
                  item.id === collaborator.id ? { ...item, status: 'revocado' } : item))}
                onRespondCollaboratorInvite={async () => {}}
                onOpenMarket={() => setTiendasOpen(true)} />
            ) : ownerSection === 'nutricion' || ownerSection === 'peso_bienestar' ? (
              <PetWellnessWorkspace key={activePet.id + ':' + ownerSection} mode={ownerSection}
                petId={activePet.id} petName={activePet.name} unitSystem={demoState.privacySettings.unitSystem}
                vetWeightPoints={weightPoints.filter(item => item.typeLabel !== 'Aporte propietario').map(item => ({ id: item.key, date: item.date, weightKg: item.weightKg, sourceLabel: item.clinic }))}
                ownerEntries={demoState.ownerEntries}
                onSaveNutritionPlan={(petId, payload) => saveDemoOwnerEntry(petId, 'nutrition_plan', today, 'Plan nutricional: ' + payload.foodBrand, payload, 'demo_nutrition_' + petId)}
                onLogNutritionIntake={(petId, date, payload) => saveDemoOwnerEntry(petId, 'nutrition_log', date, payload.mealLabel, payload)}
                onLogOwnerWeight={(petId, date, payload) => saveDemoOwnerEntry(petId, 'owner_weight', date, 'Pesaje en casa: ' + payload.weightKg + ' kg', payload)}
                onLogWellnessEntry={(petId, date, payload) => saveDemoOwnerEntry(petId, 'wellness_log', date, 'Diario: ' + payload.mood, payload)}
                onDeleteOwnerEntry={deleteDemoOwnerEntry}
                onShareWellnessSummaryWithClinic={summary => sendDemoPreparation({
                  clinic: demoState.demoClinic, draft: { ...createEmptyConsultPrepDraft(), reason: 'Resumen de bienestar', symptoms: summary },
                  requestId: 'demo_wellness_' + crypto.randomUUID(),
                }).then(() => openDemoChat(demoState.demoClinic, activePet.id, activePet.name))} />
            ) : ownerSection === 'extraviada' ? (
              <LostPetEmergencySection demo key={activePet.id}
                activePetId={activePet.id} activePetName={activePet.name} activePetSpecies={activePet.species}
                activePetBreed={activePet.breed} activePetPhotoUrl={activePet.photoUrl} activePassport={activePassport}
                lostReports={lostReports} sightingsByReportId={{}} clinics={demoState.clinics}
                onCreateLostReport={async draft => {
                  const now = new Date().toISOString();
                  const report: LostPetReport = { ...draft, contactPhone: activePassport?.emergencyContactPhone || '',
                    id: 'demo_lost_' + crypto.randomUUID(), ownerId: demoState.demoOwnerUid, status: 'activo', createdAtIso: now, updatedAtIso: now };
                  setLostReports(prev => [...prev.filter(item => item.petId !== draft.petId || item.status !== 'activo'), report]);
                  return report;
                }}
                onMarkLostReportFound={async report => setLostReports(prev => prev.map(item =>
                  item.id === report.id ? { ...item, status: 'encontrado', updatedAtIso: new Date().toISOString() } : item))}
                onOpenLostPublicPreview={() => {}} onOpenQuickEmergencyQr={() => navigateOwnerSection('pasaporte')}
                onContactClinicChat={clinic => openDemoChat(clinic, activePet.id, activePet.name)}
                onGoToReservations={() => navigateOwnerSection('reservas_chat')} />
            ) : ownerSection === 'calendario' ? (
              <CareCalendarNotificationsSection demo onEnablePush={async () => setDemoAlertsOpen(true)} clinicalFollowUps={clinicalFollowUps} onSelectPet={setActivePetId} activePetId={activePet.id} activePetName={activePet.name} petNamesById={Object.fromEntries(demoState.pets.map(p=>[p.id,p.name]))} appointments={demoState.appointments} vaccineAlerts={vaccineAlerts} medicationPlans={demoState.medicationPlans} ownerEntries={demoState.ownerEntries} notifications={[]} pushPermission="default" pushEnabled={false}
                onCreatePersonalReminder={async (petId,title,payload)=>{const now=new Date().toISOString();setDemoState(prev=>({...prev,ownerEntries:[...prev.ownerEntries,{id:'demo_rem_'+Date.now(),ownerId:prev.demoOwnerUid,petId,entryType:'personal_reminder',entryDate:payload.dueDate,title,payloadJson:JSON.stringify(payload),sourceOrigin:'aporte_propietario',createdAtIso:now,updatedAtIso:now}]}))}}
                onTogglePersonalReminderComplete={async (entry,completed)=>setDemoState(prev=>({...prev,ownerEntries:prev.ownerEntries.map(e=>e.id===entry.id?{...e,payloadJson:JSON.stringify({...JSON.parse(e.payloadJson),completed})}:e)}))}
                onDeleteOwnerEntry={async id=>setDemoState(prev=>({...prev,ownerEntries:prev.ownerEntries.filter(e=>e.id!==id)}))}
                onNavigateSection={sec=>{setOwnerSection(sec);setOwnerTab(sec==='reservas_chat'?'reservas':sec==='tratamientos'?'tratamientos':sec==='pasaporte'?'pasaporte':'inicio')}}/>
            ) : ownerSection === 'documentos_seguros' ? (
              <DocumentsInsurancePrivacySection
                petId={activePet.id}
                petName={activePet.name}
                userId={demoState.demoOwnerUid}
                isCloudMode={false}
                clinicalDocs={activeDocs}
                ownerEntries={demoState.ownerEntries}
                privacySettings={demoState.privacySettings}
                onSaveInsurancePolicy={(petId, payload) => saveDemoOwnerEntry(petId, 'insurance_policy',
                  payload.validUntil || today, payload.insurerName + ' · ' + payload.policyNumber, payload)}
                onSaveOwnerVaultDocument={(petId, date, title, payload) => saveDemoOwnerEntry(petId, 'owner_document', date, title, payload)}
                onDeleteOwnerEntry={async (entryId) => {
                  setDemoState((prev) => ({
                    ...prev,
                    ownerEntries: prev.ownerEntries.filter((e) => e.id !== entryId),
                  }));
                }}
                onSavePrivacySettings={async (patch) => {
                  setDemoState((prev) => ({
                    ...prev,
                    privacySettings: {
                      ...prev.privacySettings,
                      ...patch,
                      updatedAtIso: new Date().toISOString(),
                    },
                  }));
                  setDemoNotice('Preferencias de privacidad demo actualizadas.');
                }}
                onExportFullPortabilityJson={() =>
                  setDemoNotice('Portabilidad JSON simulada en entorno aislado.')
                }
              />
            ) : (
              <ZoovioPetDashboard clinicalFollowUps={clinicalFollowUps} sanitarySummary={healthProfile.sanitarySummary} nextAppointment={nextPatientAppointment(demoState.appointments, activePet.id, localDateIso(new Date()))}
                activePet={{
                  id: activePet.id,
                  name: activePet.name,
                  species: activePet.species,
                  birthDate: activePet.birthDate,
                  breed: activePet.breed,
                  sex: activePet.sex,
                  size: activePet.size,
                  neutered: activePet.neutered,
                  microchip: activePet.microchip,
                  color: activePet.color,
                  weightKg: activePet.weightKg,
                  profileStatus: activePet.profileStatus || 'activo',
                  completenessPercent: 85,
                  photoUrl: activePet.photoUrl,
                }}
                allPets={demoState.pets.map((p) => ({
                  id: p.id,
                  name: p.name,
                  species: p.species,
                  weightKg: p.weightKg,
                  profileStatus: p.profileStatus || 'activo',
                  completenessPercent: 85,
                  photoUrl: p.photoUrl,
                }))}
                unitSystem="metric"
                notifications={[]}
                todayAppointments={demoState.appointments}
                activeMedPlans={activeMedPlans}
                activeLostReports={[]}
                latestHomeWeightKg={latestHomeWeightKg}
                unreadChatCount={0}
                onSelectPet={(pid) => setActivePetId(pid)}
                onOpenAppointment={id => {
                  setOwnerSection('reservas_chat');
                  setOwnerTab('reservas', 'reservas', false);
                  setAppointmentRevealId(id);
                }}
                onNavigateSection={(sec) => {
                  setOwnerSection(sec);
                  if (sec === 'pasaporte') setOwnerTab('pasaporte');
                  else if (sec === 'tratamientos') setOwnerTab('tratamientos');
                  else if (sec === 'reservas_chat') setOwnerTab('reservas');
                  else setOwnerTab('inicio');
                }}
                onOpenClinicalFollowUp={(target) => {
                  if (target.petId !== activePet.id) return;
                  setOwnerCareTarget(target);
                  setOwnerSection('expediente');
                  setOwnerTab('inicio');
                }}
                onOpenPrepareConsult={() => setPrepOpen(true)}
                ownerEntries={demoState.ownerEntries}
                digitalTwinContext={{
                  allergies: activePassport?.allergies,
                  noKnownAllergies: activePassport?.noKnownAllergies,
                  chronicConditions: activePassport?.chronicConditions,
                  permanentMedications: activePassport?.permanentMedications,
                  clinicalWeightPoints: weightPoints
                    .filter((pt) => pt.typeLabel !== 'Aporte propietario')
                    .map((pt) => ({
                      date: pt.date,
                      weightKg: pt.weightKg,
                      label: pt.label,
                      clinic: pt.clinic,
                    })),
                  historyEvents: activeRecords.map((r) => ({
                    id: r.id,
                    date: r.date,
                    title: r.title,
                    category:
                      r.category === 'vacuna'
                        ? 'vacuna'
                        : r.category === 'examen'
                          ? 'examen'
                          : r.category === 'cirugia'
                            ? 'procedimiento'
                            : 'consulta',
                    clinic: r.clinicOrVet,
                    verified:
                      r.verificationStatus === 'registro_clinico_verificado' ||
                      r.verificationStatus === 'emitido_profesional' ||
                      r.verificationStatus === 'corregido_adenda',
                  })),
                }}
                clinics={demoState.clinics}
                clinicServices={demoState.clinicServices}
                appointments={demoState.appointments}
                onLogOwnerWeight={(petId, date, payload) =>
                  saveDemoOwnerEntry(
                    petId,
                    'owner_weight',
                    date,
                    'Pesaje en casa: ' + payload.weightKg + ' kg',
                    payload
                  )
                }
                onLogWellnessEntry={(petId, date, payload) =>
                  saveDemoOwnerEntry(
                    petId,
                    'wellness_log',
                    date,
                    'Diario: ' + payload.mood,
                    payload
                  )
                }
                onCreateAppointment={handleCreateDemoAppointment}
              />
            )}

            </div>
            <section className="card pilot-demo-petbot-note" aria-label="Información sobre PetBot IA">
              <div className="bar">
                <div>
                  <span className="active-pet-kicker">
                    <Sparkles size={13} aria-hidden="true" />
                    <span>PetBot IA · Entorno Demostración</span>
                  </span>
                  <h2>Asistente informativo y digitalización OCR</h2>
                  <p className="muted">
                    En sesiones verificadas de la plataforma, PetBot IA ofrece resúmenes informativos, orientación no diagnóstica y revisión OCR. En el modo demostración permanece desconectado de llamadas LLM para evitar consumos.
                  </p>
                </div>
                <button
                  type="button"
                  className="pp-btn alt"
                  onClick={() => setHelpOpen(true)}
                >
                  Ver guías y FAQ
                </button>
              </div>
            </section>
          </div>
        )}

        <AppFooter />
      </main>

      <div ref={setDemoVetChatDock} className="zoovio-floating-actions">
        {demoRole === 'owner' && (
          <OwnerFloatingChat key={studyResetEpoch} open={demoChatWindowOpen}
            unreadCount={demoUnreadChatCount}
            onOpen={() => setDemoChatWindowOpen(true)}
            onMinimize={() => setDemoChatWindowOpen(false)}>
            <DirectChatSection {...ownerChatProps} floating interactionActive={demoChatWindowOpen} />
          </OwnerFloatingChat>
        )}
        {demoRole === 'vet' && <PetBotWidget key={studyResetEpoch}
          portalMode="vet" petPassContext={{ portalMode: 'vet', vetClinic: null }}
          ownerPets={[]} activePetId="" getAuthToken={async () => null} localToolsOnly
          canSaveClinicalOcr={false} onSaveOcrRecord={async () => {}} onSaveReminder={async () => {}}
          onNavigateOwnerTab={() => {}} onViewOpenChange={handleDemoPetBotOpen}
          onVetToolsHostChange={setDemoPetBotToolsHost}
          openTriggerNonce={demoPetBotTriggerNonce}
          minimizeTriggerNonce={demoPetBotMinimizeNonce}
        />}
      </div>

      {demoRole==='owner' && <PrepareConsultModal demo
        open={prepOpen} petId={activePet.id} petName={activePet.name} speciesLabel={activePet.species}
        draft={prepDrafts[activePet.id] || createEmptyConsultPrepDraft()}
        historyEntries={prepareHistory}
        availableClinics={demoState.clinics}
        appointment={nextPatientAppointment(demoState.appointments,activePet.id,localDateIso(new Date()))}
        onSendToClinic={sendDemoPreparation} sendMemory={consultSendMemory} sendScope={'isolated-demo:' + activePet.id}
        onChangeDraft={(petId,draft)=>setPrepDrafts(prev=>({...prev,[petId]:draft}))}
        onClose={()=>setPrepOpen(false)}
      />}
      <PilotGuidedTour
        open={tourOpen}
        steps={tourSteps}
        currentStepIndex={tourStepIndex}
        onChangeStep={setTourStepIndex}
        onComplete={() => {
          setDemoState((prev) =>
            demoRole === 'vet'
              ? { ...prev, onboardingVet: { ...prev.onboardingVet, tourCompleted: true } }
              : { ...prev, onboardingOwner: { ...prev.onboardingOwner, tourCompleted: true } }
          );
          setTourOpen(false);
          setDemoNotice('Recorrido guiado completado en la sesión de demostración.');
        }}
        onClose={() => setTourOpen(false)}
      />

      <PilotSetupWizardModal
        open={setupOpen}
        roleContext={demoRole}
        state={currentOnboardingState}
        isDemoMode={true}
        onSave={handleSaveDemoSetup}
        onOpenHelpLegal={() => setHelpOpen(true)}
        onClose={() => setSetupOpen(false)}
      />

      <HelpCenterModal
        open={helpOpen}
        publishedLegalDocs={demoState.publishedLegalDocs}
        canLaunchTour={true}
        canLaunchSetup={true}
        canReportFeedback={true}
        onStartTour={() => {
          setTourStepIndex(0);
          setTourOpen(true);
        }}
        onOpenSetup={() => setSetupOpen(true)}
        onOpenFeedback={() => setFeedbackOpen(true)}
        onClose={() => setHelpOpen(false)}
      />

      <PilotFeedbackModal
        key={demoRole + ':' + studyResetEpoch}
        open={feedbackOpen}
        defaultModuleId={activeModuleId}
        portalMode={demoRole}
        isDemoMode={true}
        recentFeedback={demoState.feedbackItems}
        onSubmitFeedback={handleSubmitDemoFeedback}
        onClose={() => setFeedbackOpen(false)}
      />
      <MobileBottomNav
        items={buildMobileBottomNavItems({
          portalMode: demoRole,
          tiendasOpen,
          adminConsoleOpen: false,
          activeOwnerSection: ownerSection,
          activeVetSection: vetSection,
          drawerOpen,
          chatOpen: demoRole === 'vet' ? demoVetChatOpen : demoChatWindowOpen,
          petBotOpen: demoPetBotOpen,
          showPetBot: demoRole === 'vet',
          showDirectChat: true,
          unreadChatCount: demoUnreadChatCount,
          onSelectOwnerSection: (sec) => {
            setDemoChatWindowOpen(false);
            setTiendasOpen(false);
            setOwnerSection(sec);
            setOwnerTab(mapSectionToOwnerTab(sec));
          },
          onSelectVetSection: (sec) => {
            if (demoPetBotOpen) setDemoPetBotMinimizeNonce((prev) => prev + 1);
            setDemoVetChatOpen(false);
            setTiendasOpen(false);
            setVetSection(sec);
          },
          onOpenMarket: () => {
            setDemoChatWindowOpen(false);
            if (demoPetBotOpen) setDemoPetBotMinimizeNonce((prev) => prev + 1);
            setTiendasOpen(true);
          },
          onToggleChat: () => {
            if (demoRole === 'vet') {
              if (!demoVetChatOpen && demoPetBotOpen) setDemoPetBotMinimizeNonce((prev) => prev + 1);
              setDemoVetChatOpen((prev) => !prev);
            } else {
              setDemoChatWindowOpen((prev) => !prev);
            }
          },
          onTogglePetBot: () => {
            if (demoPetBotOpen) {
              setDemoPetBotMinimizeNonce((prev) => prev + 1);
            } else {
              setDemoVetChatOpen(false);
              setDemoPetBotTriggerNonce((prev) => prev + 1);
            }
          },
          onToggleDrawer: () => setDrawerOpen((prev) => !prev),
        })}
      />
    </>
  );
};
