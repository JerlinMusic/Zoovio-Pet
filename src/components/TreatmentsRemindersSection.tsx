import { formatClinicalDate } from '../lib/zoovioDesign';
import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  MessageSquare,
  Pill,
  Plus,
  Send,
} from 'lucide-react';
import {
  REMINDER_CATEGORY_META,
  computeMedicationCompliance,
  defaultDailyTimesForFrequency,
  getTodayLocalIso,
  type UnifiedTreatmentEvent,
} from '../lib/careHub';
import {
  formatDoseCountdownEs,
  formatDueUrgencyBadge,
  MEDICATION_LEAD_OPTIONS,
  type DueMedicationAlertItem,
  type MedicationLeadMinutes,
  type NextScheduledMedicationDose,
} from '../lib/medicationReminders';
import {
  OWNER_DOSE_OBSERVATION_PRESETS,
  buildHomeAdherenceSummary,
  buildReminderOverviewCounts,
} from '../lib/treatmentTracking';
import { NotificationPermissionGuide } from './NotificationPermissionGuide';
import { resolveClinicForMedicationPlan } from '../modules/registry';
import {
  FIELD_LIMITS,
  type Clinic,
  type MedicationDoseLog,
  type MedicationPlan,
  type MedicationPlanStatus,
  type OwnerMedicationAdherenceLog,
  type PushPermissionStatus,
  type PushSubscriptionRecord,
  type TreatmentReminderCategory,
} from '../types/zoovioPet';

interface TreatmentsRemindersSectionProps {
  activePetId: string;
  activePetName: string;
  events: UnifiedTreatmentEvent[];
  medicationPlans: MedicationPlan[];
  doseLogs: MedicationDoseLog[];
  isCloudMode?: boolean;
  canEdit?: boolean;
  showPushSection?: boolean;
  showCalendarSection?: boolean;
  pushSubscription?: PushSubscriptionRecord | null;
  pushPermission?: PushPermissionStatus;
  pushSubscribing?: boolean;
  pushStatusNotice?: string | null;
  dueMedicationAlerts?: DueMedicationAlertItem[];
  nextScheduledDose?: NextScheduledMedicationDose | null;
  onSubscribeMedicationPush?: () => Promise<void>;
  onUpdateMedicationPushPrefs?: (
    notifyEnabled: boolean,
    leadMinutes: MedicationLeadMinutes
  ) => Promise<void>;
  onSendTestMedicationPush?: (sampleDose?: {
    petName: string;
    medicationName: string;
    dosage: string;
    scheduledTime: string;
  }) => Promise<void>;
  onSnoozeMedicationDose?: (planId: string, doseDate: string, slotIndex: number) => void;
  onCreateMedicationPlan?: (draft: {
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
  }) => Promise<void>;
  onUpdateMedicationPlanStatus?: (plan: MedicationPlan, status: MedicationPlanStatus) => Promise<void>;
  onToggleDoseTaken?: (params: {
    plan: MedicationPlan;
    doseDate: string;
    slotIndex: number;
    scheduledTime: string;
    taken: boolean;
  }) => Promise<void>;
  ownerAdherenceLogs?: OwnerMedicationAdherenceLog[];
  onToggleOwnerAdherence?: (params: {
    plan: MedicationPlan;
    doseDate: string;
    slotIndex: number;
    scheduledTime: string;
    taken: boolean;
    adherenceStatus?: 'tomada' | 'omitida';
    notes?: string;
  }) => Promise<void>;
  clinics?: Clinic[];
  onContactClinic?: (plan: MedicationPlan) => Promise<void> | void;
}

const WEEKDAY_LABELS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const URGENCY_LABELS: Record<UnifiedTreatmentEvent['urgency'], string> = {
  vencido: 'Vencido',
  hoy: 'Hoy',
  proximo: 'Próximo',
  programado: 'Programado',
  completado: 'Completado',
};

function getMonthDaysGrid(year: number, monthIndex: number): (string | null)[] {
  const firstDay = new Date(Date.UTC(year, monthIndex, 1));
  const totalDays = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  // Monday = 0 .. Sunday = 6
  const jsDay = firstDay.getUTCDay();
  const mondayOffset = (jsDay + 6) % 7;

  const cells: (string | null)[] = [];
  for (let i = 0; i < mondayOffset; i += 1) {
    cells.push(null);
  }
  for (let day = 1; day <= totalDays; day += 1) {
    const mm = String(monthIndex + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    cells.push(`${year}-${mm}-${dd}`);
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}

export function TreatmentsRemindersSection({
  activePetId,
  activePetName,
  events,
  medicationPlans,
  doseLogs,
  isCloudMode = false,
  canEdit = false,
  showPushSection = true,
  showCalendarSection = true,
  pushSubscription = null,
  pushPermission = 'default',
  pushSubscribing = false,
  pushStatusNotice = null,
  dueMedicationAlerts = [],
  nextScheduledDose = null,
  onSubscribeMedicationPush,
  onUpdateMedicationPushPrefs,
  onSendTestMedicationPush,
  onSnoozeMedicationDose,
  onCreateMedicationPlan,
  onUpdateMedicationPlanStatus,
  onToggleDoseTaken,
  ownerAdherenceLogs = [],
  onToggleOwnerAdherence,
  clinics = [],
  onContactClinic,
}: TreatmentsRemindersSectionProps) {
  const todayIso = getTodayLocalIso();
  const initialDate = new Date(`${todayIso}T12:00:00`);

  const [calYear, setCalYear] = useState(initialDate.getFullYear());
  const [calMonth, setCalMonth] = useState(initialDate.getMonth());
  const [selectedDay, setSelectedDay] = useState<string>(todayIso);
  const [categoryFilter, setCategoryFilter] = useState<'' | TreatmentReminderCategory>('');
  const [scopeAllPets, setScopeAllPets] = useState(false);

  // New prescribed medication plan form
  const [showPlanForm, setShowPlanForm] = useState(false);
  const [medName, setMedName] = useState('');
  const [dosage, setDosage] = useState('');
  const [timesPerDay, setTimesPerDay] = useState(2);
  const [dailyTimes, setDailyTimes] = useState<string[]>(() => defaultDailyTimesForFrequency(2));
  const [startDate, setStartDate] = useState(todayIso);
  const [durationDays, setDurationDays] = useState(7);
  const [prescribedBy, setPrescribedBy] = useState('');
  const [instructions, setInstructions] = useState('');
  const [savingPlan, setSavingPlan] = useState(false);
  const [savingPushPref, setSavingPushPref] = useState(false);
  const [sendingTestPush, setSendingTestPush] = useState(false);
  const [busyDoseKey, setBusyDoseKey] = useState<string | null>(null);
  const [contactingPlanId, setContactingPlanId] = useState<string | null>(null);
  const [notePlanId, setNotePlanId] = useState<string | null>(null);
  const [noteSlotIndex, setNoteSlotIndex] = useState<number>(0);
  const [noteText, setNoteText] = useState<string>('');
  const [savingNote, setSavingNote] = useState(false);
  const [feedback, setFeedback] = useState('');

  const scopedEvents = useMemo(() => {
    return events.filter((ev) => {
      if (!scopeAllPets && ev.petId !== activePetId) return false;
      if (categoryFilter && ev.category !== categoryFilter) return false;
      return true;
    });
  }, [events, scopeAllPets, activePetId, categoryFilter]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, UnifiedTreatmentEvent[]>();
    for (const ev of scopedEvents) {
      const list = map.get(ev.date) || [];
      list.push(ev);
      map.set(ev.date, list);
    }
    return map;
  }, [scopedEvents]);

  const calendarCells = useMemo(
    () => getMonthDaysGrid(calYear, calMonth),
    [calYear, calMonth]
  );

  const monthHeading = useMemo(() => {
    return new Intl.DateTimeFormat('es-CO', {
      month: 'long',
      year: 'numeric',
    }).format(new Date(calYear, calMonth, 1));
  }, [calYear, calMonth]);

  const selectedDayEvents = useMemo(
    () => eventsByDate.get(selectedDay) || [],
    [eventsByDate, selectedDay]
  );

  const upcomingAlerts = useMemo(() => {
    return scopedEvents
      .filter((ev) => ev.urgency !== 'completado')
      .slice(0, 12);
  }, [scopedEvents]);

  const scopedPlans = useMemo(
    () =>
      scopeAllPets
        ? medicationPlans
        : medicationPlans.filter((p) => p.petId === activePetId),
    [medicationPlans, scopeAllPets, activePetId]
  );

  const scopedDueAlerts = useMemo(
    () =>
      scopeAllPets
        ? dueMedicationAlerts
        : dueMedicationAlerts.filter((item) => item.petId === activePetId),
    [dueMedicationAlerts, scopeAllPets, activePetId]
  );

  const reminderCounts = useMemo(
    () => buildReminderOverviewCounts(scopedEvents),
    [scopedEvents]
  );

  const homeAdherence = useMemo(
    () => buildHomeAdherenceSummary(scopedPlans, ownerAdherenceLogs),
    [scopedPlans, ownerAdherenceLogs]
  );

  const planById = useMemo(() => {
    const map = new Map<string, MedicationPlan>();
    for (const p of medicationPlans) {
      map.set(p.id, p);
    }
    return map;
  }, [medicationPlans]);

  const isPushSubscribed = Boolean(pushSubscription?.enabled);
  const notifyMedDosesEnabled = pushSubscription?.notifyMedicationDoses ?? true;
  const medLeadMinutes = (pushSubscription?.medicationLeadMinutes ?? 0) as MedicationLeadMinutes;

  const handlePrevMonth = () => {
    if (calMonth === 0) {
      setCalYear((y) => y - 1);
      setCalMonth(11);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calMonth === 11) {
      setCalYear((y) => y + 1);
      setCalMonth(0);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  const handleFrequencyChange = (nextFreq: number) => {
    const safeFreq = Math.max(1, Math.min(4, nextFreq));
    setTimesPerDay(safeFreq);
    const defaults = defaultDailyTimesForFrequency(safeFreq);
    setDailyTimes((prev) =>
      defaults.map((def, idx) => (prev[idx] && /^\d{2}:\d{2}$/.test(prev[idx]) ? prev[idx] : def))
    );
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !onCreateMedicationPlan) return;
    if (!medName.trim() || !dosage.trim()) return;
    setSavingPlan(true);
    setFeedback('');
    const defaults = defaultDailyTimesForFrequency(timesPerDay);
    const cleanTimes = defaults.map((def, idx) =>
      dailyTimes[idx] && /^\d{2}:\d{2}$/.test(dailyTimes[idx]) ? dailyTimes[idx] : def
    );
    try {
      await onCreateMedicationPlan({
        petId: activePetId,
        petName: activePetName,
        medicationName: medName.trim().slice(0, FIELD_LIMITS.MED_NAME_MAX),
        dosage: dosage.trim().slice(0, FIELD_LIMITS.MED_DOSAGE_MAX),
        timesPerDay,
        dailyTimes: cleanTimes,
        startDate,
        durationDays,
        instructions: instructions.trim().slice(0, FIELD_LIMITS.MED_INSTRUCTIONS_MAX),
        prescribedBy: prescribedBy.trim().slice(0, 100),
      });
      setMedName('');
      setDosage('');
      setPrescribedBy('');
      setInstructions('');
      setDailyTimes(defaultDailyTimesForFrequency(timesPerDay));
      setShowPlanForm(false);
      setFeedback(`Tratamiento "${medName.trim()}" agregado para ${activePetName}.`);
    } catch {
      setFeedback('No se pudo guardar el tratamiento.');
    } finally {
      setSavingPlan(false);
    }
  };

  const handleToggleMedPush = async (enabled: boolean) => {
    if (!onUpdateMedicationPushPrefs) return;
    setSavingPushPref(true);
    try {
      await onUpdateMedicationPushPrefs(enabled, medLeadMinutes);
    } finally {
      setSavingPushPref(false);
    }
  };

  const handleChangeMedLead = async (nextLead: MedicationLeadMinutes) => {
    if (!onUpdateMedicationPushPrefs) return;
    setSavingPushPref(true);
    try {
      await onUpdateMedicationPushPrefs(notifyMedDosesEnabled, nextLead);
    } finally {
      setSavingPushPref(false);
    }
  };

  const handleTestMedPush = async () => {
    if (!onSendTestMedicationPush) return;
    setSendingTestPush(true);
    try {
      const targetDue = scopedDueAlerts[0];
      const targetPlan = scopedPlans.find((p) => p.status === 'activo') || scopedPlans[0];
      await onSendTestMedicationPush(
        targetDue
          ? {
              petName: targetDue.petName,
              medicationName: targetDue.medicationName,
              dosage: targetDue.dosage,
              scheduledTime: targetDue.scheduledTime,
            }
          : targetPlan
          ? {
              petName: targetPlan.petName,
              medicationName: targetPlan.medicationName,
              dosage: targetPlan.dosage,
              scheduledTime: targetPlan.dailyTimes[0] || '08:00',
            }
          : {
              petName: activePetName,
              medicationName: 'Amoxicilina veterinaria',
              dosage: '1 tableta',
              scheduledTime: '08:00',
            }
      );
    } finally {
      setSendingTestPush(false);
    }
  };

  return (
    <div className="care-stack">
      {/* 1. Prescribed Medications & Adherence Compliance */}
      <section className="card" aria-labelledby="medAdherenceTitle">
          <div className="bar">
          <div>
            <h2 id="medAdherenceTitle" tabIndex={-1}>
              <Pill size={18} aria-hidden="true" /> Tratamientos prescritos y cumplimiento
            </h2>
            <p className="muted completeness-meta">
              {canEdit
                ? `Prescribe tratamientos, registra dosis administradas y monitorea el cumplimiento real para ${scopeAllPets ? 'todas las mascotas' : activePetName}.`
                : `Visualiza los tratamientos prescritos y el seguimiento de cumplimiento para ${scopeAllPets ? 'todas tus mascotas' : activePetName}. Solo las clínicas veterinarias pueden prescribir o editar tratamientos y dosis.`}
            </p>
          </div>
          <div className="controls">
            <button
              type="button"
              className="pp-btn alt"
              onClick={() => setScopeAllPets((prev) => !prev)}
            >
              {scopeAllPets ? 'Ver solo mascota activa' : 'Ver todas las mascotas'}
            </button>
            {canEdit && onCreateMedicationPlan ? (
              <button
                type="button"
                className="pp-btn"
                onClick={() => setShowPlanForm((prev) => !prev)}
              >
                <Plus size={16} aria-hidden="true" />
                {showPlanForm ? 'Cerrar formulario' : 'Prescribir / añadir tratamiento'}
              </button>
            ) : (
              <span className="readonly-clinic-badge">
                Solo lectura · Gestión por clínica veterinaria
              </span>
            )}
          </div>
        </div>

        {/* Smart FCM Medication Dose Reminders Panel */}
        {showPushSection ? (
        <div className="care-smart-push-panel" role="region" aria-label="Recordatorios inteligentes de dosis">
          <div className="care-smart-push-header">
            <div>
              <strong className="care-smart-push-title">
                <Bell size={16} aria-hidden="true" /> Recordatorios inteligentes de medicamentos (FCM)
              </strong>
              <p className="muted care-smart-push-desc">
                {isCloudMode
                  ? isPushSubscribed
                    ? notifyMedDosesEnabled
                      ? `Notificaciones push activas vía ${
                          pushSubscription?.channel === 'fcm' ? 'Firebase Cloud Messaging' : 'Service Worker FCM'
                        }. Recibirás avisos automáticos al llegar la hora de cada dosis.`
                      : 'Las alertas push para dosis de medicamentos están pausadas.'
                    : 'Activa las notificaciones push para recibir un aviso automático cuando llegue la hora de administrar cada medicamento.'
                  : pushPermission === 'granted'
                  ? 'Modo local activo: puedes recibir avisos del navegador cuando llegue una dosis.'
                  : 'Activa los permisos del navegador para recibir alertas locales al llegar la hora de una dosis (o inicia sesión para FCM en la nube).'}
              </p>
            </div>
            <div className="care-smart-push-actions">
              {(!isCloudMode && pushPermission !== 'granted') || (isCloudMode && !isPushSubscribed) ? (
                <button
                  type="button"
                  className="pp-btn"
                  disabled={pushSubscribing || !onSubscribeMedicationPush}
                  onClick={() => void onSubscribeMedicationPush?.()}
                >
                  <BellRing size={15} aria-hidden="true" />
                  {pushSubscribing
                    ? 'Activando…'
                    : isCloudMode
                    ? 'Activar push FCM'
                    : 'Activar alertas locales'}
                </button>
              ) : null}

              <button
                type="button"
                className="pp-btn alt"
                disabled={sendingTestPush || !onSendTestMedicationPush}
                onClick={() => void handleTestMedPush()}
              >
                <Send size={14} aria-hidden="true" />
                {sendingTestPush ? 'Enviando…' : 'Probar alerta de dosis'}
              </button>
            </div>
          </div>

          {isCloudMode && onUpdateMedicationPushPrefs ? (
            <div className="care-smart-push-controls">
              <label className="care-push-toggle">
                <input
                  type="checkbox"
                  checked={notifyMedDosesEnabled}
                  disabled={savingPushPref}
                  onChange={(e) => void handleToggleMedPush(e.target.checked)}
                />
                <span>Notificar automáticamente al llegar la hora de cada toma</span>
              </label>
              <label className="care-push-lead-label">
                <span>Anticipación:</span>
                <select
                  className="pp-select care-push-lead-select"
                  aria-label="Anticipación del recordatorio de medicamento"
                  value={medLeadMinutes}
                  disabled={savingPushPref || !notifyMedDosesEnabled}
                  onChange={(e) =>
                    void handleChangeMedLead(Number(e.target.value) as MedicationLeadMinutes)
                  }
                >
                  {MEDICATION_LEAD_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}

          {pushStatusNotice ? (
            <p className="care-smart-push-notice" role="status">
              {pushStatusNotice}
            </p>
          ) : null}

          <NotificationPermissionGuide
            permission={pushPermission}
            variant="panel"
            subscribing={pushSubscribing}
            onRetrySubscribe={onSubscribeMedicationPush}
          />

          {scopedDueAlerts.length > 0 ? (
            <div className="care-due-dose-list" role="list" aria-label="Dosis pendientes por administrar ahora">
              {scopedDueAlerts.map((item) => {
                const plan = planById.get(item.planId);
                const key = item.doseKey;
                const isBusy = busyDoseKey === key;
                return (
                  <div key={item.alertKey} className={`care-due-dose-item urgency-${item.urgency}`} role="listitem">
                    <div className="care-due-dose-info">
                      <div className="care-due-dose-top">
                        <strong>
                          {item.petName} · {item.medicationName} ({item.dosage})
                        </strong>
                        <span className={`care-urgency-pill urgency-${item.urgency} tabular-nums`}>
                          {formatDueUrgencyBadge(item)}
                        </span>
                      </div>
                      <small className="muted tabular-nums">
                        Toma programada: {item.scheduledTime}
                        {item.instructions ? ` · ${item.instructions}` : ''}
                      </small>
                    </div>
                    <div className="controls">
                      {canEdit && onToggleDoseTaken && plan ? (
                        <button
                          type="button"
                          className="pp-btn"
                          disabled={isBusy}
                          onClick={async () => {
                            setBusyDoseKey(key);
                            try {
                              await onToggleDoseTaken({
                                plan,
                                doseDate: item.doseDate,
                                slotIndex: item.slotIndex,
                                scheduledTime: item.scheduledTime,
                                taken: true,
                              });
                            } finally {
                              setBusyDoseKey(null);
                            }
                          }}
                        >
                          <Check size={14} aria-hidden="true" />
                          {isBusy ? 'Registrando…' : 'Marcar tomada'}
                        </button>
                      ) : null}
                      {onSnoozeMedicationDose ? (
                        <button
                          type="button"
                          className="pp-btn alt"
                          onClick={() =>
                            onSnoozeMedicationDose(item.planId, item.doseDate, item.slotIndex)
                          }
                        >
                          <Clock size={14} aria-hidden="true" />
                          Posponer 15 min
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : nextScheduledDose && (scopeAllPets || nextScheduledDose.petId === activePetId) ? (
            <p className="care-next-dose-meta tabular-nums">
              <Clock size={14} aria-hidden="true" /> Próxima dosis programada:{' '}
              <strong>
                {nextScheduledDose.petName} · {nextScheduledDose.medicationName} (
                {nextScheduledDose.dosage})
              </strong>{' '}
              — {nextScheduledDose.isToday ? 'hoy' : 'mañana'} a las {nextScheduledDose.scheduledTime}{' '}
              ({formatDoseCountdownEs(nextScheduledDose.minutesUntil)}).
            </p>
          ) : null}
        </div>
        ) : null}

        {canEdit && showPlanForm && onCreateMedicationPlan ? (
          <form onSubmit={(e) => void handleCreatePlan(e)} className="care-plan-form">
            <div className="wizard-two-col">
              <label className="pp-label">
                Medicamento prescrito *
                <input
                  type="text"
                  className="pp-input"
                  required
                  maxLength={FIELD_LIMITS.MED_NAME_MAX}
                  placeholder="Ej. Amoxicilina + Ácido clavulánico 250 mg"
                  value={medName}
                  onChange={(e) => setMedName(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Dosis por toma *
                <input
                  type="text"
                  className="pp-input"
                  required
                  maxLength={FIELD_LIMITS.MED_DOSAGE_MAX}
                  placeholder="Ej. 1 tableta / 2.5 ml"
                  value={dosage}
                  onChange={(e) => setDosage(e.target.value)}
                />
              </label>
            </div>

            <div className="care-three-col">
              <label className="pp-label">
                Frecuencia diaria
                <select
                  className="pp-select"
                  value={timesPerDay}
                  onChange={(e) => handleFrequencyChange(Number(e.target.value))}
                >
                  <option value={1}>1 vez al día (cada 24 h)</option>
                  <option value={2}>2 veces al día (cada 12 h)</option>
                  <option value={3}>3 veces al día (cada 8 h)</option>
                  <option value={4}>4 veces al día (cada 6 h)</option>
                </select>
              </label>
              <label className="pp-label">
                Fecha de inicio
                <input
                  type="date"
                  className="pp-input"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Duración (días)
                <input
                  type="number"
                  className="pp-input"
                  min={1}
                  max={365}
                  required
                  value={durationDays}
                  onChange={(e) => setDurationDays(Math.max(1, Number(e.target.value) || 1))}
                />
              </label>
            </div>

            <div className="care-times-field">
              <span className="pp-label">Horarios diarios para recordatorio push</span>
              <div className="care-times-grid">
                {dailyTimes.map((timeVal, idx) => (
                  <label key={`slot_${idx}`} className="care-time-slot-label">
                    <span>Toma {idx + 1}</span>
                    <input
                      type="time"
                      className="pp-input tabular-nums"
                      required
                      value={timeVal}
                      onChange={(e) => {
                        const nextVal = e.target.value;
                        setDailyTimes((prev) =>
                          prev.map((t, tIdx) => (tIdx === idx ? nextVal : t))
                        );
                      }}
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="wizard-two-col">
              <label className="pp-label">
                Veterinaria / profesional que prescribe (opcional)
                <input
                  type="text"
                  className="pp-input"
                  maxLength={100}
                  placeholder="Ej. Dra. Camila Restrepo"
                  value={prescribedBy}
                  onChange={(e) => setPrescribedBy(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Indicaciones (opcional)
                <input
                  type="text"
                  className="pp-input"
                  maxLength={FIELD_LIMITS.MED_INSTRUCTIONS_MAX}
                  placeholder="Ej. Dar después del alimento"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                />
              </label>
            </div>

            <div className="controls">
              <button type="submit" className="pp-btn" disabled={savingPlan}>
                {savingPlan ? 'Guardando…' : `Guardar tratamiento para ${activePetName}`}
              </button>
            </div>
          </form>
        ) : null}

        {feedback ? (
          <p className="quick-summary-status" role="status">
            {feedback}
          </p>
        ) : null}

        {showCalendarSection || !canEdit ? (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 py-3 border-y border-slate-200/80 dark:border-slate-800 mb-4">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Medicamentos</div>
              <div className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {reminderCounts.medicamentos}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Vacunas</div>
              <div className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {reminderCounts.vacunas}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Citas</div>
              <div className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {reminderCounts.citas}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Controles</div>
              <div className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {reminderCounts.controles}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Adherencia en casa</div>
              <div className="text-lg font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                {homeAdherence.compliancePct !== null ? `${homeAdherence.compliancePct}%` : '—'}
              </div>
            </div>
          </div>
        ) : null}

        {scopedPlans.length === 0 ? (
          <p className="muted">
            {canEdit
              ? `No hay tratamientos farmacológicos activos registrados para ${activePetName}. Añade uno arriba para llevar control diario de dosis y adherencia.`
              : `No hay tratamientos farmacológicos activos registrados para ${activePetName}. Cuando tu clínica veterinaria prescriba un tratamiento aparecerá aquí.`}
          </p>
        ) : (
          <div className="care-plans-grid">
            {scopedPlans.map((plan) => {
              const summary = computeMedicationCompliance(plan, doseLogs, todayIso);
              const firstPendingDose = summary.todaySlots.find(slot => !slot.taken)?.slotIndex;
              const firstPendingOwnerDose = summary.todaySlots.find(slot => !ownerAdherenceLogs.some(log =>
                log.planId === plan.id && log.doseDate === todayIso && log.slotIndex === slot.slotIndex &&
                (log.takenByOwnerReport || log.adherenceStatus === 'omitida')
              ))?.slotIndex;
              return (
                <article key={plan.id} className="care-plan-card">
                  <div className="care-plan-head">
                    <div>
                      <strong>
                        {plan.medicationName} · {plan.dosage}
                      </strong>
                      <p className="care-plan-meta tabular-nums">
                        {plan.petName} · {plan.timesPerDay}{' '}
                        {plan.timesPerDay === 1 ? 'toma al día' : 'tomas al día'} (
                        {plan.dailyTimes.join(', ')}) · Del {formatClinicalDate(plan.startDate)} al{' '}
                        {formatClinicalDate(summary.endDateIso)}
                      </p>
                      {plan.prescribedBy ? (
                        <p className="care-plan-meta">Prescrito por: {plan.prescribedBy}</p>
                      ) : null}
                      {plan.instructions ? (
                        <p className="visit-notes">{plan.instructions}</p>
                      ) : null}
                    </div>
                    <span className={`care-status-tag status-${plan.status}`}>
                      {plan.status === 'activo'
                        ? 'En curso'
                        : plan.status === 'completado'
                        ? 'Completado'
                        : 'Pausado'}
                    </span>
                  </div>

                  {/* Compliance Progress Bar */}
                  <div className="care-adherence-box">
                    <div className="care-adherence-row">
                      <span>Cumplimiento hasta hoy</span>
                      <strong className="tabular-nums">
                        {summary.adherencePct}% ({summary.takenToDate} de{' '}
                        {summary.expectedToDate > 0
                          ? summary.expectedToDate
                          : summary.scheduledTotal}{' '}
                        dosis)
                      </strong>
                    </div>
                    <div
                      className="completeness-track"
                      role="progressbar"
                      aria-valuenow={summary.adherencePct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`Cumplimiento de ${plan.medicationName}`}
                    >
                      <div
                        className="completeness-fill"
                        style={{ width: `${summary.adherencePct}%` }}
                      />
                    </div>
                  </div>

                  {/* Today's Dose Check-ins (Interactive for clinics, read-only status badges for owners) */}
                  {plan.status === 'activo' ? (
                    <div className="care-today-doses">
                      <span className="care-slots-label">Tomas de hoy ({todayIso}):</span>
                      <div className="controls">
                        {summary.todaySlots.map((slot) => {
                          const key = `${plan.id}_${todayIso}_${slot.slotIndex}`;
                          const isBusy = busyDoseKey === key;
                          if (!canEdit || !onToggleDoseTaken) {
                            return (
                              <span
                                key={key}
                                className={`care-dose-readonly-pill tabular-nums ${
                                  slot.taken ? 'is-taken' : 'is-pending'
                                }`}
                              >
                                {slot.taken ? (
                                  <>
                                    <CheckCircle2 size={14} aria-hidden="true" />
                                    {slot.scheduledTime} · Tomada
                                  </>
                                ) : (
                                  <>
                                    <Clock size={14} aria-hidden="true" />
                                    {slot.scheduledTime} · Pendiente
                                  </>
                                )}
                              </span>
                            );
                          }
                          return (
                            <button
                              key={key}
                              type="button"
                              disabled={isBusy}
                              onClick={async () => {
                                setBusyDoseKey(key);
                                try {
                                  await onToggleDoseTaken({
                                    plan,
                                    doseDate: todayIso,
                                    slotIndex: slot.slotIndex,
                                    scheduledTime: slot.scheduledTime,
                                    taken: !slot.taken,
                                  });
                                } finally {
                                  setBusyDoseKey(null);
                                }
                              }}
                              className={`pp-btn ${!slot.taken && slot.slotIndex === firstPendingDose ? '' : 'alt'} tabular-nums`}
                            >
                              {slot.taken ? (
                                <>
                                  <CheckCircle2 size={15} aria-hidden="true" />
                                  Dosis {slot.scheduledTime} tomada
                                </>
                              ) : (
                                <>
                                  <Check size={15} aria-hidden="true" />
                                  Marcar dosis {slot.scheduledTime}
                                </>
                              )}
                            </button>
                          );
                        })}

                        {canEdit && onUpdateMedicationPlanStatus ? (
                          <button
                            type="button"
                            className="pp-btn alt"
                            onClick={() =>
                              void onUpdateMedicationPlanStatus(plan, 'completado')
                            }
                          >
                            Finalizar tratamiento
                          </button>
                        ) : null}
                      </div>

                      {!canEdit && onToggleOwnerAdherence ? (
                        <div className="zh-owner-adherence-box">
                          <span className="care-slots-label">
                            Mi seguimiento en casa (tutor · separado de la bitácora clínica):
                          </span>
                          <div className="controls">
                            {summary.todaySlots.map((slot) => {
                              const ownerKey = `owner_${plan.id}_${todayIso}_${slot.slotIndex}`;
                              const ownerLog = ownerAdherenceLogs.find(
                                (l) =>
                                  l.planId === plan.id &&
                                  l.doseDate === todayIso &&
                                  l.slotIndex === slot.slotIndex
                              );
                              const ownerTaken = Boolean(ownerLog?.takenByOwnerReport);
                              const ownerOmitted =
                                !ownerTaken && ownerLog?.adherenceStatus === 'omitida';
                              const isBusy = busyDoseKey === ownerKey;
                              return (
                                <span key={ownerKey} className="controls">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    className={`pp-btn ${!ownerTaken && !ownerOmitted && slot.slotIndex === firstPendingOwnerDose ? '' : 'alt'} tabular-nums`}
                                    onClick={async () => {
                                      setBusyDoseKey(ownerKey);
                                      try {
                                        await onToggleOwnerAdherence({
                                          plan,
                                          doseDate: todayIso,
                                          slotIndex: slot.slotIndex,
                                          scheduledTime: slot.scheduledTime,
                                          taken: !ownerTaken,
                                          adherenceStatus: !ownerTaken ? 'tomada' : undefined,
                                        });
                                      } finally {
                                        setBusyDoseKey(null);
                                      }
                                    }}
                                  >
                                    {ownerTaken ? (
                                      <>
                                        <CheckCircle2 size={14} aria-hidden="true" />
                                        Tutor: {slot.scheduledTime} administrada
                                      </>
                                    ) : (
                                      <>
                                        <Check size={14} aria-hidden="true" />
                                        Marcar en casa ({slot.scheduledTime})
                                      </>
                                    )}
                                  </button>
                                  {!ownerTaken ? (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      className={`pp-btn alt tabular-nums`}
                                      onClick={async () => {
                                        setBusyDoseKey(ownerKey);
                                        try {
                                          await onToggleOwnerAdherence({
                                            plan,
                                            doseDate: todayIso,
                                            slotIndex: slot.slotIndex,
                                            scheduledTime: slot.scheduledTime,
                                            taken: false,
                                            adherenceStatus: ownerOmitted ? undefined : 'omitida',
                                            notes: ownerOmitted ? '' : 'Marcada como omitida por tutor en casa',
                                          });
                                        } finally {
                                          setBusyDoseKey(null);
                                        }
                                      }}
                                    >
                                      {ownerOmitted ? 'Omitida (tutor)' : `Omitir ${slot.scheduledTime}`}
                                    </button>
                                  ) : null}
                                </span>
                              );
                            })}
                          </div>

                          {/* Inline owner observation reporter (visible to the clinic in read-only mode) */}
                          <div className="mt-3 pt-2.5 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs text-slate-600 dark:text-slate-300">
                                Comparte reacciones, dificultad para administrar o mejoría directamente con la clínica.
                              </span>
                              <button
                                type="button"
                                className="pp-btn alt"
                                onClick={() => {
                                  if (notePlanId === plan.id) {
                                    setNotePlanId(null);
                                  } else {
                                    const defaultSlot = firstPendingOwnerDose ?? summary.todaySlots[0]?.slotIndex ?? 0;
                                    const existing = ownerAdherenceLogs.find(
                                      (l) =>
                                        l.planId === plan.id &&
                                        l.doseDate === todayIso &&
                                        l.slotIndex === defaultSlot
                                    );
                                    setNotePlanId(plan.id);
                                    setNoteSlotIndex(defaultSlot);
                                    setNoteText(
                                      existing?.notes && existing.notes !== 'Marcada como omitida por tutor en casa'
                                        ? existing.notes
                                        : ''
                                    );
                                  }
                                }}
                              >
                                {notePlanId === plan.id ? 'Cerrar novedad' : 'Reportar novedad'}
                              </button>
                            </div>

                            {notePlanId === plan.id ? (
                              <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 p-3 space-y-2.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {OWNER_DOSE_OBSERVATION_PRESETS.map((preset) => (
                                    <button
                                      key={preset}
                                      type="button"
                                      onClick={() =>
                                        setNoteText((prev) =>
                                          prev.trim()
                                            ? prev.includes(preset)
                                              ? prev
                                              : `${prev.trim()} · ${preset}`.slice(0, 200)
                                            : preset
                                        )
                                      }
                                      className="px-2.5 py-1 rounded-md text-[11px] font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-[#520077]/50 transition-colors cursor-pointer"
                                    >
                                      {preset}
                                    </button>
                                  ))}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-2">
                                  <select
                                    className="pp-select"
                                    aria-label="Seleccionar toma del día"
                                    value={noteSlotIndex}
                                    onChange={(e) => setNoteSlotIndex(Number(e.target.value))}
                                  >
                                    {summary.todaySlots.map((slot) => (
                                      <option key={slot.slotIndex} value={slot.slotIndex}>
                                        Toma {slot.scheduledTime}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="text"
                                    className="pp-input"
                                    maxLength={200}
                                    placeholder="Describe la observación para la clínica (máx. 200 caracteres)…"
                                    value={noteText}
                                    onChange={(e) => setNoteText(e.target.value)}
                                  />
                                </div>

                                <div className="flex flex-wrap items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    className="pp-btn"
                                    disabled={savingNote || !noteText.trim()}
                                    onClick={async () => {
                                      const slot =
                                        summary.todaySlots.find((s) => s.slotIndex === noteSlotIndex) ||
                                        summary.todaySlots[0];
                                      if (!slot) return;
                                      const existing = ownerAdherenceLogs.find(
                                        (l) =>
                                          l.planId === plan.id &&
                                          l.doseDate === todayIso &&
                                          l.slotIndex === slot.slotIndex
                                      );
                                      setSavingNote(true);
                                      setFeedback('');
                                      try {
                                        await onToggleOwnerAdherence({
                                          plan,
                                          doseDate: todayIso,
                                          slotIndex: slot.slotIndex,
                                          scheduledTime: slot.scheduledTime,
                                          taken: Boolean(existing?.takenByOwnerReport),
                                          adherenceStatus:
                                            existing?.adherenceStatus ||
                                            (existing?.takenByOwnerReport ? 'tomada' : undefined),
                                          notes: noteText.trim().slice(0, 200),
                                        });
                                        setNotePlanId(null);
                                        setNoteText('');
                                        setFeedback('Novedad guardada y visible para la clínica veterinaria.');
                                      } catch (err) {
                                        setFeedback(
                                          err instanceof Error
                                            ? err.message
                                            : 'No se pudo guardar la novedad.'
                                        );
                                      } finally {
                                        setSavingNote(false);
                                      }
                                    }}
                                  >
                                    <Send size={14} aria-hidden="true" />
                                    {savingNote ? 'Guardando…' : 'Compartir con clínica'}
                                  </button>
                                </div>
                              </div>
                            ) : null}

                            {(() => {
                              const planNotes = homeAdherence.recentNotes
                                .filter((n) => n.planId === plan.id)
                                .slice(0, 3);
                              if (planNotes.length === 0) return null;
                              return (
                                <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                                  {planNotes.map((n) => (
                                    <li key={n.id} className="flex flex-wrap items-center gap-1.5 tabular-nums">
                                      {n.isAlert ? (
                                        <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-300">
                                          <AlertTriangle size={12} aria-hidden="true" />
                                          Atención
                                        </span>
                                      ) : null}
                                      <span>
                                        {n.doseDate} {n.scheduledTime}: {n.note}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              );
                            })()}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                  {/* Plan Actions: Contact Assigned Clinic */}
                  {onContactClinic ? (
                    <div className="care-plan-contact-row">
                      {(() => {
                        const resolved = resolveClinicForMedicationPlan(plan, clinics);
                        const isContacting = contactingPlanId === plan.id;
                        return (
                          <>
                            <span className="muted care-plan-clinic-hint">
                              {resolved.clinic
                                ? `Clínica asignada: ${resolved.clinic.name}`
                                : 'Coordina dudas de dosis o efectos con tu clínica'}
                            </span>
                            <button
                              type="button"
                              className="pp-btn alt"
                              disabled={isContacting}
                              onClick={async () => {
                                setContactingPlanId(plan.id);
                                setFeedback('');
                                try {
                                  await onContactClinic(plan);
                                } catch (err) {
                                  setFeedback(
                                    err instanceof Error
                                      ? err.message
                                      : 'No fue posible abrir el chat con la clínica.'
                                  );
                                } finally {
                                  setContactingPlanId(null);
                                }
                              }}
                            >
                              <MessageSquare size={15} aria-hidden="true" />
                              <span>{isContacting ? 'Abriendo chat…' : 'Contactar clínica'}</span>
                            </button>
                          </>
                        );
                      })()}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Unified Monthly Calendar & Actionable Reminders */}
      {showCalendarSection ? (
      <section className="card" aria-labelledby="unifiedCalendarTitle">
        <div className="bar">
          <div>
            <h2 id="unifiedCalendarTitle">
              <CalendarDays size={18} aria-hidden="true" /> Calendario de cuidados y alertas
            </h2>
            <p className="muted completeness-meta">
              Vacunas, medicamentos, controles, desparasitación y citas en una sola vista.
            </p>
          </div>
          <div className="controls">
            <button
              type="button"
              className="pp-btn alt"
              aria-label="Mes anterior"
              onClick={handlePrevMonth}
            >
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <strong className="care-cal-month">{monthHeading}</strong>
            <button
              type="button"
              className="pp-btn alt"
              aria-label="Mes siguiente"
              onClick={handleNextMonth}
            >
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="care-filter-strip" role="group" aria-label="Filtrar recordatorios por tipo">
          <button
            type="button"
            className={`pp-btn ${categoryFilter === '' ? '' : 'alt'}`}
            onClick={() => setCategoryFilter('')}
          >
            Todos ({events.filter((e) => scopeAllPets || e.petId === activePetId).length})
          </button>
          {(['vacuna', 'medicamento', 'control', 'desparasitacion', 'cita'] as const).map(
            (cat) => (
              <button
                key={cat}
                type="button"
                className={`pp-btn ${categoryFilter === cat ? '' : 'alt'}`}
                onClick={() => setCategoryFilter(cat)}
              >
                {REMINDER_CATEGORY_META[cat].label}
              </button>
            )
          )}
        </div>

        <div className="care-calendar-layout">
          {/* Calendar Month Grid */}
          <div className="care-calendar-grid-wrap">
            <div className="care-calendar-weekdays" aria-hidden="true">
              {WEEKDAY_LABELS.map((wd) => (
                <span key={wd}>{wd}</span>
              ))}
            </div>
            <div className="care-calendar-grid" role="grid" aria-label={`Calendario ${monthHeading}`}>
              {calendarCells.map((cellDate, idx) => {
                if (!cellDate) {
                  return <div key={`empty_${idx}`} className="care-cal-cell empty" />;
                }
                const dayNum = Number(cellDate.slice(8, 10));
                const dayEvents = eventsByDate.get(cellDate) || [];
                const isToday = cellDate === todayIso;
                const isSelected = cellDate === selectedDay;
                const uniqueCats = Array.from(new Set(dayEvents.map((e) => e.category))).slice(0, 3);

                return (
                  <button
                    key={cellDate}
                    type="button"
                    onClick={() => setSelectedDay(cellDate)}
                    aria-label={`${cellDate}: ${dayEvents.length} recordatorios`}
                    aria-pressed={isSelected}
                    className={`care-cal-cell ${isToday ? 'today' : ''} ${
                      isSelected ? 'selected' : ''
                    } ${dayEvents.length > 0 ? 'has-events' : ''}`}
                  >
                    <span className="care-cal-day-num tabular-nums">{dayNum}</span>
                    {uniqueCats.length > 0 ? (
                      <span className="care-cal-tags">
                        {uniqueCats.map((cat) => (
                          <span key={cat} className={`care-cal-mini-tag cat-${cat}`}>
                            {REMINDER_CATEGORY_META[cat].shortTag}
                          </span>
                        ))}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Day & Upcoming Alerts */}
          <div className="care-day-panel">
            <h3 className="care-subheading tabular-nums">
              Agenda del {selectedDay === todayIso ? `hoy (${selectedDay})` : selectedDay}
            </h3>
            {selectedDayEvents.length === 0 ? (
              <p className="muted">No hay recordatorios ni tomas programadas para este día.</p>
            ) : (
              <div className="care-events-list">
                {selectedDayEvents.map((ev) => (
                  <article key={ev.id} className="care-event-item">
                    <div className="care-event-top">
                      <span className={`care-cal-mini-tag cat-${ev.category}`}>
                        {REMINDER_CATEGORY_META[ev.category].label}
                      </span>
                      <span className={`care-urgency-tag urgency-${ev.urgency}`}>
                        {URGENCY_LABELS[ev.urgency]}
                      </span>
                    </div>
                    <strong>
                      {ev.petName} · {ev.title}
                    </strong>
                    <small className="muted">
                      {ev.subtitle} · {ev.statusLabel}
                    </small>
                  </article>
                ))}
              </div>
            )}

            <h3 className="care-subheading care-upcoming-title">
              <BellRing size={15} aria-hidden="true" /> Próximas alertas y vencimientos
            </h3>
            {upcomingAlerts.length === 0 ? (
              <p className="muted">Todo al día, sin alertas pendientes.</p>
            ) : (
              <div className="care-events-list">
                {upcomingAlerts.slice(0, 6).map((ev) => (
                  <article key={`up_${ev.id}`} className="care-event-item compact">
                    <div className="care-event-top">
                      <span className="tabular-nums">
                        <strong>{formatClinicalDate(ev.date)}</strong> {ev.time ? `· ${ev.time}` : ''}
                      </span>
                      <span className={`care-urgency-tag urgency-${ev.urgency}`}>
                        {URGENCY_LABELS[ev.urgency]}
                      </span>
                    </div>
                    <span>
                      {REMINDER_CATEGORY_META[ev.category].shortTag} · {ev.petName}: {ev.title}
                    </span>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
      ) : null}
    </div>
  );
}
