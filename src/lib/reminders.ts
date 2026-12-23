import type { Appointment } from '../types/zoovioPet';

export type ReminderLeadMinutes = 15 | 60 | 120 | 1440;

export interface LocalReminderConfig {
  appointmentId: string;
  enabled: boolean;
  leadMinutes: ReminderLeadMinutes;
  dismissedKey?: string;
  notifiedBrowserKey?: string;
}

export const REMINDER_LEAD_OPTIONS: { value: ReminderLeadMinutes; label: string }[] = [
  { value: 1440, label: '24 horas antes' },
  { value: 120, label: '2 horas antes' },
  { value: 60, label: '1 hora antes' },
  { value: 15, label: '15 minutos antes' },
];

const storageKeyForUser = (uid: string) => `petpass_local_reminders_v1_${uid}`;

export function loadReminderMap(uid: string): Record<string, LocalReminderConfig> {
  if (typeof window === 'undefined' || !uid) return {};
  try {
    const raw = window.localStorage.getItem(storageKeyForUser(uid));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, LocalReminderConfig>;
  } catch {
    return {};
  }
}

export function saveReminderMap(
  uid: string,
  map: Record<string, LocalReminderConfig>
): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(storageKeyForUser(uid), JSON.stringify(map));
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

export function parseAppointmentDateTime(dateStr: string, timeStr: string): Date | null {
  if (!dateStr) return null;
  const safeTime = timeStr && /^\d{2}:\d{2}/.test(timeStr) ? timeStr.slice(0, 5) : '09:00';
  const parsed = new Date(`${dateStr}T${safeTime}:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

export function getReminderTriggerDate(
  dateStr: string,
  timeStr: string,
  leadMinutes: ReminderLeadMinutes
): Date | null {
  const apptDate = parseAppointmentDateTime(dateStr, timeStr);
  if (!apptDate) return null;
  return new Date(apptDate.getTime() - leadMinutes * 60_000);
}

export function getReminderSlotKey(appt: Appointment, leadMinutes: ReminderLeadMinutes): string {
  return `${appt.requestedDate}_${appt.requestedTime}_${leadMinutes}`;
}

export function isReminderCurrentlyDue(
  appt: Appointment,
  cfg: LocalReminderConfig | undefined,
  nowMs: number
): boolean {
  if (!cfg || !cfg.enabled) return false;
  if (appt.status === 'cancelada' || appt.status === 'completada') return false;

  const apptDate = parseAppointmentDateTime(appt.requestedDate, appt.requestedTime);
  const triggerDate = getReminderTriggerDate(
    appt.requestedDate,
    appt.requestedTime,
    cfg.leadMinutes
  );
  if (!apptDate || !triggerDate) return false;

  const slotKey = getReminderSlotKey(appt, cfg.leadMinutes);
  if (cfg.dismissedKey === slotKey) return false;

  // Active from trigger time until 60 minutes after the appointment time
  return nowMs >= triggerDate.getTime() && nowMs <= apptDate.getTime() + 60 * 60_000;
}

export function formatReminderDateTimeEs(date: Date): string {
  return new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/** A day-before legacy notification and a 24-hour lead are the same reminder. */
export function getAppointmentLeadAlert(
  appt: Pick<Appointment, 'id' | 'status' | 'requestedDate' | 'requestedTime'>,
  leadMinutes: ReminderLeadMinutes,
  nowMs: number,
): { key: string; legacyKey?: string } | null {
  if (appt.status === 'cancelada' || appt.status === 'completada') return null;
  const scheduledAt = parseAppointmentDateTime(appt.requestedDate, appt.requestedTime);
  if (!scheduledAt || !Number.isFinite(nowMs)) return null;
  const at = scheduledAt.getTime();
  if (nowMs < at - leadMinutes * 60_000 || nowMs >= at) return null;
  const slot = `${appt.id}_${appt.requestedDate}_${appt.requestedTime}`;
  return { key: `appt_near_${slot}_${leadMinutes}`, ...(leadMinutes === 1440 ? { legacyKey: `appt_tomorrow_${slot}` } : {}) };
}
