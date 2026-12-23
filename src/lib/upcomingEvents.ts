export type UpcomingItemKind = 'vacuna' | 'control';
export type UpcomingItemStatus = 'pendiente' | 'programado' | 'confirmada';

export interface UpcomingSourceEntry {
  key: string;
  id: string;
  source: 'document' | 'record' | 'local';
  petId: string;
  petName: string;
  title: string;
  typeLabel: string;
  recordCategory?: string;
  recordStatus?: string;
  docType?: string;
  date: string;
  followUp?: string;
  clinic: string;
  statusLabel: string;
  hasFile?: boolean;
  sample?: boolean;
}

export interface UpcomingSourceAppointment {
  id: string;
  petId: string;
  petName: string;
  clinicName: string;
  reason: string;
  requestedDate: string;
  requestedTime?: string;
  status: 'solicitada' | 'confirmada' | 'reprogramada' | 'cancelada' | 'completada';
}

export interface UpcomingHealthItem {
  key: string;
  sourceKind: 'entry' | 'appointment';
  sourceId: string;
  entryKey?: string;
  kind: UpcomingItemKind;
  kindLabel: string;
  title: string;
  dueDate: string;
  daysUntil: number;
  relativeLabel: string;
  status: UpcomingItemStatus;
  statusLabel: string;
  isPending: boolean;
  clinic: string;
  timeLabel?: string;
  actionHint: 'attach' | 'edit' | 'view' | 'appointment';
}

export function parseUpcomingIsoDayMs(dateStr?: string): number | null {
  if (!dateStr) return null;
  const m = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const utc = Date.UTC(year, month, day);
  const check = new Date(utc);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return utc;
}

export function formatRelativeUpcomingDays(daysUntil: number): string {
  if (daysUntil === 0) return 'Hoy';
  if (daysUntil === 1) return 'Mañana';
  return `En ${daysUntil} días`;
}

function isWithinNext30Days(dateStr: string | undefined, todayUtcMs: number): number | null {
  const targetMs = parseUpcomingIsoDayMs(dateStr);
  if (targetMs === null) return null;
  const diffDays = Math.round((targetMs - todayUtcMs) / 86_400_000);
  if (diffDays < 0 || diffDays > 30) return null;
  return diffDays;
}

function isMedicalControlCategory(entry: UpcomingSourceEntry): boolean {
  if (entry.typeLabel === 'Consulta' || entry.typeLabel === 'Examen') return true;
  const cat = entry.recordCategory || '';
  return (
    cat === 'control' ||
    cat === 'consulta' ||
    cat === 'examen' ||
    cat === 'resultado' ||
    cat === 'procedimiento'
  );
}

function isVaccineCategory(entry: UpcomingSourceEntry): boolean {
  return (
    entry.typeLabel === 'Vacuna' ||
    entry.recordCategory === 'vacuna' ||
    entry.docType === 'carne_vacunas'
  );
}

export function buildUpcomingHealthItems(params: {
  entries: UpcomingSourceEntry[];
  appointments?: UpcomingSourceAppointment[];
  activePetId: string;
  todayUtcMs?: number;
}): UpcomingHealthItem[] {
  const todayUtcMs =
    typeof params.todayUtcMs === 'number'
      ? params.todayUtcMs
      : (() => {
          const now = new Date();
          return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
        })();

  const items: UpcomingHealthItem[] = [];
  const seenKeys = new Set<string>();

  for (const entry of params.entries) {
    if (entry.petId !== params.activePetId) continue;
    if (entry.sample) continue;

    const isVaccine = isVaccineCategory(entry);
    const isControl = isMedicalControlCategory(entry);
    const followUpDays = isWithinNext30Days(entry.followUp, todayUtcMs);
    const scheduledDays = isWithinNext30Days(entry.date, todayUtcMs);

    const hasPendingStatus =
      entry.recordStatus === 'pendiente' ||
      entry.statusLabel.toLocaleLowerCase('es').includes('pendiente') ||
      (entry.source !== 'record' &&
        entry.typeLabel !== 'Consulta' &&
        !entry.hasFile);

    // 1. Follow-up / next booster / next control within next 30 days
    if (followUpDays !== null && entry.followUp && (isVaccine || isControl || Boolean(entry.followUp))) {
      const kind: UpcomingItemKind = isVaccine ? 'vacuna' : 'control';
      const dedupeKey = `${kind}|${entry.title.trim().toLocaleLowerCase('es')}|${entry.followUp}`;
      if (!seenKeys.has(dedupeKey)) {
        seenKeys.add(dedupeKey);
        const status: UpcomingItemStatus = hasPendingStatus ? 'pendiente' : 'programado';
        items.push({
          key: `up_followup_${entry.key}_${entry.followUp}`,
          sourceKind: 'entry',
          sourceId: entry.id,
          entryKey: entry.key,
          kind,
          kindLabel: kind === 'vacuna' ? 'Vacuna' : 'Control médico',
          title:
            kind === 'vacuna'
              ? `Refuerzo: ${entry.title}`
              : `Control: ${entry.title}`,
          dueDate: entry.followUp,
          daysUntil: followUpDays,
          relativeLabel: formatRelativeUpcomingDays(followUpDays),
          status,
          statusLabel: status === 'pendiente' ? 'Pendiente' : 'Programado',
          isPending: status === 'pendiente',
          clinic: entry.clinic,
          actionHint:
            entry.source === 'document' && !entry.hasFile
              ? 'attach'
              : entry.source === 'record' || entry.typeLabel === 'Consulta'
              ? 'edit'
              : 'view',
        });
      }
      continue;
    }

    // 2. Directly dated vaccine or control in the next 30 days (skip completed controls unless pending)
    if (scheduledDays !== null && (isVaccine || isControl)) {
      if (entry.recordStatus === 'completado' && !hasPendingStatus) continue;
      if (isControl && entry.source === 'document' && entry.hasFile && !hasPendingStatus) continue;

      const kind: UpcomingItemKind = isVaccine ? 'vacuna' : 'control';
      const dedupeKey = `${kind}|${entry.title.trim().toLocaleLowerCase('es')}|${entry.date}`;
      if (!seenKeys.has(dedupeKey)) {
        seenKeys.add(dedupeKey);
        const status: UpcomingItemStatus = hasPendingStatus ? 'pendiente' : 'programado';
        items.push({
          key: `up_date_${entry.key}_${entry.date}`,
          sourceKind: 'entry',
          sourceId: entry.id,
          entryKey: entry.key,
          kind,
          kindLabel: kind === 'vacuna' ? 'Vacuna' : 'Control médico',
          title: entry.title,
          dueDate: entry.date,
          daysUntil: scheduledDays,
          relativeLabel: formatRelativeUpcomingDays(scheduledDays),
          status,
          statusLabel: status === 'pendiente' ? 'Pendiente' : 'Programado',
          isPending: status === 'pendiente',
          clinic: entry.clinic,
          actionHint:
            entry.source === 'document' && !entry.hasFile
              ? 'attach'
              : entry.source === 'record' || entry.typeLabel === 'Consulta'
              ? 'edit'
              : 'view',
        });
      }
    }
  }

  for (const appt of params.appointments || []) {
    if (appt.petId !== params.activePetId) continue;
    if (appt.status === 'cancelada' || appt.status === 'completada') continue;
    const apptDays = isWithinNext30Days(appt.requestedDate, todayUtcMs);
    if (apptDays === null) continue;

    const lowerReason = appt.reason.toLocaleLowerCase('es');
    const kind: UpcomingItemKind = lowerReason.includes('vacun') ? 'vacuna' : 'control';
    const isPending = appt.status === 'solicitada' || appt.status === 'reprogramada';
    const status: UpcomingItemStatus = isPending ? 'pendiente' : 'confirmada';
    const statusLabel = isPending ? 'Pendiente' : 'Confirmada';

    const dedupeKey = `${kind}|${appt.reason.trim().toLocaleLowerCase('es')}|${appt.requestedDate}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    items.push({
      key: `up_appt_${appt.id}`,
      sourceKind: 'appointment',
      sourceId: appt.id,
      kind,
      kindLabel: kind === 'vacuna' ? 'Vacuna' : 'Control médico',
      title: appt.reason,
      dueDate: appt.requestedDate,
      daysUntil: apptDays,
      relativeLabel: formatRelativeUpcomingDays(apptDays),
      status,
      statusLabel,
      isPending,
      clinic: appt.clinicName,
      timeLabel: appt.requestedTime,
      actionHint: 'appointment',
    });
  }

  items.sort((a, b) => {
    if (a.isPending !== b.isPending) return a.isPending ? -1 : 1;
    if (a.daysUntil !== b.daysUntil) return a.daysUntil - b.daysUntil;
    if (a.kind !== b.kind) return a.kind === 'vacuna' ? -1 : 1;
    return a.title.localeCompare(b.title, 'es');
  });

  return items;
}
