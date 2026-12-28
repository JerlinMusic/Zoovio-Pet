import React, { useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Calendar,
  Check,
  FileCheck2,
  Pill,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useAccessibleModal } from '../hooks/useAccessibleModal';
import { getBrowserPermissionStatus, getFcmConfigurationStatus } from '../lib/fcm';
import { formatDateEs } from '../lib/files';
import { NotificationPermissionGuide } from './NotificationPermissionGuide';
import {
  formatDueUrgencyBadge,
  MEDICATION_LEAD_OPTIONS,
  type DueMedicationAlertItem,
  type MedicationLeadMinutes,
} from '../lib/medicationReminders';
import { REMINDER_LEAD_OPTIONS, type ReminderLeadMinutes } from '../lib/reminders';
import {
  formatVaccineCountdownEs,
  VACCINE_LEAD_OPTIONS,
  type NextDayAppointmentAlertItem,
  type UpcomingVaccineAlertItem,
  type VaccineLeadDays,
} from '../lib/vaccineAlerts';
import { SmartAlertInbox } from './SmartAlertInbox';
import { PendingTasksPanel } from './PendingTasksPanel';
import { combineAlertFeed, groupPushAlerts, type ReadReceipts } from '../lib/smartExperience';
import type { ContextAlert } from '../lib/contextAlerts';
import type { PushAlert, PushSubscriptionRecord } from '../types/zoovioPet';

interface PushAlertsModalProps {
  isOpen: boolean;
  contextAlerts?: ContextAlert[];
  receipts?: ReadReceipts;
  onMarkContext?: (alerts: ContextAlert[]) => void;
  contextEnabled?: boolean;
  onContextEnabledChange?: (enabled: boolean) => void;
  onContextAlert?: (alert: ContextAlert) => void;
  profile?: 'owner' | 'vet';
  demo?: boolean;
  demoPreferences?: React.ReactNode;
  onClose: () => void;
  subscription: PushSubscriptionRecord | null;
  alerts: PushAlert[];
  upcomingVaccineAlerts: UpcomingVaccineAlertItem[];
  tomorrowAppointmentAlerts: NextDayAppointmentAlertItem[];
  dueMedicationAlerts?: DueMedicationAlertItem[];
  unreadCount: number;
  subscribing: boolean;
  savingPreferences?: boolean;
  statusNotice: string | null;
  samplePetName?: string;
  onSubscribe: () => Promise<void>;
  onUnsubscribe: () => Promise<void>;
  onUpdatePreferences: (prefs: {
    enabled: boolean;
    notifyUpcomingAppointments: boolean;
    appointmentLeadMinutes: ReminderLeadMinutes;
    notifyConfirmedExams: boolean;
    notifyUpcomingVaccines: boolean;
    vaccineLeadDays: VaccineLeadDays;
    notifyMedicationDoses: boolean;
    medicationLeadMinutes: MedicationLeadMinutes;
  }) => Promise<void>;
  onSendTestAlert: (
    kind: 'cita_proxima' | 'examen_confirmado' | 'vacuna_proxima' | 'medicamento_dosis',
    petName?: string
  ) => Promise<void>;
  onMarkRead: (alertId: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onDeleteAlert: (alertId: string) => Promise<void>;
  onOpenAlertTarget: (alert: Pick<PushAlert, 'alertType' | 'petId'>) => void;
}

const ALERT_TYPE_LABEL: Record<PushAlert['alertType'], string> = {
  cita_proxima: 'Cita cercana / mañana',
  examen_confirmado: 'Examen confirmado',
  vacuna_proxima: 'Vacuna próxima',
  medicamento_dosis: 'Dosis de medicamento',
  prueba: 'Prueba FCM',
};

function formatAlertTime(alert: PushAlert): string {
  const ts = alert.createdAt?.toDate?.();
  if (!ts) return 'Ahora';
  return new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(ts);
}

type AlertInboxFilter = 'all' | 'unread' | 'vaccines_meds' | 'appointments';

export function PushAlertsModal({
  isOpen,
  contextAlerts = [], receipts = {}, onMarkContext = () => {}, contextEnabled = true, onContextEnabledChange, onContextAlert, profile = 'owner', demo = false, demoPreferences,
  onClose,
  subscription,
  alerts,
  upcomingVaccineAlerts,
  tomorrowAppointmentAlerts,
  dueMedicationAlerts = [],
  unreadCount,
  subscribing,
  savingPreferences = false,
  statusNotice,
  samplePetName,
  onSubscribe,
  onUnsubscribe,
  onUpdatePreferences,
  onSendTestAlert,
  onMarkRead,
  onMarkAllRead,
  onDeleteAlert,
  onOpenAlertTarget,
}: PushAlertsModalProps) {
  const [inboxFilter, setInboxFilter] = useState<AlertInboxFilter>('all');
  const [petFilter,setPetFilter]=useState('all');
  const [periodFilter,setPeriodFilter]=useState('all');
  const modalPanelRef = useRef<HTMLDivElement | null>(null);
  useAccessibleModal(isOpen, modalPanelRef, onClose);

  const filteredAlerts = useMemo(() => {
    const cutoff = periodFilter==='today' ? new Date(new Date().setHours(0,0,0,0)).getTime() : periodFilter==='week' ? Date.now()-7*86400000 : 0;
    const unique=groupPushAlerts(alerts);
    return unique.filter((alert) => {
      if(petFilter!=='all'&&alert.petId!==petFilter)return false;
      if(cutoff&&(alert.createdAt?.toMillis?.()||0)<cutoff)return false;
      if (inboxFilter === 'unread') return !alert.read;
      if (inboxFilter === 'vaccines_meds') {
        return alert.alertType === 'vacuna_proxima' || alert.alertType === 'medicamento_dosis';
      }
      if (inboxFilter === 'appointments') {
        return alert.alertType === 'cita_proxima' || alert.alertType === 'examen_confirmado';
      }
      return true;
    });
  }, [alerts, inboxFilter, petFilter, periodFilter]);

  const combinedFeed = useMemo(()=>combineAlertFeed(contextAlerts,alerts),[contextAlerts,alerts]);
  const markFeed = (items:ContextAlert[])=>{onMarkContext(items);for(const id of new Set(items.flatMap(a=>a.pushIds||[])))void onMarkRead(id);};
  if (!isOpen) return null;

  const isEnabled = Boolean(subscription?.enabled);
  const permission = getBrowserPermissionStatus();
  const fcmStatus = getFcmConfigurationStatus();
  const notifyAppointments = subscription?.notifyUpcomingAppointments ?? true;
  const leadMinutes = (subscription?.appointmentLeadMinutes ?? 1440) as ReminderLeadMinutes;
  const notifyExams = subscription?.notifyConfirmedExams ?? true;
  const notifyVaccines = subscription?.notifyUpcomingVaccines ?? true;
  const vaccineLeadDays = (subscription?.vaccineLeadDays ?? 7) as VaccineLeadDays;
  const notifyMedicationDoses = subscription?.notifyMedicationDoses ?? true;
  const medicationLeadMinutes = (subscription?.medicationLeadMinutes ?? 0) as MedicationLeadMinutes;

  return (
    <div
      className="zds-backdrop znative-alert-backdrop fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={modalPanelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="push-modal-title"
        className="zsig-modal-surface bg-white dark:bg-[#13211b] border border-slate-200 dark:border-[#273e34] rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden text-slate-900 dark:text-[#e8f1ec] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-[#22372e]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-[#1a2c24] text-teal-700 dark:text-[#73cfa7] flex items-center justify-center shrink-0">
              <BellRing className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="push-modal-title" className="text-base sm:text-lg font-semibold text-slate-900 dark:text-[#e8f1ec]">
                Centro de notificaciones
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#a6bfb2] truncate">
                Mensajes, citas y alertas de tu perfil
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel de notificaciones"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 dark:text-[#a6bfb2] hover:bg-slate-100 dark:hover:bg-[#1e352c] focus-visible:outline-2 focus-visible:outline-[#247252]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-5">
          <PendingTasksPanel
            profile={profile}
            contextAlerts={contextAlerts}
            receipts={receipts}
            upcomingVaccineAlerts={upcomingVaccineAlerts}
            tomorrowAppointmentAlerts={tomorrowAppointmentAlerts}
            dueMedicationAlerts={dueMedicationAlerts}
            onOpenTask={(task) => {
              if (task.contextAlert) {
                markFeed([task.contextAlert]);
                if (task.contextAlert.pushType) {
                  onOpenAlertTarget({ alertType: task.contextAlert.pushType, petId: task.contextAlert.petId || '' });
                } else {
                  onContextAlert?.(task.contextAlert);
                }
                return;
              }
              if (task.targetAlertType) {
                onOpenAlertTarget({ alertType: task.targetAlertType, petId: task.petId || '' });
              }
            }}
          />
          <SmartAlertInbox key={profile} alerts={combinedFeed} receipts={receipts} onMark={markFeed} onOpen={a=>a.pushType?onOpenAlertTarget({alertType:a.pushType,petId:a.petId||''}):onContextAlert?.(a)} profile={profile} enabled={contextEnabled} onEnabledChange={onContextEnabledChange}/>
          {demo && demoPreferences}
          {!demo && <>
          <details className="zse-disclosure" open><summary>Preferencias de notificaciones y recordatorios automáticos</summary><div className="zse-disclosure-content">
          {/* Subscription Status Card */}
          <section className="rounded-2xl border border-slate-200 dark:border-[#273e34] bg-slate-50 dark:bg-[#1a2c24] p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#a6bfb2]">
                  <span
                    className={`font-semibold ${
                      isEnabled
                        ? 'text-emerald-700 dark:text-[#73cfa7]'
                        : 'text-slate-700 dark:text-[#e8f1ec]'
                    }`}
                  >
                    {isEnabled
                      ? subscription?.channel === 'fcm'
                        ? 'Notificaciones push activas'
                        : 'Alertas del navegador activas'
                      : 'Alertas sin activar'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{subscription?.deviceLabel || 'Este navegador'}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Permiso:{' '}
                    {permission === 'granted'
                      ? 'Concedido'
                      : permission === 'denied'
                      ? 'Bloqueado'
                      : permission === 'unsupported'
                      ? 'No compatible'
                      : 'Pendiente'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Canal:{' '}
                    {subscription?.channel === 'fcm'
                      ? 'Push FCM'
                      : fcmStatus.vapidConfigured
                      ? 'Listo para Push'
                      : 'Service Worker local'}
                  </span>
                </div>
                {subscription?.fcmToken ? (
                  <p className="text-xs text-slate-500 dark:text-[#a6bfb2] truncate">
                    Dispositivo registrado para recibir avisos automáticos.
                  </p>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-[#a6bfb2]">
                    Puedes ajustar tus horarios de citas y medicamentos abajo; se guardarán en tu cuenta incluso antes de activar el permiso del navegador.
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isEnabled ? (
                  <button
                    type="button"
                    disabled={subscribing}
                    onClick={() => void onUnsubscribe()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-[#365246] bg-white dark:bg-[#13211b] text-xs font-medium text-slate-700 dark:text-[#e8f1ec] hover:bg-slate-100 dark:hover:bg-[#1e352c] disabled:opacity-60 whitespace-nowrap"
                  >
                    <BellOff className="w-3.5 h-3.5" />
                    Pausar suscripción
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={subscribing}
                    onClick={() => void onSubscribe()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-teal-700 dark:bg-[#2d7358] text-white text-xs font-semibold hover:bg-teal-800 dark:hover:bg-[#368667] disabled:opacity-60 whitespace-nowrap"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    {subscribing ? 'Suscribiendo...' : 'Activar alertas push'}
                  </button>
                )}
              </div>
            </div>

            {statusNotice ? (
              <div
                className="rounded-xl border border-teal-700/20 dark:border-[#365246] bg-white dark:bg-[#13211b] px-3.5 py-2.5 text-xs text-slate-700 dark:text-[#e8f1ec] flex items-start gap-2"
                role="status"
                aria-live="polite"
              >
                <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-[#73cfa7] shrink-0 mt-0.5" />
                <span>{statusNotice}</span>
              </div>
            ) : null}

            <NotificationPermissionGuide
              permission={permission}
              variant="modal"
              subscribing={subscribing}
              onRetrySubscribe={onSubscribe}
            />
          </section>

          {/* Live Tomorrow Appointments Detected */}
          {tomorrowAppointmentAlerts.length > 0 ? (
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#a6bfb2] tabular-nums">
                Citas programadas para mañana ({tomorrowAppointmentAlerts.length})
              </h3>
              <div className="rounded-2xl border border-teal-200 dark:border-[#2d5e4d] bg-teal-50/70 dark:bg-[#173329] divide-y divide-teal-200/70 dark:divide-[#274b3e]">
                {tomorrowAppointmentAlerts.map((item) => (
                  <div
                    key={item.alertKey}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-semibold text-slate-900 dark:text-[#e8f1ec] truncate">
                        {item.petName} · {item.reason}
                      </p>
                      <p className="text-xs text-slate-700 dark:text-[#c7dfd2] tabular-nums">
                        Mañana {formatDateEs(item.requestedDate)} a las {item.requestedTime} · {item.clinicName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenAlertTarget({ alertType: 'cita_proxima', petId: item.petId })
                      }
                      className="text-xs font-semibold text-teal-800 dark:text-[#73cfa7] hover:underline whitespace-nowrap shrink-0 self-start sm:self-center"
                    >
                      Ver en Reservas
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {/* Live Due Medication Doses Detected */}
          {dueMedicationAlerts.length > 0 ? (
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#a6bfb2] tabular-nums">
                Dosis de medicamentos por administrar ({dueMedicationAlerts.length})
              </h3>
              <div className="rounded-2xl border border-emerald-200 dark:border-[#2d5e4d] bg-emerald-50/70 dark:bg-[#153126] divide-y divide-emerald-200/70 dark:divide-[#274b3e]">
                {dueMedicationAlerts.map((item) => (
                  <div
                    key={item.alertKey}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-semibold text-slate-900 dark:text-[#e8f1ec] truncate">
                        {item.petName} · {item.medicationName} ({item.dosage})
                      </p>
                      <p className="text-xs text-slate-700 dark:text-[#c7dfd2] tabular-nums">
                        {formatDueUrgencyBadge(item)} · Hora programada: {item.scheduledTime}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenAlertTarget({ alertType: 'medicamento_dosis', petId: item.petId })
                      }
                      className="text-xs font-semibold text-teal-800 dark:text-[#73cfa7] hover:underline whitespace-nowrap shrink-0 self-start sm:self-center"
                    >
                      Ir a Tratamientos
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {/* Live Upcoming Vaccines Detected */}
          {upcomingVaccineAlerts.length > 0 ? (
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#a6bfb2] tabular-nums">
                Vacunas próximas a vencer ({upcomingVaccineAlerts.length})
              </h3>
              <div className="rounded-2xl border border-amber-200 dark:border-[#784e18] bg-amber-50/70 dark:bg-[#2a1f10] divide-y divide-amber-200/70 dark:divide-[#593c14]">
                {upcomingVaccineAlerts.map((item) => (
                  <div
                    key={item.alertKey}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-semibold text-slate-900 dark:text-[#e8f1ec] truncate">
                        {item.petName} · {item.vaccineTitle}
                      </p>
                      <p className="text-xs text-slate-700 dark:text-[#f4dca8] tabular-nums">
                        {formatVaccineCountdownEs(item.daysRemaining)} · {formatDateEs(item.nextDueDate)}
                        {item.clinicOrVet ? ` · ${item.clinicOrVet}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenAlertTarget({ alertType: 'vacuna_proxima', petId: item.petId })
                      }
                      className="text-xs font-semibold text-teal-800 dark:text-[#73cfa7] hover:underline whitespace-nowrap shrink-0 self-start sm:self-center"
                    >
                      Ver en historial
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {/* Automatic Trigger Rules */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#a6bfb2]">
              Reglas automáticas de envío
            </h3>

            <div className="rounded-2xl border border-slate-200 dark:border-[#273e34] divide-y divide-slate-100 dark:divide-[#22372e] bg-white dark:bg-[#1a2c24]">
              {/* Trigger 1: Upcoming appointment */}
              <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-[#2c2112] text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-slate-900 dark:text-[#e8f1ec]">
                      Cita veterinaria al día siguiente o cercana
                    </p>
                    <p className="text-xs text-slate-600 dark:text-[#a6bfb2]">
                      Envía un aviso automático si la cita es mañana y según la ventana de anticipación elegida.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    aria-label="Anticipación de alerta de cita"
                    disabled={savingPreferences || !notifyAppointments}
                    value={leadMinutes}
                    onChange={(e) =>
                      void onUpdatePreferences({
                        enabled: isEnabled,
                        notifyUpcomingAppointments: notifyAppointments,
                        appointmentLeadMinutes: Number(e.target.value) as ReminderLeadMinutes,
                        notifyConfirmedExams: notifyExams,
                        notifyUpcomingVaccines: notifyVaccines,
                        vaccineLeadDays,
                        notifyMedicationDoses,
                        medicationLeadMinutes,
                      })
                    }
                    className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-[#365246] bg-white dark:bg-[#13211b] text-xs text-slate-700 dark:text-[#e8f1ec] disabled:opacity-50"
                  >
                    {REMINDER_LEAD_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    aria-pressed={notifyAppointments}
                    disabled={savingPreferences}
                    onClick={() =>
                      void onUpdatePreferences({
                        enabled: isEnabled,
                        notifyUpcomingAppointments: !notifyAppointments,
                        appointmentLeadMinutes: leadMinutes,
                        notifyConfirmedExams: notifyExams,
                        notifyUpcomingVaccines: notifyVaccines,
                        vaccineLeadDays,
                        notifyMedicationDoses,
                        medicationLeadMinutes,
                      })
                    }
                    className={`px-3 py-1.5 min-h-[38px] rounded-xl text-xs font-semibold border transition-colors disabled:opacity-60 ${
                      notifyAppointments
                        ? 'bg-teal-700 dark:bg-[#2d7358] text-white border-teal-700 dark:border-[#2d7358]'
                        : 'bg-slate-50 dark:bg-[#13211b] text-slate-600 dark:text-[#a6bfb2] border-slate-200 dark:border-[#365246]'
                    }`}
                  >
                    {notifyAppointments ? 'Activo' : 'Inactivo'}
                  </button>
                </div>
              </div>

              {/* Trigger 2: Upcoming Vaccine */}
              <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-[#173329] text-emerald-700 dark:text-[#73cfa7] flex items-center justify-center shrink-0 mt-0.5">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-slate-900 dark:text-[#e8f1ec]">
                      {vaccineLeadDays === 7
                        ? 'Vacuna a menos de 7 días de vencer'
                        : `Vacuna a ${vaccineLeadDays} días o menos de vencer`}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-[#a6bfb2]">
                      Avisa automáticamente cuando falten{' '}
                      {vaccineLeadDays === 7 ? 'menos de 7 días' : `${vaccineLeadDays} días o menos`}{' '}
                      para el refuerzo.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    aria-label="Anticipación de alerta de vacuna"
                    disabled={savingPreferences || !notifyVaccines}
                    value={vaccineLeadDays}
                    onChange={(e) =>
                      void onUpdatePreferences({
                        enabled: isEnabled,
                        notifyUpcomingAppointments: notifyAppointments,
                        appointmentLeadMinutes: leadMinutes,
                        notifyConfirmedExams: notifyExams,
                        notifyUpcomingVaccines: notifyVaccines,
                        vaccineLeadDays: Number(e.target.value) as VaccineLeadDays,
                        notifyMedicationDoses,
                        medicationLeadMinutes,
                      })
                    }
                    className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-[#365246] bg-white dark:bg-[#13211b] text-xs text-slate-700 dark:text-[#e8f1ec] disabled:opacity-50"
                  >
                    {VACCINE_LEAD_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    aria-pressed={notifyVaccines}
                    disabled={savingPreferences}
                    onClick={() =>
                      void onUpdatePreferences({
                        enabled: isEnabled,
                        notifyUpcomingAppointments: notifyAppointments,
                        appointmentLeadMinutes: leadMinutes,
                        notifyConfirmedExams: notifyExams,
                        notifyUpcomingVaccines: !notifyVaccines,
                        vaccineLeadDays,
                        notifyMedicationDoses,
                        medicationLeadMinutes,
                      })
                    }
                    className={`px-3 py-1.5 min-h-[38px] rounded-xl text-xs font-semibold border transition-colors disabled:opacity-60 ${
                      notifyVaccines
                        ? 'bg-teal-700 dark:bg-[#2d7358] text-white border-teal-700 dark:border-[#2d7358]'
                        : 'bg-slate-50 dark:bg-[#13211b] text-slate-600 dark:text-[#a6bfb2] border-slate-200 dark:border-[#365246]'
                    }`}
                  >
                    {notifyVaccines ? 'Activo' : 'Inactivo'}
                  </button>
                </div>
              </div>

              {/* Trigger 3: Confirmed medical exam */}
              <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-[#173329] text-teal-700 dark:text-[#73cfa7] flex items-center justify-center shrink-0 mt-0.5">
                    <FileCheck2 className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-slate-900 dark:text-[#e8f1ec]">
                      Nuevo examen médico confirmado
                    </p>
                    <p className="text-xs text-slate-600 dark:text-[#a6bfb2]">
                      Notifica automáticamente cuando la clínica confirme un examen o pase a estar disponible en Documentos.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  aria-pressed={notifyExams}
                  disabled={savingPreferences}
                  onClick={() =>
                    void onUpdatePreferences({
                      enabled: isEnabled,
                      notifyUpcomingAppointments: notifyAppointments,
                      appointmentLeadMinutes: leadMinutes,
                      notifyConfirmedExams: !notifyExams,
                      notifyUpcomingVaccines: notifyVaccines,
                      vaccineLeadDays,
                      notifyMedicationDoses,
                      medicationLeadMinutes,
                    })
                  }
                  className={`px-3 py-1.5 min-h-[38px] rounded-xl text-xs font-semibold border transition-colors shrink-0 self-start sm:self-center disabled:opacity-60 ${
                    notifyExams
                      ? 'bg-teal-700 dark:bg-[#2d7358] text-white border-teal-700 dark:border-[#2d7358]'
                      : 'bg-slate-50 dark:bg-[#13211b] text-slate-600 dark:text-[#a6bfb2] border-slate-200 dark:border-[#365246]'
                  }`}
                >
                  {notifyExams ? 'Activo' : 'Inactivo'}
                </button>
              </div>

              {/* Trigger 4: Smart medication dose reminders */}
              <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-[#173329] text-emerald-700 dark:text-[#73cfa7] flex items-center justify-center shrink-0 mt-0.5">
                    <Pill className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-slate-900 dark:text-[#e8f1ec]">
                      Dosis de medicamentos programadas
                    </p>
                    <p className="text-xs text-slate-600 dark:text-[#a6bfb2]">
                      Envía un aviso push cuando llegue la hora de cada toma y se silencia al marcarla como administrada.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    aria-label="Anticipación de alerta de medicamento"
                    disabled={savingPreferences || !notifyMedicationDoses}
                    value={medicationLeadMinutes}
                    onChange={(e) =>
                      void onUpdatePreferences({
                        enabled: isEnabled,
                        notifyUpcomingAppointments: notifyAppointments,
                        appointmentLeadMinutes: leadMinutes,
                        notifyConfirmedExams: notifyExams,
                        notifyUpcomingVaccines: notifyVaccines,
                        vaccineLeadDays,
                        notifyMedicationDoses,
                        medicationLeadMinutes: Number(e.target.value) as MedicationLeadMinutes,
                      })
                    }
                    className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-[#365246] bg-white dark:bg-[#13211b] text-xs text-slate-700 dark:text-[#e8f1ec] disabled:opacity-50"
                  >
                    {MEDICATION_LEAD_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    aria-pressed={notifyMedicationDoses}
                    disabled={savingPreferences}
                    onClick={() =>
                      void onUpdatePreferences({
                        enabled: isEnabled,
                        notifyUpcomingAppointments: notifyAppointments,
                        appointmentLeadMinutes: leadMinutes,
                        notifyConfirmedExams: notifyExams,
                        notifyUpcomingVaccines: notifyVaccines,
                        vaccineLeadDays,
                        notifyMedicationDoses: !notifyMedicationDoses,
                        medicationLeadMinutes,
                      })
                    }
                    className={`px-3 py-1.5 min-h-[38px] rounded-xl text-xs font-semibold border transition-colors disabled:opacity-60 ${
                      notifyMedicationDoses
                        ? 'bg-teal-700 dark:bg-[#2d7358] text-white border-teal-700 dark:border-[#2d7358]'
                        : 'bg-slate-50 dark:bg-[#13211b] text-slate-600 dark:text-[#a6bfb2] border-slate-200 dark:border-[#365246]'
                    }`}
                  >
                    {notifyMedicationDoses ? 'Activo' : 'Inactivo'}
                  </button>
                </div>
              </div>
            </div>

            {/* Instant verification actions */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void onSendTestAlert('medicamento_dosis', samplePetName)}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-[#365246] bg-white dark:bg-[#1a2c24] text-xs font-medium text-slate-700 dark:text-[#e8f1ec] hover:bg-slate-50 dark:hover:bg-[#1e352c]"
              >
                <Send className="w-3.5 h-3.5 text-emerald-700 dark:text-[#73cfa7]" />
                Probar alerta de medicamento
              </button>
              <button
                type="button"
                onClick={() => void onSendTestAlert('vacuna_proxima', samplePetName)}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-[#365246] bg-white dark:bg-[#1a2c24] text-xs font-medium text-slate-700 dark:text-[#e8f1ec] hover:bg-slate-50 dark:hover:bg-[#1e352c]"
              >
                <Send className="w-3.5 h-3.5 text-emerald-700 dark:text-[#73cfa7]" />
                Probar alerta de vacuna
              </button>
              <button
                type="button"
                onClick={() => void onSendTestAlert('cita_proxima', samplePetName)}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-[#365246] bg-white dark:bg-[#1a2c24] text-xs font-medium text-slate-700 dark:text-[#e8f1ec] hover:bg-slate-50 dark:hover:bg-[#1e352c]"
              >
                <Send className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300" />
                Probar alerta de cita
              </button>
              <button
                type="button"
                onClick={() => void onSendTestAlert('examen_confirmado', samplePetName)}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-[#365246] bg-white dark:bg-[#1a2c24] text-xs font-medium text-slate-700 dark:text-[#e8f1ec] hover:bg-slate-50 dark:hover:bg-[#1e352c]"
              >
                <Send className="w-3.5 h-3.5 text-teal-700 dark:text-[#73cfa7]" />
                Probar alerta de examen
              </button>
            </div>
          </section>

          </div></details>
          <details className="zse-disclosure"><summary>Historial de avisos enviados ({alerts.length})</summary><div className="zse-disclosure-content">
          {/* Alert Inbox */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#a6bfb2] tabular-nums">
                Historial de alertas ({alerts.length})
              </h3>
              {unreadCount > 0 ? (
                <button
                  type="button"
                  onClick={() => void onMarkAllRead()}
                  className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-[#73cfa7] hover:text-teal-800 dark:hover:underline"
                >
                  <Check className="w-3.5 h-3.5" />
                  Marcar todo como leído
                </button>
              ) : null}
            </div>

            {alerts.length > 0 ? (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar historial de alertas">
                {(
                  [
                    { id: 'all', label: `Todas (${alerts.length})` },
                    { id: 'unread', label: `No leídas (${unreadCount})` },
                    { id: 'vaccines_meds', label: 'Vacunas y dosis' },
                    { id: 'appointments', label: 'Citas y exámenes' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={inboxFilter === tab.id}
                    onClick={() => setInboxFilter(tab.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      inboxFilter === tab.id
                        ? 'bg-teal-700 dark:bg-[#2d7358] text-white border-teal-700 dark:border-[#2d7358]'
                        : 'bg-slate-50 dark:bg-[#1a2c24] text-slate-700 dark:text-[#a6bfb2] border-slate-200 dark:border-[#273e34] hover:bg-slate-100 dark:hover:bg-[#1e352c]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            ) : null}

            {alerts.length>0&&<div className="zds-notification-filters"><label className="pp-label">Mascota<select className="pp-select" value={petFilter} onChange={e=>setPetFilter(e.target.value)}><option value="all">Todas</option>{[...new Map(alerts.filter(a=>a.petId).map(a=>[a.petId,a.petName])).entries()].map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label><label className="pp-label">Fecha<select className="pp-select" value={periodFilter} onChange={e=>setPeriodFilter(e.target.value)}><option value="all">Todas las fechas</option><option value="today">Hoy</option><option value="week">Últimos 7 días</option></select></label></div>}
            {alerts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 dark:border-[#273e34] p-6 text-center space-y-1">
                <p className="text-sm font-medium text-slate-800 dark:text-[#e8f1ec]">Sin alertas enviadas aún</p>
                <p className="text-xs text-slate-500 dark:text-[#a6bfb2]">
                  Los avisos enviados al dispositivo aparecerán aquí cuando estén disponibles.
                </p>
              </div>
            ) : filteredAlerts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 dark:border-[#273e34] p-5 text-center space-y-2">
                <p className="text-sm font-medium text-slate-800 dark:text-[#e8f1ec]">
                  No hay alertas en esta categoría.
                </p>
                <button
                  type="button"
                  onClick={() => {setInboxFilter('all');setPetFilter('all');setPeriodFilter('all');}}
                  className="text-xs font-semibold text-teal-700 dark:text-[#73cfa7] hover:underline"
                >
                  Ver todas las alertas
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 dark:border-[#273e34] divide-y divide-slate-100 dark:divide-[#22372e] bg-white dark:bg-[#1a2c24]">
                {filteredAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    className={`p-3.5 flex items-start justify-between gap-3 ${
                      alert.read
                        ? 'bg-white dark:bg-[#1a2c24]'
                        : 'bg-teal-50/40 dark:bg-[#173329]'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#a6bfb2]">
                        {!alert.read ? (
                          <span
                            className="w-2 h-2 rounded-full bg-teal-700 dark:bg-[#00b8a1] shrink-0"
                            aria-label="No leída"
                          />
                        ) : null}
                        <span className="font-semibold text-teal-800 dark:text-[#73cfa7]">
                          {ALERT_TYPE_LABEL[alert.alertType]}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatAlertTime(alert)}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {alert.deliveryChannel === 'fcm'
                            ? 'FCM'
                            : alert.deliveryChannel === 'web_notification'
                            ? 'Service Worker'
                            : 'En la app'}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-[#e8f1ec]">{alert.title}</p>
                      <p className="text-xs text-slate-600 dark:text-[#c7dfd2] leading-relaxed">{alert.body}</p>
                      <div className="pt-1 flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            if (!alert.read) void onMarkRead(alert.id);
                            onOpenAlertTarget(alert);
                          }}
                          className="text-xs font-semibold text-teal-700 dark:text-[#73cfa7] hover:underline"
                        >
                          {alert.alertType === 'examen_confirmado'
                            ? 'Ir a Documentos'
                            : alert.alertType === 'vacuna_proxima'
                            ? 'Ver vacunas de la mascota'
                            : alert.alertType === 'medicamento_dosis'
                            ? 'Ir a Tratamientos'
                            : 'Ir a Citas / Línea de tiempo'}
                        </button>
                        {!alert.read ? (
                          <button
                            type="button"
                            onClick={() => void onMarkRead(alert.id)}
                            className="text-xs text-slate-500 dark:text-[#a6bfb2] hover:text-slate-800 dark:hover:text-[#e8f1ec]"
                          >
                            Marcar leída
                          </button>
                        ) : null}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void onDeleteAlert(alert.id)}
                      aria-label={`Eliminar alerta ${alert.title}`}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 dark:text-[#a6bfb2] hover:bg-red-50 dark:hover:bg-[#35171b] hover:text-red-700 dark:hover:text-[#fecaca] shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
          </div></details>
          </>}
        </div>
      </div>
    </div>
  );
}
