export interface IcsReminderInput {
  id: string;
  kind: 'vacuna' | 'control';
  petName: string;
  speciesLabel: string;
  eventTitle: string;
  dateStr: string;
  clinic?: string;
  notes?: string;
}

export interface BatchCalendarEventInput {
  id: string;
  category:
    | 'cita'
    | 'vacuna'
    | 'proxima_vacuna'
    | 'control'
    | 'proximo_control'
    | 'examen'
    | 'tratamiento'
    | 'consulta'
    | 'otro';
  petId: string;
  petName: string;
  title: string;
  dateStr: string; // YYYY-MM-DD
  timeStr?: string; // Optional HH:MM
  durationMinutes?: number;
  location?: string;
  description?: string;
  status?: 'CONFIRMED' | 'TENTATIVE';
  utcOffsetMinutes?: number;
  includeAlarm?: boolean;
}

export interface CollectMedicalEventsParams {
  pets: Array<{ id: string; name: string; speciesLabel?: string }>;
  appointments: Array<{
    id: string;
    petId: string;
    petName: string;
    clinicName: string;
    reason: string;
    requestedDate: string;
    requestedTime: string;
    status: string;
    clinicNotes?: string;
    ownerNotes?: string;
  }>;
  entries: Array<{
    id: string;
    petId: string;
    petName: string;
    typeLabel: string;
    title: string;
    date: string;
    followUp?: string;
    clinic?: string;
    notes?: string;
    statusLabel?: string;
    sample?: boolean;
  }>;
  medicationPlans?: Array<{
    id: string;
    petId: string;
    petName: string;
    medicationName: string;
    dosage: string;
    startDate: string;
    durationDays: number;
    dailyTimes: string[];
    instructions?: string;
    prescribedBy?: string;
    status: string;
  }>;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function foldIcsLine(line: string): string {
  if (line.length <= 74) return line;
  const chunks: string[] = [];
  chunks.push(line.slice(0, 74));
  let offset = 74;
  while (offset < line.length) {
    chunks.push(` ${line.slice(offset, offset + 73)}`);
    offset += 73;
  }
  return chunks.join('\r\n');
}

function parseYyyyMmDd(dateStr: string): { year: number; month: number; day: number } | null {
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function parseHhMm(timeStr?: string): { hours: number; minutes: number } | null {
  if (!timeStr) return null;
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return null;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return { hours, minutes };
}

function formatYyyymmddUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function formatLocalDateTime(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}00`;
}

function formatUtcTimestamp(date: Date): string {
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${formatYyyymmddUtc(date)}T${hh}${mm}${ss}Z`;
}

function slugify(value: string, fallback = 'mascota'): string {
  return (
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || fallback
  );
}

function buildVeventLines(event: BatchCalendarEventInput, dtStamp: string): string[] | null {
  const parsedDate = parseYyyyMmDd(event.dateStr);
  if (!parsedDate) return null;

  const parsedTime = parseHhMm(event.timeStr);
  const safeId = event.id.replace(/[^a-zA-Z0-9_-]/g, '') || 'evento';
  const dateCompact = `${parsedDate.year}${String(parsedDate.month).padStart(2, '0')}${String(
    parsedDate.day
  ).padStart(2, '0')}`;
  const uid = `zooviopet-${safeId}-${dateCompact}@zooviopet.app`;

  let dtStartLine: string;
  let dtEndLine: string;
  let alarmTrigger = '-P1D';

  if (parsedTime) {
    const durationMin = Math.max(15, Math.min(480, event.durationMinutes ?? 60));
    const startDt = new Date(
      Date.UTC(parsedDate.year, parsedDate.month - 1, parsedDate.day, parsedTime.hours, parsedTime.minutes)
    );
    const offset = event.utcOffsetMinutes;
    const hasOffset = typeof offset === 'number' && Number.isInteger(offset) && Math.abs(offset) <= 14 * 60;
    if (hasOffset) startDt.setUTCMinutes(startDt.getUTCMinutes() - offset);
    const endDt = new Date(startDt.getTime() + durationMin * 60 * 1000);
    const serializeDateTime = hasOffset ? formatUtcTimestamp : formatLocalDateTime;
    dtStartLine = `DTSTART:${serializeDateTime(startDt)}`;
    dtEndLine = `DTEND:${serializeDateTime(endDt)}`;
    alarmTrigger = '-PT2H';
  } else {
    const startUtc = new Date(Date.UTC(parsedDate.year, parsedDate.month - 1, parsedDate.day));
    const endUtc = new Date(Date.UTC(parsedDate.year, parsedDate.month - 1, parsedDate.day + 1));
    dtStartLine = `DTSTART;VALUE=DATE:${formatYyyymmddUtc(startUtc)}`;
    dtEndLine = `DTEND;VALUE=DATE:${formatYyyymmddUtc(endUtc)}`;
  }

  return [
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    dtStartLine,
    dtEndLine,
    `SUMMARY:${escapeIcsText(event.title)}`,
    event.description ? `DESCRIPTION:${escapeIcsText(event.description)}` : '',
    event.location ? `LOCATION:${escapeIcsText(event.location)}` : '',
    `STATUS:${event.status || 'CONFIRMED'}`,
    ...(event.includeAlarm === false ? [] : [
      'BEGIN:VALARM',
      `TRIGGER:${alarmTrigger}`,
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(event.title)}`,
      'END:VALARM',
    ]),
    'END:VEVENT',
  ].filter(Boolean);
}

export function buildCalendarIcs(input: IcsReminderInput): {
  blob: Blob;
  filename: string;
} | null {
  const parsed = parseYyyyMmDd(input.dateStr);
  if (!parsed) return null;

  const dtStamp = formatUtcTimestamp(new Date());
  const prefix = input.kind === 'vacuna' ? 'Próxima vacuna' : 'Próximo control';
  const summary = `${prefix}: ${input.eventTitle} (${input.petName})`;

  const descriptionLines = [
    `Mascota: ${input.petName} (${input.speciesLabel})`,
    `Recordatorio: ${prefix} - ${input.eventTitle}`,
    input.clinic ? `Veterinaria: ${input.clinic}` : '',
    input.notes ? `Notas: ${input.notes}` : '',
    'Generado desde Zoovio Pet.',
  ].filter(Boolean);

  const vevent = buildVeventLines(
    {
      id: input.id,
      category: input.kind === 'vacuna' ? 'proxima_vacuna' : 'proximo_control',
      petId: '',
      petName: input.petName,
      title: summary,
      dateStr: input.dateStr,
      location: input.clinic,
      description: descriptionLines.join('\n'),
      status: 'CONFIRMED',
    },
    dtStamp
  );

  if (!vevent) return null;

  const rawLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Zoovio Pet//Historial Veterinario//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...vevent,
    'END:VCALENDAR',
  ];

  const content = `${rawLines.map(foldIcsLine).join('\r\n')}\r\n`;
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });

  const startUtc = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
  const dtStart = formatYyyymmddUtc(startUtc);
  const petSlug = slugify(input.petName);
  const kindSlug = input.kind === 'vacuna' ? 'proxima-vacuna' : 'proximo-control';
  const filename = `Zoovio-Pet-${kindSlug}-${petSlug}-${dtStart}.ics`;

  return { blob, filename };
}

export function collectMedicalCalendarEvents(
  params: CollectMedicalEventsParams
): BatchCalendarEventInput[] {
  const events: BatchCalendarEventInput[] = [];
  const seenSignatures = new Set<string>();
  const petSpeciesMap = new Map<string, string>();

  for (const pet of params.pets) {
    petSpeciesMap.set(pet.id, pet.speciesLabel || 'Mascota');
  }

  const pushUnique = (item: BatchCalendarEventInput) => {
    if (!parseYyyyMmDd(item.dateStr)) return;
    const signature = [
      item.category,
      item.petId,
      item.dateStr,
      item.timeStr || '',
      item.title.trim().toLocaleLowerCase('es'),
    ].join('|');
    if (seenSignatures.has(signature)) return;
    seenSignatures.add(signature);
    events.push(item);
  };

  for (const appt of params.appointments) {
    if (appt.status === 'cancelada') continue;
    const speciesLabel = petSpeciesMap.get(appt.petId) || 'Mascota';
    const descParts = [
      `Mascota: ${appt.petName} (${speciesLabel})`,
      `Clínica: ${appt.clinicName}`,
      `Motivo: ${appt.reason}`,
      `Estado: ${appt.status}`,
      appt.ownerNotes ? `Notas del tutor: ${appt.ownerNotes}` : '',
      appt.clinicNotes ? `Notas clínicas: ${appt.clinicNotes}` : '',
      'Sincronizado desde Zoovio Pet.',
    ].filter(Boolean);

    pushUnique({
      id: `appt-${appt.id}`,
      category: 'cita',
      petId: appt.petId,
      petName: appt.petName,
      title: `Cita veterinaria: ${appt.reason} (${appt.petName})`,
      dateStr: appt.requestedDate,
      timeStr: parseHhMm(appt.requestedTime) ? appt.requestedTime : undefined,
      durationMinutes: 60,
      location: appt.clinicName,
      description: descParts.join('\n'),
      status: appt.status === 'confirmada' || appt.status === 'completada' ? 'CONFIRMED' : 'TENTATIVE',
    });
  }

  for (const entry of params.entries) {
    if (entry.sample) continue;
    const speciesLabel = petSpeciesMap.get(entry.petId) || 'Mascota';
    const typeLower = entry.typeLabel.toLocaleLowerCase('es');

    if (entry.date && parseYyyyMmDd(entry.date)) {
      const cat: BatchCalendarEventInput['category'] =
        typeLower.includes('vacuna')
          ? 'vacuna'
          : typeLower.includes('examen') || typeLower.includes('laboratorio')
          ? 'examen'
          : typeLower.includes('consulta')
          ? 'consulta'
          : typeLower.includes('fórmula') || typeLower.includes('medicamento')
          ? 'tratamiento'
          : 'control';

      pushUnique({
        id: `entry-${entry.id}-date`,
        category: cat,
        petId: entry.petId,
        petName: entry.petName,
        title: `${entry.typeLabel}: ${entry.title} (${entry.petName})`,
        dateStr: entry.date,
        location: entry.clinic,
        description: [
          `Mascota: ${entry.petName} (${speciesLabel})`,
          `Registro: ${entry.typeLabel} - ${entry.title}`,
          entry.statusLabel ? `Estado: ${entry.statusLabel}` : '',
          entry.clinic ? `Veterinaria: ${entry.clinic}` : '',
          entry.notes ? `Notas: ${entry.notes}` : '',
          'Sincronizado desde Zoovio Pet.',
        ]
          .filter(Boolean)
          .join('\n'),
        status: 'CONFIRMED',
      });
    }

    if (entry.followUp && parseYyyyMmDd(entry.followUp) && entry.followUp !== entry.date) {
      const isVaccine = typeLower.includes('vacuna');
      const prefix = isVaccine ? 'Próxima vacuna' : 'Próximo control';
      pushUnique({
        id: `entry-${entry.id}-next`,
        category: isVaccine ? 'proxima_vacuna' : 'proximo_control',
        petId: entry.petId,
        petName: entry.petName,
        title: `${prefix}: ${entry.title} (${entry.petName})`,
        dateStr: entry.followUp,
        location: entry.clinic,
        description: [
          `Mascota: ${entry.petName} (${speciesLabel})`,
          `Recordatorio médico: ${prefix} - ${entry.title}`,
          entry.clinic ? `Veterinaria: ${entry.clinic}` : '',
          entry.notes ? `Notas: ${entry.notes}` : '',
          'Sincronizado desde Zoovio Pet.',
        ]
          .filter(Boolean)
          .join('\n'),
        status: 'CONFIRMED',
      });
    }
  }

  for (const plan of params.medicationPlans || []) {
    if (plan.status === 'completado') continue;
    if (!parseYyyyMmDd(plan.startDate)) continue;
    const speciesLabel = petSpeciesMap.get(plan.petId) || 'Mascota';
    const firstTime = plan.dailyTimes.find((t) => parseHhMm(t) !== null);
    pushUnique({
      id: `medplan-${plan.id}`,
      category: 'tratamiento',
      petId: plan.petId,
      petName: plan.petName,
      title: `Tratamiento: ${plan.medicationName} ${plan.dosage} (${plan.petName})`,
      dateStr: plan.startDate,
      timeStr: firstTime,
      durationMinutes: 30,
      location: plan.prescribedBy || undefined,
      description: [
        `Mascota: ${plan.petName} (${speciesLabel})`,
        `Medicamento: ${plan.medicationName} · Dosis: ${plan.dosage}`,
        `Duración: ${plan.durationDays} días · Horarios: ${plan.dailyTimes.join(', ') || 'Según fórmula'}`,
        plan.instructions ? `Indicaciones: ${plan.instructions}` : '',
        'Sincronizado desde Zoovio Pet.',
      ]
        .filter(Boolean)
        .join('\n'),
      status: 'CONFIRMED',
    });
  }

  return events.sort((a, b) => {
    const dateCmp = a.dateStr.localeCompare(b.dateStr);
    if (dateCmp !== 0) return dateCmp;
    return (a.timeStr || '').localeCompare(b.timeStr || '');
  });
}

export function buildBatchCalendarIcs(
  events: BatchCalendarEventInput[],
  options?: { calendarName?: string; filenameLabel?: string }
): {
  blob: Blob;
  filename: string;
  eventCount: number;
} | null {
  if (events.length === 0) return null;
  const dtStamp = formatUtcTimestamp(new Date());
  const eventLines: string[] = [];
  let validCount = 0;

  for (const evt of events) {
    const lines = buildVeventLines(evt, dtStamp);
    if (!lines) continue;
    eventLines.push(...lines);
    validCount += 1;
  }

  if (validCount === 0) return null;

  const calName = options?.calendarName || 'Zoovio Pet Eventos Médicos';
  const rawLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Zoovio Pet//Agenda Veterinaria Integral//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calName)}`,
    'X-WR-CALDESC:Citas, vacunas, controles y tratamientos médicos registrados en Zoovio Pet.',
    ...eventLines,
    'END:VCALENDAR',
  ];

  const content = `${rawLines.map(foldIcsLine).join('\r\n')}\r\n`;
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const labelSlug = slugify(options?.filenameLabel || 'eventos-medicos', 'eventos-medicos');
  const todayCompact = formatYyyymmddUtc(new Date());
  const filename = `Zoovio-Pet-Calendario-${labelSlug}-${todayCompact}.ics`;

  return { blob, filename, eventCount: validCount };
}
