import type { MedicationPlan, OwnerMedicationAdherenceLog } from '../types/zoovioPet.ts';
import type { UnifiedTreatmentEvent } from './careHub.ts';

export const OWNER_DOSE_OBSERVATION_PRESETS: string[] = [
  'Mejoría observada',
  'Dificultad para administrar',
  'Vómito o malestar',
  'Diarrea',
  'Somnolencia',
  'Reacción en piel',
  'Falta medicamento',
];

const WARNING_OBSERVATION_RE =
  /v[oó]mito|diarrea|reacci[oó]n|fiebre|sangre|letargo|convuls|alergia|malestar|dificultad para respirar|desmayo|no come|rechaz/i;

export function isConcerningDoseObservation(note: string): boolean {
  return WARNING_OBSERVATION_RE.test((note || '').trim());
}

export interface HomeAdherenceObservation {
  id: string;
  planId: string;
  medicationName: string;
  doseDate: string;
  scheduledTime: string;
  status: 'tomada' | 'omitida' | 'pendiente';
  note: string;
  isAlert: boolean;
}

export interface HomeAdherenceSummary {
  reportedTaken: number;
  reportedOmitted: number;
  totalReported: number;
  compliancePct: number | null;
  notesCount: number;
  alertNotesCount: number;
  recentNotes: HomeAdherenceObservation[];
}

export function buildHomeAdherenceSummary(
  plans: MedicationPlan[],
  ownerLogs: OwnerMedicationAdherenceLog[]
): HomeAdherenceSummary {
  const planMap = new Map<string, MedicationPlan>();
  for (const p of plans) planMap.set(p.id, p);

  const scopedLogs = ownerLogs.filter((l) => planMap.has(l.planId) || plans.length === 0);
  let reportedTaken = 0;
  let reportedOmitted = 0;
  const recentNotes: HomeAdherenceObservation[] = [];

  for (const log of scopedLogs) {
    const status: 'tomada' | 'omitida' | 'pendiente' =
      log.adherenceStatus === 'omitida'
        ? 'omitida'
        : log.takenByOwnerReport
        ? 'tomada'
        : 'pendiente';

    if (status === 'tomada') reportedTaken += 1;
    else if (status === 'omitida') reportedOmitted += 1;

    const note = (log.notes || '').trim();
    if (note && note !== 'Marcada como omitida por tutor en casa') {
      recentNotes.push({
        id: `${log.planId}_${log.id}`,
        planId: log.planId,
        medicationName: planMap.get(log.planId)?.medicationName || 'Medicamento',
        doseDate: log.doseDate,
        scheduledTime: log.scheduledTime,
        status,
        note,
        isAlert: isConcerningDoseObservation(note),
      });
    }
  }

  recentNotes.sort((a, b) =>
    `${b.doseDate} ${b.scheduledTime}`.localeCompare(`${a.doseDate} ${a.scheduledTime}`)
  );

  const totalReported = reportedTaken + reportedOmitted;
  const compliancePct =
    totalReported > 0 ? Math.round((reportedTaken / totalReported) * 100) : null;

  return {
    reportedTaken,
    reportedOmitted,
    totalReported,
    compliancePct,
    notesCount: recentNotes.length,
    alertNotesCount: recentNotes.filter((n) => n.isAlert).length,
    recentNotes,
  };
}

export interface ReminderOverviewCounts {
  medicamentos: number;
  vacunas: number;
  citas: number;
  controles: number;
  vencidos: number;
}

export function buildReminderOverviewCounts(
  events: UnifiedTreatmentEvent[]
): ReminderOverviewCounts {
  const active = events.filter((e) => e.urgency !== 'completado');
  return {
    medicamentos: active.filter((e) => e.category === 'medicamento').length,
    vacunas: active.filter((e) => e.category === 'vacuna' || e.category === 'desparasitacion').length,
    citas: active.filter((e) => e.category === 'cita').length,
    controles: active.filter((e) => e.category === 'control').length,
    vencidos: active.filter((e) => e.urgency === 'vencido').length,
  };
}
