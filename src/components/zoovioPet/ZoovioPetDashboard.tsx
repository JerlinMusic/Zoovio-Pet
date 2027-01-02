import './workspace-experience.css';
import './owner-dashboard-polish.css';
import './owner-dashboard-layout.css';
import { QuickLogModal, type QuickLogMode } from './QuickLogModal';
import { DeletePetConfirmModal, type PetToDelete } from './DeletePetConfirmModal';
import { PetDigitalTwinPanel } from './PetDigitalTwinPanel';
import { EcosystemPillarsPanel } from '../EcosystemPillarsPanel';
import {
  buildPetDigitalTwin,
  type DigitalTwinClinicalPoint,
  type DigitalTwinEventSummary,
} from '../../lib/zoovioIntelligence';
import { AvatarInitial } from '../AvatarInitial';
import { partitionOwnerNotices } from '../../lib/contextualIntelligence';
import { isUpcomingVisit } from '../../lib/anticipatoryExperience';
import { nextClinicalFollowUp, type ClinicalFollowUp } from '../../lib/intelligentContinuity';
import type { SanitarySummaryCore } from '../../lib/zoovioHealth';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatClinicalDate, localDateIso, MAX_DASHBOARD_QUICK_LINKS, readDashboardPreferences, saveDashboardPreferences, normalizeDashboardPreferences, type DashboardCard, type DashboardPreferences } from '../../lib/zoovioDesign';
import { ZOOVIO_PET_ALL_SECTIONS } from '../../lib/workspaceNavigation';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileText,
  HeartPulse,
  IdCard,
  LayoutGrid,
  MessageSquare,
  PawPrint,
  Pill,
  Plus,
  Scale,
  ShieldAlert,
  Stethoscope,
  Syringe,
  Trash2,
  X,
} from 'lucide-react';
import type { ZoovioPetSectionId } from '../../lib/workspaceNavigation';
import type { SmartOwnerNotification } from '../../lib/zoovioPet';
import {
  formatWeightInUnit,
  PET_PROFILE_STATUS_META,
  type OwnerWeightPayload,
  type WellnessLogPayload,
} from '../../lib/zoovioPet';
import type {
  Appointment,
  Clinic,
  ClinicService,
  LostPetReport,
  MedicationPlan,
  OwnerPetEntry,
  PetProfileStatus,
  PetSpecies,
} from '../../types/zoovioPet';

interface DashboardPetSummary {
  id: string;
  name: string;
  species: PetSpecies;
  birthDate?: string;
  breed?: string;
  sex?: string;
  size?: string;
  neutered?: boolean;
  microchip?: string;
  color?: string;
  weightKg?: number;
  profileStatus?: PetProfileStatus;
  completenessPercent: number;
  photoUrl?: string;
}

export interface DashboardDigitalTwinContext {
  allergies?: string[];
  noKnownAllergies?: boolean;
  chronicConditions?: string[];
  permanentMedications?: string[];
  clinicalWeightPoints?: DigitalTwinClinicalPoint[];
  historyEvents?: DigitalTwinEventSummary[];
}

interface ZoovioPetDashboardProps {
  preferenceScope?: string;
  sanitarySummary?: SanitarySummaryCore;
  nextAppointment?: Appointment;
  clinicalFollowUps?: readonly ClinicalFollowUp[];
  activePet: DashboardPetSummary | null;
  allPets: DashboardPetSummary[];
  unitSystem: 'metric' | 'imperial';
  notifications: SmartOwnerNotification[];
  todayAppointments: Appointment[];
  activeMedPlans: MedicationPlan[];
  activeLostReports: LostPetReport[];
  latestHomeWeightKg?: number | null;
  unreadChatCount: number;
  onSelectPet: (petId: string) => void;
  onNavigateSection: (section: ZoovioPetSectionId) => void;
  onPreloadSection?: (section: ZoovioPetSectionId) => void;
  onOpenAppointment?: (appointmentId: string) => void;
  onOpenClinicalFollowUp: (followUp: ClinicalFollowUp) => void;
  onOpenPrepareConsult: () => void;
  ownerEntries?: OwnerPetEntry[];
  digitalTwinContext?: DashboardDigitalTwinContext;
  clinics?: Clinic[];
  clinicServices?: ClinicService[];
  appointments?: Appointment[];
  onLogOwnerWeight?: (
    petId: string,
    date: string,
    payload: OwnerWeightPayload
  ) => Promise<void>;
  onLogWellnessEntry?: (
    petId: string,
    date: string,
    payload: WellnessLogPayload
  ) => Promise<void>;
  onCreateAppointment?: (params: {
    clinic: Clinic;
    service: ClinicService | null;
    requestedDate: string;
    requestedTime: string;
    reason: string;
    ownerNotes: string;
    packetId?: string;
  }) => Promise<void>;
  onDeletePet?: (petId: string) => Promise<void>;
}

type FloatingQuickAction = {
  id: 'weight' | 'appointment' | 'symptoms';
  label: string;
  description: string;
  section: ZoovioPetSectionId;
  targetIds: readonly string[];
  focusFirstField: boolean;
  Icon: typeof Scale;
};

const FLOATING_QUICK_ACTIONS: readonly FloatingQuickAction[] = [
  {
    id: 'weight',
    label: 'Registrar peso',
    description: 'Pesaje en casa',
    section: 'peso_bienestar',
    targetIds: ['zpHomeWeightForm'],
    focusFirstField: true,
    Icon: Scale,
  },
  {
    id: 'appointment',
    label: 'Agendar cita',
    description: 'Clínica y horarios',
    section: 'reservas_chat',
    targetIds: ['serviceCatalogTitle', 'careClinicSearchInput', 'bookingsDirectoryTitle'],
    focusFirstField: false,
    Icon: CalendarPlus,
  },
  {
    id: 'symptoms',
    label: 'Registrar síntomas',
    description: 'Diario de bienestar',
    section: 'peso_bienestar',
    targetIds: ['zpWellnessDiaryForm'],
    focusFirstField: true,
    Icon: Stethoscope,
  },
];

let cancelPendingQuickFocus: (() => void) | null = null;

function focusElementAfterNavigate(action: FloatingQuickAction) {
  cancelPendingQuickFocus?.();
  if (typeof document === 'undefined') return;

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const tryFocus = (): boolean => {
    for (const id of action.targetIds) {
      const target = document.getElementById(id);
      if (!target || target.offsetParent === null) continue;
      target.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
      if (action.focusFirstField) {
        const firstField = target.querySelector<HTMLElement>(
          'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled])'
        );
        firstField?.focus({ preventScroll: true });
      } else {
        target.focus({ preventScroll: true });
      }
      return true;
    }
    return false;
  };

  let observer: MutationObserver | null = null;
  let rafId = 0;
  let timerId = 0;

  const cleanup = () => {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (timerId) {
      window.clearTimeout(timerId);
      timerId = 0;
    }
    if (cancelPendingQuickFocus === cleanup) {
      cancelPendingQuickFocus = null;
    }
  };

  cancelPendingQuickFocus = cleanup;

  rafId = window.requestAnimationFrame(() => {
    rafId = 0;
    if (tryFocus()) {
      cleanup();
      return;
    }
    observer = new MutationObserver(() => {
      if (tryFocus()) cleanup();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    timerId = window.setTimeout(cleanup, 2500);
  });
}

const ZoovioPetDashboardBase = ({
  preferenceScope = "demo",
  sanitarySummary, nextAppointment, clinicalFollowUps = [],
  activePet,
  allPets,
  unitSystem,
  notifications: sourceNotifications,
  todayAppointments,
  activeMedPlans,
  activeLostReports,
  latestHomeWeightKg,
  unreadChatCount,
  onSelectPet,
  onNavigateSection,
  onPreloadSection,
  onOpenAppointment,
  onOpenClinicalFollowUp,
  onOpenPrepareConsult,
  ownerEntries = [],
  digitalTwinContext,
  clinics = [],
  clinicServices = [],
  appointments,
  onLogOwnerWeight,
  onLogWellnessEntry,
  onCreateAppointment,
  onDeletePet,
}: ZoovioPetDashboardProps) => {
  const viewAppointment = (appointmentId: string) => {
    if (onOpenAppointment) onOpenAppointment(appointmentId);
    else onNavigateSection('reservas_chat');
  };

  const [preferences, setPreferences] = useState(() => readDashboardPreferences(preferenceScope));
  const [editor, setEditor] = useState<{ scope: string; value: DashboardPreferences } | null>(null);
  const [preferenceNotice, setPreferenceNotice] = useState('');
  const customizeButton = useRef<HTMLButtonElement>(null);
  const draft = editor?.scope === preferenceScope ? editor.value : null;
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [quickLogMode, setQuickLogMode] = useState<QuickLogMode | null>(null);
  const [pendingDeletePet, setPendingDeletePet] = useState<PetToDelete | null>(null);
  const quickDockRef = useRef<HTMLDivElement>(null);
  const quickTriggerRef = useRef<HTMLButtonElement>(null);
  const quickItemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  useEffect(() => {
    setPreferences(readDashboardPreferences(preferenceScope));
    setEditor(null);
    setPreferenceNotice('');
    setQuickMenuOpen(false);
    setQuickLogMode(null);
  }, [preferenceScope]);

  const preloadQuickTargets = () => {
    onPreloadSection?.('peso_bienestar');
    onPreloadSection?.('reservas_chat');
  };

  useEffect(() => {
    if (!quickMenuOpen) return;
    preloadQuickTargets();
    const handlePointerDown = (event: PointerEvent) => {
      if (quickDockRef.current && !quickDockRef.current.contains(event.target as Node)) {
        setQuickMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setQuickMenuOpen(false);
        quickTriggerRef.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    const frameId = window.requestAnimationFrame(() => {
      quickItemRefs.current[0]?.focus({ preventScroll: true });
    });
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.cancelAnimationFrame(frameId);
    };
  }, [quickMenuOpen]);

  const handleQuickMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const count = FLOATING_QUICK_ACTIONS.length;
    const currentIndex = quickItemRefs.current.findIndex(el => el === document.activeElement);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      quickItemRefs.current[(currentIndex + 1 + count) % count]?.focus({ preventScroll: true });
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      quickItemRefs.current[(currentIndex - 1 + count) % count]?.focus({ preventScroll: true });
    } else if (event.key === 'Home') {
      event.preventDefault();
      quickItemRefs.current[0]?.focus({ preventScroll: true });
    } else if (event.key === 'End') {
      event.preventDefault();
      quickItemRefs.current[count - 1]?.focus({ preventScroll: true });
    }
  };

  const triggerFloatingQuickAction = (action: FloatingQuickAction) => {
    setQuickMenuOpen(false);
    const canHandleInline =
      (action.id === 'weight' && Boolean(onLogOwnerWeight)) ||
      (action.id === 'symptoms' && Boolean(onLogWellnessEntry)) ||
      (action.id === 'appointment' && Boolean(onCreateAppointment));
    if (canHandleInline) {
      setQuickLogMode(action.id);
      return;
    }
    onNavigateSection(action.section);
    focusElementAfterNavigate(action);
  };

  const sameSelection = (a: readonly string[], b: readonly string[]) =>
    a.length === b.length && a.every(value => b.includes(value));
  const hasPendingChanges = Boolean(draft && (
    draft.order.some((card, index) => card !== preferences.order[index]) ||
    !sameSelection(draft.hidden, preferences.hidden) ||
    !sameSelection(draft.quickLinks, preferences.quickLinks)
  ));
  const closeEditor = () => {
    setEditor(null);
    customizeButton.current?.focus({ preventScroll: true });
  };
  const updateDraft = (update: (value: DashboardPreferences) => DashboardPreferences) =>
    setEditor(current => current?.scope === preferenceScope
      ? { scope: preferenceScope, value: update(current.value) }
      : current);
  const applyPreferences = () => {
    if (!draft || !hasPendingChanges) return;
    const next = normalizeDashboardPreferences(draft);
    setPreferences(next);
    setPreferenceNotice(saveDashboardPreferences(preferenceScope, next)
      ? 'Cambios guardados en este dispositivo.' : 'Cambios aplicados para esta sesión.');
    closeEditor();
  };
  const move = (card: DashboardCard, direction: number) => updateDraft(value => {
    const order = [...value.order];
    const index = order.indexOf(card);
    const next = index + direction;
    if (index < 1 || next < 1 || next >= order.length) return value;
    [order[index], order[next]] = [order[next], order[index]];
    return { ...value, order };
  });
  const cardLabels: Record<DashboardCard,string> = {quick:'Accesos rápidos',alerts:'Alertas y seguimiento',pets:'Mis mascotas'};
  const selectableQuickLinks = ZOOVIO_PET_ALL_SECTIONS.filter(i=>i.id!=='resumen');
  // Only coalesce identical presentations of the same source event; keep all
  // distinct patients, severities and actions, including critical notices.
  const seenNotices = new Set<string>();
  const notifications = sourceNotifications.filter(n => {
    const key = JSON.stringify([n.id, n.petId, n.priority, n.category, n.title, n.description, n.actionSection, n.actionLabel]);
    if (seenNotices.has(key)) return false;
    seenNotices.add(key);
    return true;
  });
  const todaysActiveAppointments = todayAppointments.filter(a=>a.requestedDate===localDateIso(new Date()) && !['cancelada','completada'].includes(a.status));
  const highAlerts = notifications.filter((n) => n.priority === 'alta');
  const upcomingMeds = activeMedPlans.filter((m) =>
    activePet ? m.petId === activePet.id && m.status === 'activo' : m.status === 'activo'
  );
  const petTodayAppointments = todaysActiveAppointments.filter(a => a.petId === activePet?.id).sort((a,b) => a.requestedTime.localeCompare(b.requestedTime));
  const petUpcomingReminders = notifications.filter(n => n.priority === 'media' && n.petId === activePet?.id &&
    ['vacuna','desparasitacion','recordatorio'].includes(n.category));
  const featuredQuickLinks = [
    {
      id: 'expediente',
      label: 'Expediente e historial',
      detail: activePet ? `Ficha al ${activePet.completenessPercent}% · documentos` : 'Historial y documentos',
      hasAttention: Boolean(activePet && activePet.completenessPercent < 70),
      Icon: FileText,
    },
    {
      id: 'prevencion',
      label: 'Vacunas y desparasitación',
      detail: sanitarySummary
        ? sanitarySummary.overdueVaccineCount > 0 || sanitarySummary.upcomingVaccineAlertsCount > 0
          ? `${sanitarySummary.overdueVaccineCount} vencidas · ${sanitarySummary.upcomingVaccineAlertsCount} próximas`
          : `${sanitarySummary.verifiedVaccinesCount} verificadas`
        : 'Esquema preventivo',
      hasAttention: Boolean(sanitarySummary && sanitarySummary.overdueVaccineCount > 0),
      Icon: Syringe,
    },
    {
      id: 'tratamientos',
      label: 'Tratamientos y dosis',
      detail: upcomingMeds.length > 0
        ? `${upcomingMeds.length} ${upcomingMeds.length === 1 ? 'tratamiento activo' : 'tratamientos activos'}`
        : 'Sin planes activos',
      hasAttention: upcomingMeds.length > 0,
      Icon: Pill,
    },
    {
      id: 'peso_bienestar',
      label: 'Peso y bienestar',
      detail: activePet?.weightKg && activePet.weightKg > 0
        ? `Clínico: ${formatWeightInUnit(activePet.weightKg, unitSystem).formatted}`
        : latestHomeWeightKg && latestHomeWeightKg > 0
          ? `En casa: ${formatWeightInUnit(latestHomeWeightKg, unitSystem).formatted}`
          : 'Comparativa y síntomas',
      hasAttention: false,
      Icon: HeartPulse,
    },
    {
      id: 'calendario',
      label: 'Calendario unificado',
      detail: petTodayAppointments.length + petUpcomingReminders.length > 0
        ? `${petTodayAppointments.length + petUpcomingReminders.length} pendientes`
        : 'Citas, dosis y recordatorios',
      hasAttention: petTodayAppointments.length > 0,
      Icon: CalendarClock,
    },
    {
      id: 'reservas_chat',
      label: 'Citas y chat con la clínica',
      detail: unreadChatCount > 0
        ? `${unreadChatCount} ${unreadChatCount === 1 ? 'mensaje nuevo' : 'mensajes nuevos'}`
        : petTodayAppointments.length > 0
          ? `${petTodayAppointments.length} ${petTodayAppointments.length === 1 ? 'cita hoy' : 'citas hoy'}`
          : 'Coordinar atención',
      hasAttention: unreadChatCount > 0,
      Icon: MessageSquare,
    },
    {
      id: 'mascotas',
      label: 'Mascotas, ID y cuidadores',
      detail: allPets.length > 0
        ? `${allPets.length} ${allPets.length === 1 ? 'perfil' : 'perfiles'} · ZV-PET`
        : 'ZV-PET y accesos compartidos',
      hasAttention: false,
      Icon: IdCard,
    },
  ] satisfies { id: ZoovioPetSectionId; label: string; detail: string; hasAttention: boolean; Icon: typeof FileText }[];
  const quickLinkCatalog = selectableQuickLinks.map(section => (
    featuredQuickLinks.find(link => link.id === section.id)
      ?? { id: section.id, label: section.label, detail: section.description, hasAttention: false, Icon: LayoutGrid }
  ));
  const visibleQuickLinks = preferences.quickLinks.flatMap(id => {
    const link = quickLinkCatalog.find(item => item.id === id);
    return link ? [link] : [];
  });
  const petPriorityAlerts = highAlerts.filter(n => !n.petId || n.petId === activePet?.id);
  // A priority notice already rendered in today's list should not compete with itself
  // in the lower feed. The complete notice and its existing action remain available.
  const {featured: featuredPriorityAlerts, remaining: remainingNotifications, remainingHigh: remainingHighAlerts} =
    partitionOwnerNotices(notifications, activePet?.id);
  const contextualNotifications = activePet ? notifications.filter(n => !n.petId || n.petId === activePet.id) : notifications;
  const contextualPriorityAlerts = activePet ? petPriorityAlerts : highAlerts;
  const otherPetPriorityCount = highAlerts.length - contextualPriorityAlerts.length;
  const contextualAppointments = activePet ? petTodayAppointments : todaysActiveAppointments;
  const otherPetAppointmentCount = todaysActiveAppointments.length - contextualAppointments.length;
  const upcomingAppointment = nextAppointment && nextAppointment.petId === activePet?.id && nextAppointment.requestedDate > localDateIso(new Date()) && !['cancelada','completada'].includes(nextAppointment.status) ? nextAppointment : undefined;
  const visitToPrepare = [...petTodayAppointments, ...(upcomingAppointment ? [upcomingAppointment] : [])].find(a=>a.status==='confirmada' && isUpcomingVisit(a.requestedDate,localDateIso(new Date())));
  const nextFollowUp = activePet ? nextClinicalFollowUp(clinicalFollowUps, activePet.id, localDateIso(new Date())) : undefined;
  const featuredControl = nextFollowUp;
  const hasLostAlert = activeLostReports.length > 0;
  const openNotification = (notification: SmartOwnerNotification) => {
    if (notification.petId && notification.petId !== activePet?.id) {
      const target = allPets.find(p => p.id === notification.petId);
      if (!target) { onNavigateSection('calendario'); return; }
      onSelectPet(target.id);
    }
    onNavigateSection(notification.actionSection);
  };
  const activeWeightFormatted =
    activePet?.weightKg && activePet.weightKg > 0
      ? formatWeightInUnit(activePet.weightKg, unitSystem).formatted
      : 'Sin dato clínico';
  const homeWeightFormatted =
    latestHomeWeightKg && latestHomeWeightKg > 0
      ? formatWeightInUnit(latestHomeWeightKg, unitSystem).formatted
      : 'Sin pesaje en casa';
  const clampedCompleteness = activePet
    ? Math.max(0, Math.min(100, Math.round(activePet.completenessPercent)))
    : 0;

  const twinSummary = useMemo(() => {
    if (!activePet) return null;
    return buildPetDigitalTwin({
      petId: activePet.id,
      petName: activePet.name,
      species: activePet.species,
      birthDate: activePet.birthDate,
      breed: activePet.breed,
      sex: activePet.sex,
      size: activePet.size,
      neutered: activePet.neutered,
      microchip: activePet.microchip,
      color: activePet.color,
      clinicalWeightKg: activePet.weightKg,
      latestHomeWeightKg,
      completenessPercent: activePet.completenessPercent,
      ownerEntries,
      activeMedPlans,
      sanitarySummary,
      clinicalFollowUps,
      allergies: digitalTwinContext?.allergies,
      noKnownAllergies: digitalTwinContext?.noKnownAllergies,
      chronicConditions: digitalTwinContext?.chronicConditions,
      permanentMedications: digitalTwinContext?.permanentMedications,
      clinicalWeightPoints: digitalTwinContext?.clinicalWeightPoints,
      historyEvents: digitalTwinContext?.historyEvents,
      appointments: appointments ?? todayAppointments,
    });
  }, [
    activePet,
    latestHomeWeightKg,
    ownerEntries,
    activeMedPlans,
    sanitarySummary,
    clinicalFollowUps,
    digitalTwinContext,
    appointments,
    todayAppointments,
  ]);

  const sparklineWeightData = useMemo(() => {
    if (!twinSummary) return [];
    const points = twinSummary.fullTimeline
      .map((pt) => {
        const kg = pt.clinicalWeightKg ?? pt.homeWeightKg;
        if (kg === null || !Number.isFinite(kg) || kg <= 0) return null;
        const val = unitSystem === 'imperial' ? Number((kg * 2.20462).toFixed(2)) : Number(kg.toFixed(2));
        return { date: pt.date.slice(5), fullDate: pt.date, weight: val };
      })
      .filter((pt): pt is { date: string; fullDate: string; weight: number } => pt !== null);
    if (points.length === 0 && activePet?.weightKg && activePet.weightKg > 0) {
      const val = unitSystem === 'imperial'
        ? Number((activePet.weightKg * 2.20462).toFixed(2))
        : Number(activePet.weightKg.toFixed(2));
      return [{ date: 'Actual', fullDate: localDateIso(new Date()), weight: val }];
    }
    return points.slice(-8);
  }, [twinSummary, activePet?.weightKg, unitSystem]);

  const weightUnitShort = unitSystem === 'imperial' ? 'lb' : 'kg';
  const latestWeightDisplay =
    activePet?.weightKg && activePet.weightKg > 0
      ? formatWeightInUnit(activePet.weightKg, unitSystem).formatted
      : latestHomeWeightKg && latestHomeWeightKg > 0
        ? formatWeightInUnit(latestHomeWeightKg, unitSystem).formatted
        : 'Sin registro';

  const heroStatusLabel =
    sanitarySummary && sanitarySummary.overdueVaccineCount > 0
      ? `${sanitarySummary.overdueVaccineCount} vacuna(s) vencida(s)`
      : contextualPriorityAlerts.length > 0
        ? `${contextualPriorityAlerts.length} alerta(s) activa(s)`
        : 'Al día';

  const completenessBadge =
    clampedCompleteness >= 85
      ? 'Completa'
      : clampedCompleteness >= 55
        ? 'En progreso'
        : 'Por completar';

  const recentTimelineItems = twinSummary ? twinSummary.evolutionItems.slice(0, 4) : [];

  const railReminders = [
    ...featuredPriorityAlerts.map((n) => ({
      id: `alert-${n.id}`,
      title: n.title,
      meta: n.actionLabel,
      tone: 'priority' as const,
      onClick: () => openNotification(n),
    })),
    ...petUpcomingReminders.map((r) => ({
      id: `rem-${r.id}`,
      title: r.title,
      meta: r.actionLabel || 'Recordatorio pendiente',
      tone: 'due' as const,
      onClick: () => openNotification(r),
    })),
    ...(upcomingAppointment
      ? [{
          id: `appt-${upcomingAppointment.id}`,
          title: upcomingAppointment.reason || 'Próxima cita',
          meta: `${formatClinicalDate(upcomingAppointment.requestedDate)} · ${upcomingAppointment.requestedTime}`,
          tone: 'normal' as const,
          onClick: () => viewAppointment(upcomingAppointment.id),
        }]
      : []),
    ...(upcomingMeds.length > 0
      ? [{
          id: 'meds-active',
          title: `${upcomingMeds.length} ${upcomingMeds.length === 1 ? 'tratamiento activo' : 'tratamientos activos'}`,
          meta: 'Ver dosis y horarios',
          tone: 'normal' as const,
          onClick: () => onNavigateSection('tratamientos'),
        }]
      : []),
  ].slice(0, 4);

  return (
    <div className="zp-stack zp-dashboard zws-owner-dashboard">
      {activeLostReports.length > 0 ? (
        <div className="zp-alert-banner is-danger" role="alert">
          <div className="zp-alert-banner-main">
            <ShieldAlert size={20} aria-hidden="true" />
            <div>
              <strong>Alerta de extravío activa ({activeLostReports.map((r) => r.petName).join(', ')})</strong>
              <p className="muted">
                Zona reportada: {activeLostReports[0].lastSeenZone}. El enlace público seguro está listo para compartir.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="pp-btn"
            onClick={() => onNavigateSection('extraviada')}
          >
            Gestionar búsqueda
          </button>
        </div>
      ) : null}

      {/* Top Page Header mirroring the screenshot's title + pet dropdown pill */}
      <div className="zp-ref-topbar">
        <div className="zp-ref-topbar-title">
          <p className="zp-ref-eyebrow">TU ESPACIO DE SALUD</p>
          <h2 id="zpDashboardTitle">Hola, aquí está tu resumen</h2>
          <p>
            {activePet
              ? `Seguimiento, bienestar e historial clínico de ${activePet.name}`
              : 'Registra tu primera mascota para empezar su seguimiento'}
          </p>
        </div>
        <div className="zp-ref-topbar-controls">
          {allPets.length > 0 && activePet ? (
            <label className="zp-ref-pet-select-pill" aria-label="Cambiar mascota activa">
              <select
                value={activePet.id}
                onChange={(e) => onSelectPet(e.target.value)}
                aria-label="Seleccionar mascota activa"
              >
                {allPets.map((pet) => (
                  <option key={pet.id} value={pet.id}>
                    {pet.name}
                  </option>
                ))}
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </label>
          ) : null}
          {activePet && (
            <div className="zp-dashboard-actions zpw-owner-actions" role="group" aria-label="Acciones de salud">
              <button
                type="button"
                className={`pp-btn zpw-prepare-action${hasLostAlert ? ' alt' : ''}`}
                onClick={onOpenPrepareConsult}
              >
                <FileText size={16} aria-hidden="true" />
                Preparar consulta
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="zp-ref-shell">
        <div className="zp-ref-main">
          {/* 1. Hero Pet Profile Card */}
          <section className="card zp-dashboard-overview zsq-owner-home zp-ref-hero-card" aria-label="Perfil activo de la mascota">
            {activePet ? (
              <>
                <div className="zpw-active-pet zp-ref-hero-identity">
                  {activePet.photoUrl ? (
                    <img className="zp-pet-mini-avatar" src={activePet.photoUrl} alt={activePet.name} decoding="async" />
                  ) : (
                    <span className="zp-pet-mini-fallback" aria-hidden="true">
                      <AvatarInitial name={activePet.name} />
                    </span>
                  )}
                  <div className="zp-ref-hero-copy">
                    <div className="zp-ref-hero-name-row">
                      <strong className="zp-ref-pet-name">{activePet.name}</strong>
                      <span className="zp-ref-species-pill">{activePet.species}</span>
                      <span className="zpw-active-pet-chip">
                        <CheckCircle2 size={13} aria-hidden="true" /> Perfil activo
                      </span>
                    </div>
                    <div className="zp-ref-hero-meta">
                      <span>{activePet.breed || sanitarySummary?.breed || 'Raza por registrar'}</span>
                      {twinSummary?.ageLabel ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{twinSummary.ageLabel}</span>
                        </>
                      ) : null}
                      {activePet.sex ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{activePet.sex}</span>
                        </>
                      ) : null}
                    </div>
                    <div className="zp-ref-hero-stats">
                      <div className="zp-ref-stat">
                        <span className="zp-ref-stat-icon" aria-hidden="true">
                          <Scale size={16} />
                        </span>
                        <div className="zp-ref-stat-copy">
                          <strong className="tabular-nums">{latestWeightDisplay}</strong>
                          <small>Peso actual</small>
                        </div>
                      </div>
                      <div className="zp-ref-stat">
                        <span className="zp-ref-stat-icon" aria-hidden="true">
                          <HeartPulse size={16} />
                        </span>
                        <div className="zp-ref-stat-copy">
                          <strong>{heroStatusLabel}</strong>
                          <small>Estado general</small>
                        </div>
                      </div>
                      <div className="zp-ref-stat">
                        <span className="zp-ref-stat-icon" aria-hidden="true">
                          <CalendarClock size={16} />
                        </span>
                        <div className="zp-ref-stat-copy">
                          <strong>
                            {twinSummary?.antecedents.lastConsultationLabel || 'Sin consulta'}
                          </strong>
                          <small>Última consulta</small>
                        </div>
                      </div>
                    </div>
                    {(() => {
                      const allergies = digitalTwinContext?.allergies ?? [];
                      const noKnown = Boolean(digitalTwinContext?.noKnownAllergies) && allergies.length === 0;
                      const conditions = digitalTwinContext?.chronicConditions ?? [];
                      const meds = digitalTwinContext?.permanentMedications ?? [];
                      if (!allergies.length && !noKnown && !conditions.length && !meds.length) return null;
                      return (
                        <button
                          type="button"
                          className="zp-hero-clinical-strip"
                          onClick={() => onNavigateSection('expediente')}
                          aria-label={`Ver antecedentes clínicos y alergias de ${activePet.name}`}
                        >
                          {allergies.length > 0 ? (
                            <span className="zp-hero-clinical-item is-alert">
                              <ShieldAlert size={14} aria-hidden="true" />
                              <span><strong>Alergias:</strong> {allergies.slice(0, 3).join(', ')}{allergies.length > 3 ? ` (+${allergies.length - 3})` : ''}</span>
                            </span>
                          ) : noKnown ? (
                            <span className="zp-hero-clinical-item">
                              <CheckCircle2 size={14} aria-hidden="true" />
                              <span>Sin alergias conocidas</span>
                            </span>
                          ) : null}
                          {conditions.length > 0 ? (
                            <span className="zp-hero-clinical-item">
                              <HeartPulse size={14} aria-hidden="true" />
                              <span><strong>Antecedentes:</strong> {conditions.slice(0, 2).join(', ')}{conditions.length > 2 ? ` (+${conditions.length - 2})` : ''}</span>
                            </span>
                          ) : null}
                          {meds.length > 0 ? (
                            <span className="zp-hero-clinical-item">
                              <Pill size={14} aria-hidden="true" />
                              <span><strong>Permanentes:</strong> {meds.slice(0, 2).join(', ')}{meds.length > 2 ? ` (+${meds.length - 2})` : ''}</span>
                            </span>
                          ) : null}
                        </button>
                      );
                    })()}
                  </div>
                </div>

                <div className="zp-ref-gauge-card" aria-label="Nivel de completitud de la ficha">
                  <span className="zp-ref-gauge-label">Ficha del perfil</span>
                  <div
                    className="zp-ref-gauge-wrap"
                    role="progressbar"
                    aria-label="Completitud de la ficha"
                    aria-valuenow={clampedCompleteness}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <svg className="zp-ref-gauge-svg" viewBox="0 0 120 70" aria-hidden="true">
                      <path
                        className="zp-ref-gauge-track"
                        d="M 14 60 A 46 46 0 0 1 106 60"
                        fill="none"
                        strokeWidth="10"
                        strokeLinecap="round"
                      />
                      <path
                        className="zp-ref-gauge-arc"
                        d="M 14 60 A 46 46 0 0 1 106 60"
                        fill="none"
                        strokeWidth="10"
                        strokeLinecap="round"
                        pathLength={100}
                        strokeDasharray="100"
                        strokeDashoffset={Math.max(0, Math.min(100, 100 - clampedCompleteness))}
                      />
                    </svg>
                    <span className="zp-ref-gauge-value tabular-nums">
                      {clampedCompleteness}
                      <small>/100</small>
                    </span>
                  </div>
                  <span className="zp-ref-gauge-badge">{completenessBadge}</span>
                </div>
              </>
            ) : (
              <p className="muted completeness-meta" style={{ margin: 0 }}>
                Registra tu primera mascota para empezar a construir su historial y seguimiento.
              </p>
            )}
          </section>

          {/* 2. Accesos rápidos — kept immediately after .zp-dashboard-overview */}
          <section className="card zp-ref-quick-card" aria-labelledby="zpQuickLinksTitle">
            <div className="bar">
              <h3 id="zpQuickLinksTitle">Accesos rápidos</h3>
              <button
                type="button"
                ref={customizeButton}
                className="pp-btn alt zv-qr-secondary"
                aria-expanded={Boolean(draft)}
                aria-controls={draft ? 'zpCustomizePanel' : undefined}
                onClick={() => {
                  if (draft) closeEditor();
                  else {
                    setPreferenceNotice('');
                    setEditor({ scope: preferenceScope, value: preferences });
                  }
                }}
              >
                Personalizar accesos rápidos
              </button>
            </div>
            {draft && (
              <section className="zds-customize" id="zpCustomizePanel" aria-labelledby="zpCustomizeTitle">
                <h3 id="zpCustomizeTitle">Organiza tu espacio</h3>
                <p className="muted">El resumen y las alertas críticas permanecen visibles. Pulsa «Aplicar» para guardar.</p>
                <p><strong>Accesos rápidos</strong> · Seis al empezar. Puedes quitar todos o mostrar hasta nueve.</p>
                {draft.order.filter(card => card !== 'quick').map((card, index) => (
                  <div key={card} className="zds-customize-row">
                    <label>
                      <input type="checkbox" checked={!draft.hidden.includes(card)}
                        onChange={event => {
                          const visible = event.target.checked;
                          updateDraft(value => ({
                            ...value, hidden: visible ? value.hidden.filter(item => item !== card) : [...value.hidden, card],
                          }));
                        }} />
                      {cardLabels[card]}
                    </label>
                    <button type="button" className="pp-btn alt" disabled={index === 0}
                      aria-label={'Subir ' + cardLabels[card]} onClick={() => move(card, -1)}>↑</button>
                    <button type="button" className="pp-btn alt" disabled={index === draft.order.length - 2}
                      aria-label={'Bajar ' + cardLabels[card]} onClick={() => move(card, 1)}>↓</button>
                  </div>
                ))}
                <h4>Elige qué mostrar en Accesos rápidos</h4>
                <p className="muted" role="status">{draft.quickLinks.length} de {MAX_DASHBOARD_QUICK_LINKS} seleccionados</p>
                <div className="zds-favorites-options">
                  {quickLinkCatalog.map(item => (
                    <label key={item.id}>
                      <input type="checkbox" checked={draft.quickLinks.includes(item.id)}
                        disabled={!draft.quickLinks.includes(item.id) && draft.quickLinks.length >= MAX_DASHBOARD_QUICK_LINKS}
                        onChange={event => {
                          const selected = event.target.checked;
                          updateDraft(value => ({
                            ...value, quickLinks: selected
                              ? [...new Set([...value.quickLinks, item.id])].slice(0, MAX_DASHBOARD_QUICK_LINKS)
                              : value.quickLinks.filter(id => id !== item.id),
                          }));
                        }} />
                      {item.label}
                    </label>
                  ))}
                </div>
                <div className="controls zds-customize-actions">
                  <button type="button" className="pp-btn alt zv-qr-secondary" onClick={() => updateDraft(() => normalizeDashboardPreferences(null))}>
                    Restablecer diseño
                  </button>
                  <button type="button" className="pp-btn alt zv-qr-secondary" onClick={closeEditor}>Cancelar</button>
                  {hasPendingChanges && <button type="button" className="pp-btn" onClick={applyPreferences}>Aplicar</button>}
                </div>
              </section>
            )}
            <p role="status" className={preferenceNotice ? 'muted' : 'sr-only'}>{preferenceNotice}</p>
            {visibleQuickLinks.length === 0 && (
              <p className="muted">No tienes atajos seleccionados. Puedes añadirlos en «Personalizar accesos rápidos». Todas las secciones siguen en el menú.</p>
            )}
            <div className="zp-quick-hub">
              {visibleQuickLinks.map(({ id, label, detail, hasAttention, Icon }) => (
                <button
                  key={id}
                  type="button"
                  className={`zp-quick-tile${hasAttention ? ' has-attention' : ''}`}
                  onPointerEnter={event => { if (event.pointerType === 'mouse') onPreloadSection?.(id); }}
                  onFocus={() => onPreloadSection?.(id)}
                  onClick={() => onNavigateSection(id)}
                >
                  <Icon size={20} aria-hidden="true" />
                  <div className="zp-quick-tile-copy">
                    <strong>{label}</strong>
                    <span>{detail}</span>
                  </div>
                  {hasAttention && <span className="zp-quick-tile-dot" aria-hidden="true" />}
                  <ArrowRight size={14} className="zp-quick-tile-arrow" aria-hidden="true" />
                </button>
              ))}
            </div>
          </section>

          {/* 3. Lower 2-Column Split: Upcoming/Day + Health Timeline & Sanitary Facts */}
          <div className="zp-ref-lower-grid">
            {activePet && (
              <section className="card zds-today-list zsq-owner-priorities" aria-label="Tu día con tu mascota" style={{ marginTop: 0 }}>
                <div className="zp-ref-card-head">
                  <div>
                    <h3>Próximos · {activePet.name}</h3>
                    <small className="muted">
                      {new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}
                    </small>
                  </div>
                  <button type="button" className="zp-ref-text-link" onClick={() => onNavigateSection('calendario')}>
                    Ver calendario
                  </button>
                </div>

                {visitToPrepare && !petTodayAppointments.slice(0, 3).some(a => a.id === visitToPrepare.id) &&
                  !(petTodayAppointments.length === 0 && upcomingAppointment?.id === visitToPrepare.id) && (
                  <p className="zaw-context-note" role="status">
                    Tu cita confirmada de {activePet.name} es el {formatClinicalDate(visitToPrepare.requestedDate)} a las {visitToPrepare.requestedTime}. Usa «Preparar consulta» para reunir la información existente.
                  </p>
                )}

                <div className="zaw-task-list">
                  {featuredPriorityAlerts.map(n => (
                    <button key={n.id} type="button" className="zaw-task-row is-priority" onClick={() => openNotification(n)}>
                      <AlertTriangle size={19} aria-hidden="true" />
                      <span>
                        <small className="zpr-priority-label">Alerta prioritaria</small>
                        <strong>{n.title}</strong>
                        <small>{n.description}</small>
                        <small className="zxp-alert-action">{n.actionLabel}</small>
                      </span>
                      <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  ))}
                  {otherPetPriorityCount > 0 && (
                    <button type="button" className="zaw-task-row is-priority" onClick={() => onNavigateSection('calendario')}>
                      <AlertTriangle size={19} aria-hidden="true" />
                      <span>
                        <small className="zpr-priority-label">Alertas de otras mascotas</small>
                        <strong>{otherPetPriorityCount} {otherPetPriorityCount === 1 ? 'alerta prioritaria' : 'alertas prioritarias'}</strong>
                      </span>
                      <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  )}
                  {featuredControl && (
                    <div className="zif-next-care" role="group" aria-label="Próximo cuidado indicado">
                      <span className="zif-care-kicker">Próximo cuidado indicado por tu veterinario</span>
                      <button type="button" className="zaw-task-row zpw-care-highlight" onClick={() => onOpenClinicalFollowUp(featuredControl)}>
                        <CalendarClock size={20} aria-hidden="true" />
                        <span>
                          <strong>{featuredControl.title} · <time dateTime={featuredControl.date}>{formatClinicalDate(featuredControl.date)}</time></strong>
                          <small>Control indicado · {featuredControl.clinic || 'Expediente clínico'} · {activePet.name}</small>
                          <small>No equivale a una cita reservada</small>
                        </span>
                        <ArrowRight size={17} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                  {petTodayAppointments.slice(0, 3).map(a => (
                    <button key={a.id} type="button" className="zaw-task-row" onClick={() => viewAppointment(a.id)}>
                      <CalendarClock size={19} aria-hidden="true" />
                      <span>
                        <strong>Ver cita de hoy · {a.requestedTime}</strong>
                        <small>{a.clinicName} · {a.reason}</small>
                      </span>
                      <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  ))}
                  {upcomingAppointment && !petTodayAppointments.length ? (
                    <button key="appointment" type="button" className="zaw-task-row" onClick={() => viewAppointment(upcomingAppointment.id)}>
                      <CalendarClock size={19} aria-hidden="true" />
                      <span>
                        <strong>Próxima cita · <time dateTime={upcomingAppointment.requestedDate}>{formatClinicalDate(upcomingAppointment.requestedDate)}</time> · {upcomingAppointment.requestedTime}</strong>
                        <small>{upcomingAppointment.clinicName} · {upcomingAppointment.reason}</small>
                      </span>
                      <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  ) : null}
                  {upcomingMeds.length > 0 && (
                    <button type="button" className="zaw-task-row" onClick={() => onNavigateSection('tratamientos')}>
                      <Pill size={19} aria-hidden="true" />
                      <span>
                        <small>Tratamientos registrados</small>
                        <strong>Consultar {upcomingMeds.length} {upcomingMeds.length === 1 ? 'tratamiento activo' : 'tratamientos activos'}</strong>
                      </span>
                      <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  )}
                  {petUpcomingReminders.length > 0 && (
                    <button type="button" className="zaw-task-row" onClick={() => onNavigateSection('calendario')}>
                      <CalendarClock size={19} aria-hidden="true" />
                      <span>
                        <small>Recordatorios de la mascota</small>
                        <strong>Consultar {petUpcomingReminders.length} {petUpcomingReminders.length === 1 ? 'recordatorio' : 'recordatorios'}</strong>
                      </span>
                      <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  )}
                  {unreadChatCount > 0 && (
                    <button type="button" className="zaw-task-row" onClick={() => onNavigateSection('reservas_chat')}>
                      <MessageSquare size={19} aria-hidden="true" />
                      <span>
                        <small>Mensajes de tus clínicas</small>
                        <strong>{unreadChatCount} {unreadChatCount === 1 ? 'mensaje sin leer' : 'mensajes sin leer'}</strong>
                      </span>
                      <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  )}
                </div>

                {!petTodayAppointments.length && !petPriorityAlerts.length && !otherPetPriorityCount && !upcomingAppointment && !nextFollowUp && !upcomingMeds.length && !petUpcomingReminders.length && !unreadChatCount && (
                  <p className="muted" style={{ margin: 0, fontSize: '0.84rem' }}>
                    Sin citas próximas, alertas prioritarias ni tratamientos activos registrados para {activePet.name}.
                  </p>
                )}
              </section>
            )}

            <section className="card zds-health-card" aria-label="Ficha sanitaria inteligente">
              <div className="zp-ref-card-head">
                <h3>Línea de salud</h3>
                <button type="button" className="zp-ref-text-link" onClick={() => onNavigateSection('expediente')}>
                  Ver expediente
                </button>
              </div>

              {recentTimelineItems.length > 0 ? (
                <ul className="zp-ref-timeline">
                  {recentTimelineItems.map((item) => {
                    const toneClass =
                      item.category === 'vacuna'
                        ? 'is-emerald'
                        : item.category === 'tratamiento'
                          ? 'is-amber'
                          : item.category === 'peso'
                            ? 'is-emerald'
                            : '';
                    return (
                      <li key={item.id} className="zp-ref-timeline-item">
                        <span className={`zp-ref-timeline-node ${toneClass}`} aria-hidden="true" />
                        <div className="zp-ref-timeline-copy">
                          <time dateTime={item.date}>{formatClinicalDate(item.date)}</time>
                          <strong>{item.title}</strong>
                          <small>{item.sourceLabel}{item.detail ? ` · ${item.detail}` : ''}</small>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="muted" style={{ margin: 0, fontSize: '0.84rem' }}>
                  Cada vacuna, consulta, pesaje o registro diario aparecerá aquí en orden cronológico.
                </p>
              )}

              {activePet && sanitarySummary && (
                <div className="zds-health-grid" style={{ marginTop: 'auto', marginBottom: 0 }}>
                  <div className="zds-health-fact zds-health-fact--static">
                    <small>Alergias y antecedentes</small>
                    <strong>{sanitarySummary.allergiesHeadline}</strong>
                    <span>{sanitarySummary.activeConditionsCount} condiciones registradas</span>
                  </div>
                  <button type="button" className="zds-health-fact" onClick={() => onNavigateSection('prevencion')}>
                    <small>Vacunación</small>
                    <strong>{sanitarySummary.verifiedVaccinesCount} verificadas</strong>
                    <span>{sanitarySummary.upcomingVaccineAlertsCount} próximas · {sanitarySummary.overdueVaccineCount} vencidas</span>
                  </button>
                </div>
              )}
            </section>
          </div>

          {preferences.hidden.includes('alerts') && remainingHighAlerts.length > 0 && (
            <section className="card" aria-label="Alertas prioritarias">
              <h3>Otras alertas prioritarias</h3>
              {remainingHighAlerts.map(n => (
                <article className="zp-list-row priority-alta" key={n.id}>
                  <div>
                    <small className="zpr-priority-label">Alerta prioritaria</small>
                    <strong>{n.title}</strong>
                    <p className="muted">{n.description}</p>
                  </div>
                  <button type="button" className="pp-btn alt zv-qr-secondary" onClick={() => openNotification(n)}>
                    {n.actionLabel}
                  </button>
                </article>
              ))}
            </section>
          )}

          <div className="zds-dashboard-layout">
            {preferences.order.filter(card => card !== 'quick' && !preferences.hidden.includes(card)).map(card => (
              <React.Fragment key={card}>
                {({
                  alerts: (
                    <section className="card" aria-labelledby="zpPriorityFeedTitle">
                      <div className="bar">
                        <h3 id="zpPriorityFeedTitle">
                          <AlertTriangle size={17} aria-hidden="true" /> Alertas y seguimiento
                        </h3>
                        <button
                          type="button"
                          className="pp-btn alt zv-qr-secondary"
                          onClick={() => onNavigateSection('calendario')}
                        >
                          Ver todos los avisos
                        </button>
                      </div>
                      {remainingNotifications.length === 0 ? (
                        <div className="zv-empty-state">
                          <p className="muted">
                            {featuredPriorityAlerts.length > 0
                              ? 'Las alertas prioritarias están en el resumen de hoy. No hay otros avisos.'
                              : 'No hay avisos pendientes en los registros disponibles.'}
                          </p>
                        </div>
                      ) : (
                        <div className="zp-list">
                          {remainingNotifications.slice(0, Math.max(6, remainingHighAlerts.length)).map((item) => (
                            <article key={item.id} className={`zp-list-row priority-${item.priority}`}>
                              <div className="zp-list-main">
                                {item.priority === 'alta' && (
                                  <small className="zpr-priority-label">
                                    <AlertTriangle size={14} aria-hidden="true" /> Alerta prioritaria
                                  </small>
                                )}
                                <strong>{item.title}</strong>
                                <p className="muted">{item.description}</p>
                              </div>
                              <button
                                type="button"
                                className="pp-btn alt zv-qr-secondary"
                                onClick={() => openNotification(item)}
                              >
                                {item.actionLabel}
                              </button>
                            </article>
                          ))}
                        </div>
                      )}
                    </section>
                  ),
                  pets: (
                    <section className="card" aria-labelledby="zpMultiPetSummaryTitle">
                      <div className="bar">
                        <h3 id="zpMultiPetSummaryTitle">
                          <PawPrint size={17} aria-hidden="true" /> Mis mascotas ({allPets.length})
                        </h3>
                        <button
                          type="button"
                          className="pp-btn alt zv-qr-secondary"
                          onClick={() => onNavigateSection('mascotas')}
                        >
                          Gestionar perfiles
                        </button>
                      </div>
                      {allPets.length === 0 ? (
                        <div className="zv-empty-state">
                          <p className="muted">Aún no hay mascotas registradas en este hogar.</p>
                        </div>
                      ) : (
                        <div className="zp-list">
                          {allPets.map((pet) => {
                            const isSelected = activePet?.id === pet.id;
                            const statusMeta = PET_PROFILE_STATUS_META[pet.profileStatus || 'activo'];
                            return (
                              <article
                                key={pet.id}
                                className={`zp-list-row ${isSelected ? 'is-selected' : ''}`}
                              >
                                <div className="zp-pet-mini">
                                  {pet.photoUrl ? (
                                    <img src={pet.photoUrl} alt={pet.name} className="zp-pet-mini-avatar" loading="lazy" decoding="async" />
                                  ) : (
                                    <span className="zp-pet-mini-fallback" aria-hidden="true">
                                      <AvatarInitial name={pet.name} />
                                    </span>
                                  )}
                                  <div>
                                    <div className="zpw-active-pet-line">
                                      <strong>{pet.name}</strong>
                                      {isSelected && (
                                        <span className="zpw-active-pet-chip">
                                          <CheckCircle2 size={13} aria-hidden="true" /> Activa
                                        </span>
                                      )}
                                    </div>
                                    <p className="muted tabular-nums zpw-pet-row-meta">
                                      <span>{pet.species} · {statusMeta.label} · Ficha {pet.completenessPercent}%</span>
                                      <span className="zpw-mini-progress" aria-hidden="true">
                                        <span
                                          className="zpw-mini-progress-fill"
                                          style={{ width: `${Math.max(0, Math.min(100, Math.round(pet.completenessPercent)))}%` }}
                                        />
                                      </span>
                                    </p>
                                  </div>
                                </div>
                                {(!isSelected || onDeletePet) && (
                                  <div className="zp-pet-row-actions">
                                    {!isSelected && (
                                      <button
                                        type="button"
                                        className="pp-btn alt zv-qr-secondary"
                                        onClick={() => onSelectPet(pet.id)}
                                      >
                                        Cambiar
                                      </button>
                                    )}
                                    {onDeletePet && (
                                      <button
                                        type="button"
                                        className="pp-btn alt zp-danger-btn-outline"
                                        aria-label={`Eliminar perfil de ${pet.name}`}
                                        onClick={() =>
                                          setPendingDeletePet({
                                            id: pet.id,
                                            name: pet.name,
                                            species: pet.species,
                                          })
                                        }
                                      >
                                        <Trash2 size={15} aria-hidden="true" />
                                        Eliminar
                                      </button>
                                    )}
                                  </div>
                                )}
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  ),
                } as Record<DashboardCard, React.ReactNode>)[card]}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* Right Summary Rail mirroring the screenshot's 3 stacked cards */}
        <aside className="zp-ref-rail" aria-label="Resumen rápido de salud">
          {/* Card 1: Health at a glance (Real KPIs) */}
          <section className="card zp-ref-rail-card" aria-label="Salud de un vistazo">
            <div className="zp-ref-card-head">
              <h3>Salud de un vistazo</h3>
            </div>
            <div className="zp-ref-glance-list" role="group" aria-label={activePet ? `Indicadores de ${activePet.name} y avisos de cuenta` : 'Indicadores de la cuenta'}>
              <button type="button" className="zp-ref-glance-row" onClick={() => onNavigateSection('calendario')}>
                <span className="zp-ref-glance-label">Alertas prioritarias</span>
                <span className={`zp-ref-glance-value tabular-nums${contextualPriorityAlerts.length > 0 ? ' is-danger' : ''}`}>
                  {contextualPriorityAlerts.length === 0 ? 'Sin alertas' : `${contextualPriorityAlerts.length} activa(s)`}
                  <span className="zp-ref-status-dot" aria-hidden="true" />
                </span>
              </button>
              <button type="button" className="zp-ref-glance-row" onClick={() => onNavigateSection('peso_bienestar')}>
                <span className="zp-ref-glance-label">Peso clínico</span>
                <span className="zp-ref-glance-value is-accent tabular-nums">
                  {activeWeightFormatted}
                  <span className="zp-ref-status-dot" aria-hidden="true" />
                </span>
              </button>
              <button type="button" className="zp-ref-glance-row" onClick={() => onNavigateSection('reservas_chat')}>
                <span className="zp-ref-glance-label">Citas de hoy</span>
                <span className={`zp-ref-glance-value tabular-nums${contextualAppointments.length > 0 ? ' is-accent' : ''}`}>
                  {contextualAppointments.length === 0 ? 'Ninguna' : `${contextualAppointments.length} cita(s)`}
                  <span className="zp-ref-status-dot" aria-hidden="true" />
                </span>
              </button>
              <button type="button" className="zp-ref-glance-row" onClick={() => onNavigateSection('tratamientos')}>
                <span className="zp-ref-glance-label">Tratamientos activos</span>
                <span className={`zp-ref-glance-value tabular-nums${upcomingMeds.length > 0 ? ' is-warning' : ''}`}>
                  {upcomingMeds.length === 0 ? 'Sin planes' : `${upcomingMeds.length} activo(s)`}
                  <span className="zp-ref-status-dot" aria-hidden="true" />
                </span>
              </button>
              <button type="button" className="zp-ref-glance-row" onClick={() => onNavigateSection('prevencion')}>
                <span className="zp-ref-glance-label">Vacunación</span>
                <span className={`zp-ref-glance-value tabular-nums${sanitarySummary && sanitarySummary.overdueVaccineCount > 0 ? ' is-warning' : ''}`}>
                  {sanitarySummary
                    ? sanitarySummary.overdueVaccineCount > 0
                      ? `${sanitarySummary.overdueVaccineCount} vencida(s)`
                      : `${sanitarySummary.verifiedVaccinesCount} al día`
                    : 'Por revisar'}
                  <span className="zp-ref-status-dot" aria-hidden="true" />
                </span>
              </button>
            </div>
            <div className="zp-ref-rail-footer">
              <button type="button" className="zp-ref-text-link" onClick={() => onNavigateSection('expediente')}>
                Ver expediente completo
              </button>
              <button type="button" className="zp-ref-arrow-btn" aria-label="Abrir expediente completo" onClick={() => onNavigateSection('expediente')}>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
          </section>

          {/* Card 2: Weight Progress Sparkline AreaChart */}
          <section className="card zp-ref-rail-card" aria-label="Evolución de peso">
            <div className="zp-ref-card-head">
              <h3>Evolución de peso</h3>
              <span className="zp-ref-weight-badge tabular-nums">
                <strong>{latestWeightDisplay}</strong>
                <small>Actual</small>
              </span>
            </div>
            {sparklineWeightData.length >= 2 ? (
              <div style={{ width: '100%', height: 150 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={sparklineWeightData} margin={{ top: 8, right: 6, left: -24, bottom: 0 }}>
                    <defs>
                      <linearGradient id="zpWeightAreaFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#006e65" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#006e65" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="date" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10 }} axisLine={false} tickLine={false} domain={['auto', 'auto']} />
                    <Tooltip formatter={(value) => [`${value ?? ''} ${weightUnitShort}`, 'Peso']} />
                    <Area
                      type="monotone"
                      dataKey="weight"
                      stroke="#006e65"
                      strokeWidth={2.2}
                      fill="url(#zpWeightAreaFill)"
                      dot={{ r: 3.5, fill: '#ffffff', stroke: '#006e65', strokeWidth: 2 }}
                      activeDot={{ r: 5, fill: '#006e65' }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="muted" style={{ margin: 0, fontSize: '0.82rem' }}>
                {sparklineWeightData.length === 1
                  ? `Último dato: ${sparklineWeightData[0].weight} ${weightUnitShort}. Agrega otro pesaje para ver la tendencia.`
                  : 'Sin registros de peso todavía. Registra el primero para ver la curva de evolución.'}
              </p>
            )}
            <div className="zp-ref-rail-footer">
              <button type="button" className="zp-ref-text-link" onClick={() => onNavigateSection('peso_bienestar')}>
                Ver seguimiento de peso
              </button>
              <button type="button" className="zp-ref-arrow-btn" aria-label="Abrir peso y bienestar" onClick={() => onNavigateSection('peso_bienestar')}>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
          </section>

          {/* Card 3: Reminders */}
          <section className="card zp-ref-rail-card" aria-label="Recordatorios próximos">
            <div className="zp-ref-card-head">
              <h3>Recordatorios</h3>
              <span className="zp-ref-weight-badge tabular-nums">
                <strong>{railReminders.length}</strong>
                <small>Activos</small>
              </span>
            </div>
            {railReminders.length > 0 ? (
              <div className="zp-ref-reminder-list">
                {railReminders.map((rem) => (
                  <button key={rem.id} type="button" className="zp-ref-reminder-row" onClick={rem.onClick}>
                    <span className="zp-ref-reminder-icon" aria-hidden="true">
                      <CalendarClock size={16} />
                    </span>
                    <span className="zp-ref-reminder-copy">
                      <strong>{rem.title}</strong>
                      <small className={rem.tone === 'priority' ? 'is-priority' : rem.tone === 'due' ? 'is-due' : ''}>
                        {rem.meta}
                      </small>
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="muted" style={{ margin: 0, fontSize: '0.82rem' }}>
                No tienes recordatorios pendientes por ahora.
              </p>
            )}
            <div className="zp-ref-rail-footer">
              <button type="button" className="zp-ref-text-link" onClick={() => onNavigateSection('calendario')}>
                Ver todos los recordatorios
              </button>
              <button type="button" className="zp-ref-arrow-btn" aria-label="Abrir calendario de recordatorios" onClick={() => onNavigateSection('calendario')}>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
          </section>
        </aside>
      </div>

      {activePet && (
        <EcosystemPillarsPanel
          portalMode="owner"
          petId={activePet.id}
          petName={activePet.name}
          todayIso={localDateIso(new Date())}
          sanitarySummary={sanitarySummary}
          historyEvents={digitalTwinContext?.historyEvents}
          activeMedPlans={activeMedPlans}
          clinicalFollowUps={clinicalFollowUps}
          appointments={appointments ?? todayAppointments}
          clinicalWeightKg={activePet.weightKg ?? null}
          latestHomeWeightKg={latestHomeWeightKg ?? null}
          allergiesConfirmed={
            Boolean(digitalTwinContext?.noKnownAllergies) ||
            Boolean(digitalTwinContext?.allergies && digitalTwinContext.allergies.length > 0) ||
            Boolean(sanitarySummary && sanitarySummary.allergiesStatus !== 'desconocida')
          }
          onAction={(target) => {
            if (target === 'memoria_historial') onNavigateSection('expediente');
            else if (target === 'memoria_permisos') onNavigateSection('documentos_seguros');
            else if (target === 'prevencion_vacunas') onNavigateSection('prevencion');
            else if (target === 'prevencion_seguimiento') onNavigateSection('calendario');
            else if (target === 'colaboracion_tratamientos') onNavigateSection('tratamientos');
            else if (target === 'colaboracion_consulta') onNavigateSection('reservas_chat');
            else onNavigateSection('peso_bienestar');
          }}
        />
      )}

      {activePet && (
        <PetDigitalTwinPanel
          petId={activePet.id}
          petName={activePet.name}
          species={activePet.species}
          photoUrl={activePet.photoUrl}
          birthDate={activePet.birthDate}
          breed={activePet.breed}
          sex={activePet.sex}
          size={activePet.size}
          neutered={activePet.neutered}
          microchip={activePet.microchip}
          color={activePet.color}
          unitSystem={unitSystem}
          clinicalWeightKg={activePet.weightKg}
          latestHomeWeightKg={latestHomeWeightKg}
          completenessPercent={activePet.completenessPercent}
          ownerEntries={ownerEntries}
          activeMedPlans={activeMedPlans}
          sanitarySummary={sanitarySummary}
          clinicalFollowUps={clinicalFollowUps}
          allergies={digitalTwinContext?.allergies}
          noKnownAllergies={digitalTwinContext?.noKnownAllergies}
          chronicConditions={digitalTwinContext?.chronicConditions}
          permanentMedications={digitalTwinContext?.permanentMedications}
          clinicalWeightPoints={digitalTwinContext?.clinicalWeightPoints}
          historyEvents={digitalTwinContext?.historyEvents}
          appointments={appointments ?? todayAppointments}
          onNavigateSection={onNavigateSection}
        />
      )}

      {activePet && (
        <div
          ref={quickDockRef}
          className={`zws-fab-dock${quickMenuOpen ? ' is-open' : ''}`}
        >
          {quickMenuOpen && (
            <div
              id="zpFloatingQuickMenu"
              className="zws-fab-menu"
              role="menu"
              aria-label={`Acciones rápidas para ${activePet.name}`}
              onKeyDown={handleQuickMenuKeyDown}
            >
              <div className="zws-fab-menu-header">
                <span>Acciones rápidas</span>
                <small className="muted">{activePet.name}</small>
              </div>
              {FLOATING_QUICK_ACTIONS.map((action, index) => {
                const ActionIcon = action.Icon;
                return (
                  <button
                    key={action.id}
                    ref={(el) => { quickItemRefs.current[index] = el; }}
                    type="button"
                    role="menuitem"
                    className="zws-fab-item"
                    onPointerEnter={event => {
                      if (event.pointerType === 'mouse') onPreloadSection?.(action.section);
                    }}
                    onClick={() => triggerFloatingQuickAction(action)}
                  >
                    <span className="zws-fab-item-icon" aria-hidden="true">
                      <ActionIcon size={17} />
                    </span>
                    <span className="zws-fab-item-copy">
                      <strong>{action.label}</strong>
                      <small>{action.description}</small>
                    </span>
                    <ArrowRight size={14} className="zws-fab-item-arrow" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          )}
          <button
            ref={quickTriggerRef}
            type="button"
            className="zws-fab-trigger"
            aria-label="Acciones rápidas"
            aria-haspopup="menu"
            aria-expanded={quickMenuOpen}
            aria-controls={quickMenuOpen ? 'zpFloatingQuickMenu' : undefined}
            onPointerEnter={event => {
              if (event.pointerType === 'mouse') preloadQuickTargets();
            }}
            onFocus={preloadQuickTargets}
            onClick={() => setQuickMenuOpen(open => !open)}
          >
            <span className="zws-fab-trigger-icon" aria-hidden="true">
              {quickMenuOpen ? <X size={19} /> : <Plus size={19} />}
            </span>
            <span className="zws-fab-trigger-label">Acciones rápidas</span>
          </button>
        </div>
      )}

      {activePet && quickLogMode && (
        <QuickLogModal
          key={`${activePet.id}:${quickLogMode}`}
          mode={quickLogMode}
          petId={activePet.id}
          petName={activePet.name}
          unitSystem={unitSystem}
          vetWeightKg={activePet.weightKg}
          ownerEntries={ownerEntries}
          clinics={clinics}
          clinicServices={clinicServices}
          appointments={appointments ?? todayAppointments}
          onClose={() => {
            setQuickLogMode(null);
            quickTriggerRef.current?.focus({ preventScroll: true });
          }}
          onLogOwnerWeight={onLogOwnerWeight}
          onLogWellnessEntry={onLogWellnessEntry}
          onCreateAppointment={onCreateAppointment}
          onOpenFullSection={onNavigateSection}
        />
      )}

      {onDeletePet && (
        <DeletePetConfirmModal
          pet={pendingDeletePet}
          onCancel={() => setPendingDeletePet(null)}
          onConfirm={async (petId) => {
            await onDeletePet(petId);
            setPendingDeletePet(null);
          }}
        />
      )}
    </div>
  );
};

export const ZoovioPetDashboard = React.memo(ZoovioPetDashboardBase);



