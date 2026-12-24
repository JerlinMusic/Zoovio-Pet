import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownUp,
  CalendarHeart,
  FlaskConical,
  HeartPulse,
  Hospital,
  Pill,
  ShieldCheck,
  Stethoscope,
  Syringe,
} from 'lucide-react';
import {
  buildVisualLifeTimeline,
  type LifeMilestoneItem,
  type LifeMilestoneKind,
} from '../lib/lifeTimeline';
import type { TimelineEvent } from '../lib/timeline';
import { formatClinicalDate } from '../lib/zoovioDesign';

export interface LifeTimelineVisualProps {
  petName: string;
  birthDate?: string;
  events: TimelineEvent[];
  onInspectEvent?: (ev: TimelineEvent) => void;
}

const FILTER_OPTIONS: Array<{ id: 'all' | LifeMilestoneKind; label: string }> = [
  { id: 'all', label: 'Toda la vida' },
  { id: 'control', label: 'Consultas y controles' },
  { id: 'vacuna', label: 'Vacunas' },
  { id: 'tratamiento', label: 'Tratamientos' },
  { id: 'cirugia', label: 'Cirugías' },
  { id: 'diagnostico', label: 'Diagnósticos' },
  { id: 'examen', label: 'Exámenes' },
];

function getMilestoneStyle(kind: LifeMilestoneKind): {
  nodeClass: string;
  labelClass: string;
  Icon: React.ComponentType<{ size?: number; 'aria-hidden'?: boolean | 'true' | 'false' }>;
} {
  switch (kind) {
    case 'nacimiento':
      return {
        nodeClass: 'bg-purple-100 text-[#520077] dark:bg-purple-950/60 dark:text-[#d8c4ff]',
        labelClass: 'text-[#520077] dark:text-[#d8c4ff]',
        Icon: CalendarHeart,
      };
    case 'primera_consulta':
      return {
        nodeClass: 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-200',
        labelClass: 'text-teal-700 dark:text-teal-300',
        Icon: Stethoscope,
      };
    case 'vacuna':
      return {
        nodeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200',
        labelClass: 'text-emerald-700 dark:text-emerald-300',
        Icon: Syringe,
      };
    case 'tratamiento':
      return {
        nodeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200',
        labelClass: 'text-amber-700 dark:text-amber-300',
        Icon: Pill,
      };
    case 'cirugia':
      return {
        nodeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200',
        labelClass: 'text-rose-700 dark:text-rose-300',
        Icon: Hospital,
      };
    case 'diagnostico':
      return {
        nodeClass: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200',
        labelClass: 'text-indigo-700 dark:text-indigo-300',
        Icon: Activity,
      };
    case 'examen':
      return {
        nodeClass: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-200',
        labelClass: 'text-sky-700 dark:text-sky-300',
        Icon: FlaskConical,
      };
    case 'control':
      return {
        nodeClass: 'bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-200',
        labelClass: 'text-violet-700 dark:text-violet-300',
        Icon: Stethoscope,
      };
    default:
      return {
        nodeClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
        labelClass: 'text-slate-600 dark:text-slate-300',
        Icon: HeartPulse,
      };
  }
}

export const LifeTimelineVisual: React.FC<LifeTimelineVisualProps> = ({
  petName,
  birthDate,
  events,
  onInspectEvent,
}) => {
  const [order, setOrder] = useState<'asc' | 'desc'>('asc');
  const [filterKind, setFilterKind] = useState<'all' | LifeMilestoneKind>('all');
  const [selectedYear, setSelectedYear] = useState<string | null>(null);

  const data = useMemo(
    () =>
      buildVisualLifeTimeline({
        petName,
        birthDate,
        events,
        order,
        filterKind,
      }),
    [petName, birthDate, events, order, filterKind]
  );

  const visibleChapters = useMemo(
    () => (selectedYear ? data.chapters.filter((c) => c.year === selectedYear) : data.chapters),
    [data.chapters, selectedYear]
  );

  const summaryItems = [
    { label: 'Consultas', value: data.summary.consultas },
    { label: 'Vacunas', value: data.summary.vacunas },
    { label: 'Tratamientos', value: data.summary.tratamientos },
    { label: 'Cirugías', value: data.summary.cirugias },
    { label: 'Diagnósticos', value: data.summary.diagnosticos },
    { label: 'Controles', value: data.summary.controles },
  ];

  const handleJumpYear = (year: string) => {
    setSelectedYear((prev) => (prev === year ? null : year));
  };

  return (
    <div className="space-y-6">
      {/* Header & plain-language life summary */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <p className="text-xs font-medium text-[#520077] dark:text-[#c9b4ff] tabular-nums">
            Línea de vida visual · {data.summary.spanYearsLabel}
          </p>
          <h3 className="text-lg md:text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            La historia de salud de {petName}
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {data.summary.firstConsultDate
              ? `Recorrido cronológico desde su primera consulta (${formatClinicalDate(data.summary.firstConsultDate)}) pasando por vacunas, tratamientos, cirugías, diagnósticos y controles.`
              : `Una vista sencilla y cronológica con todos los hitos importantes de la vida de ${petName}.`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowDownUp size={14} aria-hidden="true" />
          {order === 'asc' ? 'Del inicio a hoy' : 'De hoy al inicio'}
        </button>
      </div>

      {/* Simple numeric overview strip */}
      <dl className="grid grid-cols-3 sm:grid-cols-6 gap-3 border-y border-slate-200/80 dark:border-slate-800 py-4">
        {summaryItems.map((item) => (
          <div key={item.label} className="space-y-0.5">
            <dt className="text-xs text-slate-500 dark:text-slate-400">{item.label}</dt>
            <dd className="text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {item.value}
            </dd>
          </div>
        ))}
      </dl>

      {/* Interactive year rail */}
      {data.years.length > 1 ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Capítulos por año</span>
            {selectedYear ? (
              <button
                type="button"
                onClick={() => setSelectedYear(null)}
                className="text-[#520077] dark:text-[#c9b4ff] font-medium hover:underline cursor-pointer"
              >
                Mostrar todos los años
              </button>
            ) : null}
          </div>
          <div className="relative flex items-center gap-2 overflow-x-auto pb-2">
            <div
              className="hidden sm:block absolute left-4 right-4 top-4 h-px bg-slate-200 dark:bg-slate-800 -z-0"
              aria-hidden="true"
            />
            {data.chapters.map((chapter) => {
              const active = selectedYear === chapter.year;
              return (
                <button
                  key={chapter.year}
                  type="button"
                  onClick={() => handleJumpYear(chapter.year)}
                  className={`relative z-10 flex flex-col items-center px-3 py-1.5 rounded-xl border text-center transition-all duration-150 shrink-0 cursor-pointer ${
                    active
                      ? 'border-[#520077] bg-[#f4efff] dark:bg-[#2a1b45] text-[#520077] dark:text-[#e2d4ff]'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <span className="text-sm font-semibold tabular-nums">{chapter.year}</span>
                  <span className="text-[11px] opacity-75 tabular-nums whitespace-nowrap">
                    {chapter.milestones.length}{' '}
                    {chapter.milestones.length === 1 ? 'hito' : 'hitos'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Interactive milestone type filter */}
      <div
        className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80"
        role="tablist"
        aria-label="Filtrar hitos de la línea de vida"
      >
        {FILTER_OPTIONS.map((opt) => {
          const active = filterKind === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setFilterKind(opt.id);
                setSelectedYear(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer ${
                active
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Storybook chronological chapters */}
      {visibleChapters.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-6 text-center text-sm text-slate-600 dark:text-slate-300">
          No hay hitos registrados para este filtro. Cambia de categoría o agrega una consulta, vacuna o control al historial de {petName}.
        </div>
      ) : (
        <div className="space-y-8">
          {visibleChapters.map((chapter) => (
            <section key={chapter.year} className="space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-800">
                <div className="flex items-baseline gap-2.5">
                  <h4 className="text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {chapter.year}
                  </h4>
                  <span className="text-sm text-slate-500 dark:text-slate-400">
                    {chapter.stageLabel}
                  </span>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {chapter.milestones.length}{' '}
                  {chapter.milestones.length === 1 ? 'registro' : 'registros'}
                </span>
              </div>

              <ol className="relative space-y-5 pl-12 before:content-[''] before:absolute before:left-[18px] before:top-2 before:bottom-2 before:w-px before:bg-slate-200 dark:before:bg-slate-800">
                {chapter.milestones.map((item: LifeMilestoneItem) => {
                  const style = getMilestoneStyle(item.kind);
                  const Icon = style.Icon;
                  return (
                    <li key={item.id} className="relative">
                      <span
                        className={`absolute -left-12 top-0.5 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white dark:border-slate-950 ${style.nodeClass}`}
                        aria-hidden="true"
                      >
                        <Icon size={16} aria-hidden="true" />
                      </span>

                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-medium tabular-nums text-slate-700 dark:text-slate-200">
                            {formatClinicalDate(item.date)}
                          </span>
                          {item.ageLabelAtEvent ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{item.ageLabelAtEvent}</span>
                            </>
                          ) : null}
                          <span aria-hidden="true">·</span>
                          <span className={`font-medium ${style.labelClass}`}>
                            {item.kindLabel}
                          </span>
                          {item.isClinicVerified ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                                <ShieldCheck size={12} aria-hidden="true" />
                                Verificado
                              </span>
                            </>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <h5 className="text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                            {item.title}
                          </h5>
                          {item.sourceEvent && onInspectEvent ? (
                            <button
                              type="button"
                              onClick={() => onInspectEvent(item.sourceEvent as TimelineEvent)}
                              className="text-xs font-medium text-[#520077] dark:text-[#c9b4ff] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Ver detalle
                            </button>
                          ) : null}
                        </div>

                        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
                          {item.summary}
                        </p>

                        {(item.clinicName || item.weightKg || item.followUpDate) ? (
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 pt-0.5">
                            {item.clinicName ? (
                              <span>
                                {[item.clinicName, item.professionalName].filter(Boolean).join(' · ')}
                              </span>
                            ) : null}
                            {typeof item.weightKg === 'number' ? (
                              <span className="tabular-nums">Peso: {item.weightKg} kg</span>
                            ) : null}
                            {item.followUpDate ? (
                              <span className="tabular-nums">
                                Próximo control: {formatClinicalDate(item.followUpDate)}
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
