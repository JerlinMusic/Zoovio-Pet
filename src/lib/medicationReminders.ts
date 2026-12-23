import {
  addDaysIso,
  defaultDailyTimesForFrequency,
} from './careHub';
import type { MedicationDoseLog, MedicationPlan } from '../types/zoovioPet';

export type MedicationLeadMinutes = 0 | 5 | 10 | 15 | 30;

export const MEDICATION_LEAD_OPTIONS: { value: MedicationLeadMinutes; label: string }[] = [
  { value: 0, label: 'A la hora exacta' },
  { value: 5, label: '5 minutos antes' },
  { value: 10, label: '10 minutos antes' },
  { value: 15, label: '15 minutos antes' },
  { value: 30, label: '30 minutos antes' },
];

export type MedicationDoseUrgency = 'proxima' | 'ahora' | 'vencida';

export interface DueMedicationAlertItem {
  alertKey: string;
  doseKey: string;
  planId: string;
  petId: string;
  petName: string;
  medicationName: string;
  dosage: string;
  doseDate: string;
  slotIndex: number;
  scheduledTime: string;
  scheduledMs: number;
  triggerMs: number;
  instructions: string;
  urgency: MedicationDoseUrgency;
  minutesDelta: number; // negative = upcoming, 0 = now, positive = overdue
}

export interface NextScheduledMedicationDose {
  planId: string;
  petId: string;
  petName: string;
  medicationName: string;
  dosage: string;
  doseDate: string;
  slotIndex: number;
  scheduledTime: string;
  scheduledMs: number;
  minutesUntil: number;
  isToday: boolean;
}

export type MedicationSnoozeMap = Record<string, number>;

const SNOOZE_STORAGE_PREFIX = 'zoovio_med_snooze_v1_';

export function buildMedicationDoseKey(
  planId: string,
  doseDate: string,
  slotIndex: number
): string {
  return `${planId}_${doseDate}_${slotIndex}`;
}

export function loadMedicationSnoozes(uid: string): MedicationSnoozeMap {
  if (typeof window === 'undefined' || !uid) return {};
  try {
    const raw = window.localStorage.getItem(`${SNOOZE_STORAGE_PREFIX}${uid}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: MedicationSnoozeMap = {};
    const now = Date.now();
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > now - 24 * 3_600_000) {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveMedicationSnoozes(uid: string, map: MedicationSnoozeMap): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(`${SNOOZE_STORAGE_PREFIX}${uid}`, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function formatLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDoseDateTimeLocal(dateIso: string, timeStr: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return null;
  const cleanTime = /^\d{2}:\d{2}/.test(timeStr) ? timeStr.slice(0, 5) : '08:00';
  const [hhStr, mmStr] = cleanTime.split(':');
  const hh = Number(hhStr);
  const mm = Number(mmStr);
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d, hh, mm, 0, 0);
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

function getNormalizedPlanDailyTimes(plan: MedicationPlan): string[] {
  const safeFreq = Math.max(1, Math.min(4, Math.round(plan.timesPerDay || 1)));
  if (Array.isArray(plan.dailyTimes) && plan.dailyTimes.length === safeFreq) {
    return plan.dailyTimes.map((t, idx) =>
      /^\d{2}:\d{2}/.test(t) ? t.slice(0, 5) : defaultDailyTimesForFrequency(safeFreq)[idx] || '08:00'
    );
  }
  return defaultDailyTimesForFrequency(safeFreq);
}

export function evaluateDueMedicationDoses(params: {
  plans: MedicationPlan[];
  doseLogs: MedicationDoseLog[];
  nowMs?: number;
  leadMinutes?: MedicationLeadMinutes;
  snoozes?: MedicationSnoozeMap;
}): DueMedicationAlertItem[] {
  const nowMs = params.nowMs ?? Date.now();
  const leadMinutes = params.leadMinutes ?? 0;
  const snoozes = params.snoozes ?? {};
  const todayIso = formatLocalIsoDate(new Date(nowMs));

  const dueItems: DueMedicationAlertItem[] = [];

  for (const plan of params.plans) {
    if (plan.status !== 'activo') continue;
    const safeDuration = Math.max(1, Math.min(365, Math.round(plan.durationDays || 1)));
    const endDateIso = addDaysIso(plan.startDate, safeDuration - 1);
    if (todayIso < plan.startDate || todayIso > endDateIso) continue;

    const dailyTimes = getNormalizedPlanDailyTimes(plan);
    for (let slotIndex = 0; slotIndex < dailyTimes.length; slotIndex += 1) {
      const scheduledTime = dailyTimes[slotIndex];
      const alreadyTaken = params.doseLogs.some(
        (l) =>
          l.planId === plan.id &&
          l.doseDate === todayIso &&
          l.slotIndex === slotIndex &&
          l.taken
      );
      if (alreadyTaken) continue;

      const doseKey = buildMedicationDoseKey(plan.id, todayIso, slotIndex);
      const snoozeUntil = snoozes[doseKey] ?? 0;
      if (snoozeUntil > nowMs) continue;

      const scheduledDate = parseDoseDateTimeLocal(todayIso, scheduledTime);
      if (!scheduledDate) continue;

      const scheduledMs = scheduledDate.getTime();
      const triggerMs = scheduledMs - leadMinutes * 60_000;
      const expiryMs = scheduledMs + 120 * 60_000;

      if (nowMs < triggerMs || nowMs > expiryMs) continue;

      const minutesDelta = Math.round((nowMs - scheduledMs) / 60_000);
      let urgency: MedicationDoseUrgency = 'ahora';
      if (minutesDelta < -3) {
        urgency = 'proxima';
      } else if (minutesDelta > 15) {
        urgency = 'vencida';
      }

      const snoozeBucket = snoozeUntil > 0 ? Math.floor(snoozeUntil / 60_000) : 0;
      const alertKey = `med_dose_${plan.id}_${todayIso}_${slotIndex}_lead${leadMinutes}${
        snoozeBucket > 0 ? `_snz${snoozeBucket}` : ''
      }`;

      dueItems.push({
        alertKey,
        doseKey,
        planId: plan.id,
        petId: plan.petId,
        petName: plan.petName,
        medicationName: plan.medicationName,
        dosage: plan.dosage,
        doseDate: todayIso,
        slotIndex,
        scheduledTime,
        scheduledMs,
        triggerMs,
        instructions: plan.instructions || '',
        urgency,
        minutesDelta,
      });
    }
  }

  return dueItems.sort((a, b) => a.scheduledMs - b.scheduledMs);
}

export function getNextScheduledMedicationDose(params: {
  plans: MedicationPlan[];
  doseLogs: MedicationDoseLog[];
  nowMs?: number;
}): NextScheduledMedicationDose | null {
  const nowMs = params.nowMs ?? Date.now();
  const todayIso = formatLocalIsoDate(new Date(nowMs));
  const tomorrowIso = addDaysIso(todayIso, 1);

  const candidates: NextScheduledMedicationDose[] = [];

  for (const plan of params.plans) {
    if (plan.status !== 'activo') continue;
    const safeDuration = Math.max(1, Math.min(365, Math.round(plan.durationDays || 1)));
    const endDateIso = addDaysIso(plan.startDate, safeDuration - 1);
    const dailyTimes = getNormalizedPlanDailyTimes(plan);

    for (const dayIso of [todayIso, tomorrowIso]) {
      if (dayIso < plan.startDate || dayIso > endDateIso) continue;
      for (let slotIndex = 0; slotIndex < dailyTimes.length; slotIndex += 1) {
        const scheduledTime = dailyTimes[slotIndex];
        const taken = params.doseLogs.some(
          (l) =>
            l.planId === plan.id &&
            l.doseDate === dayIso &&
            l.slotIndex === slotIndex &&
            l.taken
        );
        if (taken) continue;

        const dt = parseDoseDateTimeLocal(dayIso, scheduledTime);
        if (!dt) continue;
        const scheduledMs = dt.getTime();
        if (scheduledMs < nowMs) continue;

        candidates.push({
          planId: plan.id,
          petId: plan.petId,
          petName: plan.petName,
          medicationName: plan.medicationName,
          dosage: plan.dosage,
          doseDate: dayIso,
          slotIndex,
          scheduledTime,
          scheduledMs,
          minutesUntil: Math.max(0, Math.round((scheduledMs - nowMs) / 60_000)),
          isToday: dayIso === todayIso,
        });
      }
    }
  }

  candidates.sort((a, b) => a.scheduledMs - b.scheduledMs);
  return candidates[0] || null;
}

export function formatDoseCountdownEs(minutesUntil: number): string {
  if (minutesUntil <= 0) return 'ahora mismo';
  if (minutesUntil < 60) return `en ${minutesUntil} min`;
  const hours = Math.floor(minutesUntil / 60);
  const mins = minutesUntil % 60;
  if (mins === 0) return `en ${hours} h`;
  return `en ${hours} h ${mins} min`;
}

export function formatDueUrgencyBadge(item: DueMedicationAlertItem): string {
  if (item.urgency === 'proxima') {
    const mins = Math.max(1, Math.abs(item.minutesDelta));
    return `En ${mins} min`;
  }
  if (item.urgency === 'vencida') {
    return `Atrasada ${item.minutesDelta} min`;
  }
  return '¡Hora de administrar!';
}
