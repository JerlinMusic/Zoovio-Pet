import type { TimelineCategory, TimelineEvent } from './timeline.ts';

export type LifeMilestoneKind =
  | 'nacimiento'
  | 'primera_consulta'
  | 'vacuna'
  | 'tratamiento'
  | 'cirugia'
  | 'diagnostico'
  | 'control'
  | 'examen'
  | 'otro';

export interface LifeMilestoneItem {
  id: string;
  date: string;
  year: string;
  ageLabelAtEvent: string;
  kind: LifeMilestoneKind;
  kindLabel: string;
  title: string;
  summary: string;
  clinicName: string;
  professionalName: string;
  weightKg?: number;
  followUpDate?: string;
  isFirstConsult?: boolean;
  isClinicVerified: boolean;
  sourceEvent?: TimelineEvent;
}

export interface LifeChapter {
  year: string;
  stageLabel: string;
  milestones: LifeMilestoneItem[];
  highlightCount: number;
}

export interface LifeTimelineSummary {
  totalMilestones: number;
  consultas: number;
  vacunas: number;
  tratamientos: number;
  cirugias: number;
  diagnosticos: number;
  controles: number;
  examenes: number;
  firstConsultDate?: string;
  spanYearsLabel: string;
}

export interface LifeTimelineData {
  chapters: LifeChapter[];
  summary: LifeTimelineSummary;
  years: string[];
}

export const LIFE_KIND_LABELS: Record<LifeMilestoneKind, string> = {
  nacimiento: 'Llegada / nacimiento',
  primera_consulta: 'Primera consulta',
  vacuna: 'Vacuna',
  tratamiento: 'Tratamiento',
  cirugia: 'Cirugía',
  diagnostico: 'Diagnóstico',
  control: 'Control',
  examen: 'Examen',
  otro: 'Registro',
};

function mapCategoryToKind(category: TimelineCategory): LifeMilestoneKind {
  switch (category) {
    case 'vacuna':
    case 'desparasitacion':
      return 'vacuna';
    case 'tratamiento':
    case 'medicamento':
      return 'tratamiento';
    case 'cirugia':
    case 'hospitalizacion':
      return 'cirugia';
    case 'diagnostico':
    case 'procedimiento':
      return 'diagnostico';
    case 'control':
    case 'consulta':
    case 'cita':
    case 'peso':
      return 'control';
    case 'examen':
    case 'resultado':
      return 'examen';
    default:
      return 'otro';
  }
}

function parseIsoDay(raw?: string): Date | null {
  if (!raw) return null;
  const iso = raw.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const d = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatAgeAtDate(birthDate: string | undefined, eventDate: string): string {
  const b = parseIsoDay(birthDate);
  const e = parseIsoDay(eventDate);
  if (!b || !e) return '';
  const totalMonths =
    (e.getUTCFullYear() - b.getUTCFullYear()) * 12 + (e.getUTCMonth() - b.getUTCMonth());
  if (totalMonths < 0) return '';
  if (totalMonths === 0) return 'Recién nacido';
  if (totalMonths < 12) return `${totalMonths} ${totalMonths === 1 ? 'mes' : 'meses'}`;
  const years = Math.floor(totalMonths / 12);
  const rem = totalMonths % 12;
  if (rem === 0) return `${years} ${years === 1 ? 'año' : 'años'}`;
  return `${years} a ${rem} m`;
}

function computeStageLabel(year: string, birthDate?: string): string {
  const b = parseIsoDay(birthDate);
  if (!b) return `Historia ${year}`;
  const ageYears = Number(year) - b.getUTCFullYear();
  if (ageYears <= 0) return 'Primer año de vida';
  if (ageYears === 1) return 'Año 1 · Etapa juvenil';
  if (ageYears <= 6) return `Año ${ageYears} · Etapa adulta`;
  return `Año ${ageYears} · Cuidado senior`;
}

export function buildVisualLifeTimeline(params: {
  petName: string;
  birthDate?: string;
  events: TimelineEvent[];
  order?: 'asc' | 'desc';
  filterKind?: 'all' | LifeMilestoneKind;
}): LifeTimelineData {
  const order = params.order ?? 'asc';
  const filterKind = params.filterKind ?? 'all';
  const cleanBirth = params.birthDate && /^\d{4}-\d{2}-\d{2}/.test(params.birthDate)
    ? params.birthDate.slice(0, 10)
    : undefined;

  const sortedEvents = [...(params.events || [])]
    .filter((e) => !e.sample && e.date && /^\d{4}-\d{2}-\d{2}/.test(e.date))
    .sort((a, b) => a.date.localeCompare(b.date));

  const firstConsult = sortedEvents.find(
    (e) => e.category === 'consulta' || e.category === 'control'
  );

  const rawMilestones: LifeMilestoneItem[] = [];

  if (cleanBirth) {
    rawMilestones.push({
      id: `life_birth_${cleanBirth}`,
      date: cleanBirth,
      year: cleanBirth.slice(0, 4),
      ageLabelAtEvent: 'Inicio',
      kind: 'nacimiento',
      kindLabel: LIFE_KIND_LABELS.nacimiento,
      title: `Nacimiento registrado de ${params.petName}`,
      summary: 'Punto de partida de la línea de vida clínica y preventiva.',
      clinicName: '',
      professionalName: '',
      isClinicVerified: false,
    });
  }

  for (const ev of sortedEvents) {
    const isFirst = firstConsult ? ev.id === firstConsult.id : false;
    const kind: LifeMilestoneKind = isFirst ? 'primera_consulta' : mapCategoryToKind(ev.category);
    rawMilestones.push({
      id: `life_${ev.id}`,
      date: ev.date.slice(0, 10),
      year: ev.date.slice(0, 4),
      ageLabelAtEvent: formatAgeAtDate(cleanBirth, ev.date),
      kind,
      kindLabel: isFirst ? LIFE_KIND_LABELS.primera_consulta : LIFE_KIND_LABELS[kind],
      title: ev.title,
      summary: ev.description || `${ev.categoryLabel} registrado en el historial de ${params.petName}.`,
      clinicName: ev.clinicName,
      professionalName: ev.professionalName,
      weightKg: ev.weightKg,
      followUpDate: ev.followUpDate,
      isFirstConsult: isFirst,
      isClinicVerified:
        ev.verificationStatus === 'registro_clinico_verificado' ||
        ev.verificationStatus === 'corregido_adenda',
      sourceEvent: ev,
    });
  }

  const summary: LifeTimelineSummary = {
    totalMilestones: rawMilestones.length,
    consultas: sortedEvents.filter((e) => e.category === 'consulta').length,
    vacunas: sortedEvents.filter((e) => e.category === 'vacuna').length,
    tratamientos: sortedEvents.filter(
      (e) => e.category === 'tratamiento' || e.category === 'medicamento'
    ).length,
    cirugias: sortedEvents.filter(
      (e) => e.category === 'cirugia' || e.category === 'hospitalizacion'
    ).length,
    diagnosticos: sortedEvents.filter((e) => e.category === 'diagnostico').length,
    controles: sortedEvents.filter((e) => e.category === 'control').length,
    examenes: sortedEvents.filter(
      (e) => e.category === 'examen' || e.category === 'resultado'
    ).length,
    firstConsultDate: firstConsult?.date?.slice(0, 10),
    spanYearsLabel: (() => {
      if (rawMilestones.length === 0) return 'Sin registros aún';
      const firstYear = rawMilestones[0].year;
      const lastYear = rawMilestones[rawMilestones.length - 1].year;
      return firstYear === lastYear ? firstYear : `${firstYear} – ${lastYear}`;
    })(),
  };

  const filtered =
    filterKind === 'all'
      ? rawMilestones
      : rawMilestones.filter((m) =>
          filterKind === 'control'
            ? m.kind === 'control' || m.kind === 'primera_consulta'
            : m.kind === filterKind
        );

  const ordered =
    order === 'asc'
      ? [...filtered].sort((a, b) => a.date.localeCompare(b.date))
      : [...filtered].sort((a, b) => b.date.localeCompare(a.date));

  const map = new Map<string, LifeMilestoneItem[]>();
  for (const item of ordered) {
    const arr = map.get(item.year) || [];
    arr.push(item);
    map.set(item.year, arr);
  }

  const years = [...map.keys()].sort((a, b) =>
    order === 'asc' ? a.localeCompare(b) : b.localeCompare(a)
  );

  const chapters: LifeChapter[] = years.map((year) => {
    const items = map.get(year) || [];
    return {
      year,
      stageLabel: computeStageLabel(year, cleanBirth),
      milestones: items,
      highlightCount: items.filter(
        (m) =>
          m.kind === 'primera_consulta' ||
          m.kind === 'cirugia' ||
          m.kind === 'diagnostico' ||
          m.kind === 'vacuna'
      ).length,
    };
  });

  return { chapters, summary, years };
}
