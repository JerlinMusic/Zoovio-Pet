import type {
  Appointment,
  MedicalRecord,
  Pet,
  PetDocument,
  RecordStatus,
} from '../types/zoovioPet';

export type VaccineLeadDays = 3 | 7 | 14 | 30;

export const VACCINE_LEAD_OPTIONS: { value: VaccineLeadDays; label: string }[] = [
  { value: 3, label: '3 días antes' },
  { value: 7, label: 'Menos de 7 días antes (Recomendado)' },
  { value: 14, label: '14 días antes' },
  { value: 30, label: '30 días antes' },
];

export interface UpcomingVaccineAlertItem {
  recordId: string;
  sourceType: 'record' | 'document';
  petId: string;
  petName: string;
  vaccineTitle: string;
  nextDueDate: string;
  clinicOrVet: string;
  daysRemaining: number;
  status: RecordStatus;
  alertKey: string;
}

export interface NextDayAppointmentAlertItem {
  appointmentId: string;
  petId: string;
  petName: string;
  clinicName: string;
  reason: string;
  requestedDate: string;
  requestedTime: string;
  status: Appointment['status'];
  alertKey: string;
}

const NEXT_VACCINE_PREFIXES = ['__next_vaccine__:', '__nextVaccine__:'];

export function extractNextVaccineDueDateFromNotes(notes?: string): string {
  if (!notes) return '';
  const matchedPrefix = NEXT_VACCINE_PREFIXES.find((prefix) => notes.startsWith(prefix));
  if (!matchedPrefix) return '';
  const raw = notes.slice(matchedPrefix.length).trim();
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(raw);
  return match ? match[1] : '';
}

export function getDaysUntilLocalDate(dateStr: string, now = new Date()): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || '').trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const targetMidnight = new Date(year, month - 1, day).getTime();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (Number.isNaN(targetMidnight)) return null;
  return Math.round((targetMidnight - todayMidnight) / 86_400_000);
}

export function formatVaccineCountdownEs(daysRemaining: number): string {
  if (daysRemaining === 0) return 'Vence hoy';
  if (daysRemaining === 1) return 'Vence mañana';
  if (daysRemaining > 1) return `Vence en ${daysRemaining} días`;
  if (daysRemaining === -1) return 'Venció ayer';
  return `Venció hace ${Math.abs(daysRemaining)} días`;
}

export function evaluateUpcomingVaccines(
  pets: Pet[],
  recordsByPet: Record<string, MedicalRecord[]>,
  leadDays: VaccineLeadDays,
  now = new Date(),
  docsByPet?: Record<string, PetDocument[]>
): UpcomingVaccineAlertItem[] {
  const items: UpcomingVaccineAlertItem[] = [];
  // Ensure "< 7 días" threshold is strict when leadDays is 7 (daysRemaining < 7 means 0..6 days, or overdue up to -7)
  const effectiveMaxDays = leadDays === 7 ? 6 : leadDays;

  for (const pet of pets) {
    const records = recordsByPet[pet.id] || [];
    for (const rec of records) {
      if (rec.category !== 'vacuna') continue;
      if (rec.status === 'completado') continue;
      if (!rec.nextDueDate) continue;

      const daysRemaining = getDaysUntilLocalDate(rec.nextDueDate, now);
      if (daysRemaining === null) continue;
      if (daysRemaining < -7 || daysRemaining > effectiveMaxDays) continue;

      items.push({
        recordId: rec.id,
        sourceType: 'record',
        petId: pet.id,
        petName: pet.name,
        vaccineTitle: rec.title,
        nextDueDate: rec.nextDueDate,
        clinicOrVet: rec.clinicOrVet || '',
        daysRemaining,
        status: rec.status,
        alertKey: `vac_near_${pet.id}_${rec.id}_${rec.nextDueDate}_${leadDays}`,
      });
    }

    const docs = docsByPet?.[pet.id] || [];
    for (const docItem of docs) {
      if (docItem.docType !== 'carne_vacunas') continue;
      if (docItem.notes === '__sample__') continue;
      const nextDueDate = extractNextVaccineDueDateFromNotes(docItem.notes);
      if (!nextDueDate) continue;

      const daysRemaining = getDaysUntilLocalDate(nextDueDate, now);
      if (daysRemaining === null) continue;
      if (daysRemaining < -7 || daysRemaining > effectiveMaxDays) continue;

      items.push({
        recordId: docItem.id,
        sourceType: 'document',
        petId: pet.id,
        petName: pet.name,
        vaccineTitle: docItem.title,
        nextDueDate,
        clinicOrVet: docItem.clinicSource || '',
        daysRemaining,
        status: docItem.availability === 'disponible' ? 'vigente' : 'pendiente',
        alertKey: `vac_doc_near_${pet.id}_${docItem.id}_${nextDueDate}_${leadDays}`,
      });
    }
  }

  return items.sort((a, b) => a.daysRemaining - b.daysRemaining);
}

export function isAppointmentScheduledForTomorrow(
  appt: Pick<Appointment, 'requestedDate' | 'status'>,
  now = new Date()
): boolean {
  if (appt.status === 'cancelada' || appt.status === 'completada') return false;
  return getDaysUntilLocalDate(appt.requestedDate, now) === 1;
}

export function evaluateTomorrowAppointments(
  appointments: Appointment[],
  now = new Date()
): NextDayAppointmentAlertItem[] {
  const items: NextDayAppointmentAlertItem[] = [];
  for (const appt of appointments) {
    if (!isAppointmentScheduledForTomorrow(appt, now)) continue;
    items.push({
      appointmentId: appt.id,
      petId: appt.petId,
      petName: appt.petName,
      clinicName: appt.clinicName,
      reason: appt.reason,
      requestedDate: appt.requestedDate,
      requestedTime: appt.requestedTime,
      status: appt.status,
      alertKey: `appt_tomorrow_${appt.id}_${appt.requestedDate}_${appt.requestedTime}`,
    });
  }
  return items.sort((a, b) => a.requestedTime.localeCompare(b.requestedTime));
}

export interface VaccineRecordWarning {
  hasWarning: boolean;
  missingAttachment: boolean;
  isDueSoonOrOverdue: boolean;
  daysRemaining: number | null;
  reasons: string[];
  summaryText: string;
  severity: 'danger' | 'warning' | 'none';
}

export function evaluateVaccineRecordWarning(
  entry: {
    typeLabel: string;
    sample?: boolean;
    hasFile?: boolean;
    fileDataUrl?: string;
    followUp?: string;
    statusLabel?: string;
    recordStatus?: RecordStatus;
  },
  now = new Date(),
  dueThresholdDays = 30
): VaccineRecordWarning {
  if (entry.typeLabel !== 'Vacuna' || entry.sample) {
    return {
      hasWarning: false,
      missingAttachment: false,
      isDueSoonOrOverdue: false,
      daysRemaining: null,
      reasons: [],
      summaryText: '',
      severity: 'none',
    };
  }

  const reasons: string[] = [];
  const missingAttachment = !entry.hasFile && !entry.fileDataUrl;
  if (missingAttachment) {
    reasons.push('Sin archivo adjunto');
  }

  let isDueSoonOrOverdue = false;
  let daysRemaining: number | null = null;
  if (entry.followUp && entry.recordStatus !== 'completado') {
    const days = getDaysUntilLocalDate(entry.followUp, now);
    if (days !== null && days <= dueThresholdDays) {
      isDueSoonOrOverdue = true;
      daysRemaining = days;
      reasons.push(formatVaccineCountdownEs(days));
    }
  }

  if (!missingAttachment && !isDueSoonOrOverdue) {
    return {
      hasWarning: false,
      missingAttachment: false,
      isDueSoonOrOverdue: false,
      daysRemaining: null,
      reasons: [],
      summaryText: '',
      severity: 'none',
    };
  }

  const severity: VaccineRecordWarning['severity'] =
    daysRemaining !== null && daysRemaining <= 7 ? 'danger' : 'warning';

  return {
    hasWarning: true,
    missingAttachment,
    isDueSoonOrOverdue,
    daysRemaining,
    reasons,
    summaryText: reasons.join(' · '),
    severity,
  };
}
