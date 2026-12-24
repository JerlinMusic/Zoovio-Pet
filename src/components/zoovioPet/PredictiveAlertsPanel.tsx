import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Pill,
  RotateCcw,
  ShieldAlert,
  Syringe,
} from 'lucide-react';
import {
  generatePredictiveAlerts,
  type PredictiveAlert,
  type PredictiveAlertCategory,
  type PredictiveAlertPriority,
  type PredictiveConfidenceLevel,
} from '../../lib/predictiveAlerts';
import type {
  Appointment,
  MedicationPlan,
  VeterinaryImagingStudy,
  VeterinaryLabOrder,
} from '../../types/zoovioPet';
import type { TimelineEvent } from '../../lib/timeline';

export interface PredictiveAlertsPanelProps {
  portalMode: 'owner' | 'vet';
  petId: string;
  petName: string;
  species: string;
  birthDate?: string;
  currentWeightKg?: number | null;
  chronicConditions?: string[];
  timelineEvents: TimelineEvent[];
  medicationPlans?: MedicationPlan[];
  labOrders?: VeterinaryLabOrder[];
  imagingStudies?: VeterinaryImagingStudy[];
  appointments?: Appointment[];
  onAction?: (kind: PredictiveAlert['actionKind'], alert: PredictiveAlert) => void;
}

const DISMISSED_KEY_PREFIX = 'zoovio:predictive-alerts-reviewed:v1:';

function readDismissed(petId: string): string[] {
  try {
    const raw = localStorage.getItem(`${DISMISSED_KEY_PREFIX}${petId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeDismissed(petId: string, ids: string[]): void {
  try {
    localStorage.setItem(`${DISMISSED_KEY_PREFIX}${petId}`, JSON.stringify(ids.slice(0, 120)));
  } catch {
    // ignore storage quota
  }
}

const CATEGORY_TABS: Array<{ id: 'all' | PredictiveAlertCategory; label: string }> = [
  { id: 'all', label: 'Todas' },
  { id: 'vacuna_pendiente', label: 'Vacunas' },
  { id: 'control_omitido', label: 'Controles' },
  { id: 'tratamiento_sin_seguimiento', label: 'Tratamientos' },
  { id: 'parametro_clinico', label: 'Parámetros' },
];

const PRIORITY_META: Record<
  PredictiveAlertPriority,
  { label: string; textClass: string; Icon: React.ComponentType<{ size?: number; 'aria-hidden'?: boolean | 'true' | 'false' }> }
> = {
  alta: {
    label: 'Prioridad alta',
    textClass: 'text-rose-700 dark:text-rose-300',
    Icon: ShieldAlert,
  },
  media: {
    label: 'Prioridad media',
    textClass: 'text-amber-700 dark:text-amber-300',
    Icon: AlertTriangle,
  },
  baja: {
    label: 'Preventiva',
    textClass: 'text-slate-600 dark:text-slate-300',
    Icon: Info,
  },
};

const CONFIDENCE_META: Record<
  PredictiveConfidenceLevel,
  { label: string; barClass: string; textClass: string }
> = {
  alta: {
    label: 'Confianza alta',
    barClass: 'bg-emerald-600 dark:bg-emerald-400',
    textClass: 'text-emerald-700 dark:text-emerald-300',
  },
  media: {
    label: 'Confianza media',
    barClass: 'bg-amber-500 dark:bg-amber-400',
    textClass: 'text-amber-700 dark:text-amber-300',
  },
  baja: {
    label: 'Confianza baja',
    barClass: 'bg-slate-400 dark:bg-slate-500',
    textClass: 'text-slate-600 dark:text-slate-300',
  },
};

function getCategoryIcon(category: PredictiveAlertCategory) {
  switch (category) {
    case 'vacuna_pendiente':
      return Syringe;
    case 'control_omitido':
      return CalendarClock;
    case 'tratamiento_sin_seguimiento':
      return Pill;
    case 'parametro_clinico':
      return Activity;
  }
}

function getActionLabel(kind: PredictiveAlert['actionKind'], portalMode: 'owner' | 'vet'): string {
  switch (kind) {
    case 'agendar':
      return portalMode === 'vet' ? 'Ir a agenda' : 'Agendar control';
    case 'examenes':
      return 'Revisar exámenes';
    case 'tratamiento':
      return portalMode === 'vet' ? 'Revisar plan' : 'Ver tratamientos';
    case 'historial':
      return 'Ver historial';
  }
}

export const PredictiveAlertsPanel: React.FC<PredictiveAlertsPanelProps> = ({
  portalMode,
  petId,
  petName,
  species,
  birthDate,
  currentWeightKg,
  chronicConditions,
  timelineEvents,
  medicationPlans,
  labOrders,
  imagingStudies,
  appointments,
  onAction,
}) => {
  const [filter, setFilter] = useState<'all' | PredictiveAlertCategory>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showReviewed, setShowReviewed] = useState(false);
  const [dismissedIds, setDismissedIds] = useState<string[]>(() => readDismissed(petId));

  useEffect(() => {
    setDismissedIds(readDismissed(petId));
    setExpandedId(null);
  }, [petId]);

  const report = useMemo(
    () =>
      generatePredictiveAlerts({
        petId,
        petName,
        species,
        birthDate,
        currentWeightKg,
        chronicConditions,
        timelineEvents,
        medicationPlans,
        labOrders,
        imagingStudies,
        appointments,
      }),
    [
      petId,
      petName,
      species,
      birthDate,
      currentWeightKg,
      chronicConditions,
      timelineEvents,
      medicationPlans,
      labOrders,
      imagingStudies,
      appointments,
    ]
  );

  const dismissedSet = useMemo(() => new Set(dismissedIds), [dismissedIds]);
  const activeAlerts = useMemo(
    () => report.alerts.filter((a) => !dismissedSet.has(a.id)),
    [report.alerts, dismissedSet]
  );
  const reviewedCount = report.alerts.length - activeAlerts.length;

  const visibleAlerts = useMemo(() => {
    const pool = showReviewed ? report.alerts : activeAlerts;
    if (filter === 'all') return pool;
    return pool.filter((a) => a.category === filter);
  }, [showReviewed, report.alerts, activeAlerts, filter]);

  const toggleDismissed = (id: string) => {
    setDismissedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      writeDismissed(petId, next);
      return next;
    });
  };

  return (
    <section
      className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 md:p-6 space-y-5 transition-colors duration-200"
      aria-labelledby={`predictiveAlertsTitle-${petId}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <p className="text-xs font-medium text-[#520077] dark:text-[#c9b4ff]">
            Prevención basada en patrones históricos
          </p>
          <h3
            id={`predictiveAlertsTitle-${petId}`}
            className="text-lg md:text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100"
          >
            Alertas predictivas para {petName}
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Identificamos vacunas pendientes, controles omitidos, tratamientos sin seguimiento y cambios clínicos relevantes, explicando el motivo y el nivel de confianza de cada señal.
          </p>
        </div>

        <div className="flex items-center gap-6 text-right shrink-0">
          <div>
            <div className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {activeAlerts.length}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Activas</div>
          </div>
          <div>
            <div className="text-2xl font-semibold tabular-nums text-rose-700 dark:text-rose-300">
              {activeAlerts.filter((a) => a.priority === 'alta').length}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Prioridad alta</div>
          </div>
          <div>
            <div className="text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
              {activeAlerts.filter((a) => a.confidenceLevel === 'alta').length}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Confianza alta</div>
          </div>
        </div>
      </div>

      {/* Interactive segmented filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80"
          role="tablist"
          aria-label="Filtrar alertas predictivas"
        >
          {CATEGORY_TABS.map((tab) => {
            const count =
              tab.id === 'all'
                ? (showReviewed ? report.alerts : activeAlerts).length
                : (showReviewed ? report.alerts : activeAlerts).filter((a) => a.category === tab.id)
                    .length;
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#520077]/40 ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
                <span className="ml-1.5 tabular-nums opacity-70">{count}</span>
              </button>
            );
          })}
        </div>

        {reviewedCount > 0 ? (
          <button
            type="button"
            onClick={() => setShowReviewed((v) => !v)}
            className="text-xs font-medium text-[#520077] dark:text-[#c9b4ff] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showReviewed ? 'Ocultar revisadas' : `Ver revisadas (${reviewedCount})`}
          </button>
        ) : null}
      </div>

      {/* Alert list */}
      {visibleAlerts.length === 0 ? (
        <div className="rounded-xl border border-emerald-200/70 dark:border-emerald-900/60 bg-emerald-50/45 dark:bg-emerald-950/20 p-4 flex items-center gap-3 text-sm text-emerald-900 dark:text-emerald-200">
          <CheckCircle2 size={18} aria-hidden="true" className="shrink-0" />
          <span>
            {report.alerts.length === 0
              ? `No detectamos riesgos preventivos abiertos en el historial registrado de ${petName}.`
              : 'No hay alertas activas en esta categoría.'}
          </span>
        </div>
      ) : (
        <div className="divide-y divide-slate-200/80 dark:divide-slate-800 border-t border-b border-slate-200/80 dark:border-slate-800">
          {visibleAlerts.map((alert) => {
            const pMeta = PRIORITY_META[alert.priority];
            const cMeta = CONFIDENCE_META[alert.confidenceLevel];
            const PIcon = pMeta.Icon;
            const CatIcon = getCategoryIcon(alert.category);
            const isExpanded = expandedId === alert.id;
            const isReviewed = dismissedSet.has(alert.id);

            return (
              <article
                key={alert.id}
                className={`py-4 space-y-3 transition-opacity duration-200 ${
                  isReviewed ? 'opacity-65' : ''
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    {/* Unboxed typographic metadata */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className={`inline-flex items-center gap-1 font-medium ${pMeta.textClass}`}>
                        <PIcon size={13} aria-hidden="true" />
                        {pMeta.label}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <CatIcon size={13} aria-hidden="true" />
                        {alert.categoryLabel}
                      </span>
                      {alert.dueDate ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">Fecha ref.: {alert.dueDate}</span>
                        </>
                      ) : null}
                      {isReviewed ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-emerald-700 dark:text-emerald-300">
                            Revisada
                          </span>
                        </>
                      ) : null}
                    </div>

                    <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {alert.title}
                    </h4>

                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      <strong className="font-medium text-slate-900 dark:text-slate-100">
                        ¿Por qué se genera?{' '}
                      </strong>
                      {alert.whyGenerated}
                    </p>
                  </div>

                  {/* Confidence meter column */}
                  <div className="w-full sm:w-44 shrink-0 space-y-1.5 pt-0.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className={`font-medium ${cMeta.textClass}`}>{cMeta.label}</span>
                      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                        {alert.confidenceScore}%
                      </span>
                    </div>
                    <div
                      className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
                      role="meter"
                      aria-label={`Nivel de confianza ${alert.confidenceScore} por ciento`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={alert.confidenceScore}
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${cMeta.barClass}`}
                        style={{ width: `${alert.confidenceScore}%` }}
                      />
                    </div>
                    <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                      {alert.confidenceBasis}
                    </p>
                  </div>
                </div>

                {isExpanded ? (
                  <div className="pt-2 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                    <div className="font-medium text-slate-800 dark:text-slate-200">
                      Evidencia del historial
                    </div>
                    <ul className="list-disc pl-5 space-y-1">
                      {alert.evidencePoints.map((pt, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {pt}
                        </li>
                      ))}
                    </ul>
                    <p className="pt-1 text-slate-700 dark:text-slate-200">
                      <strong className="font-medium">Acción sugerida: </strong>
                      {alert.recommendedAction}
                    </p>
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {onAction ? (
                    <button
                      type="button"
                      onClick={() => onAction(alert.actionKind, alert)}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[#520077] hover:bg-[#41005e] text-white transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {getActionLabel(alert.actionKind, portalMode)}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : alert.id)}
                    aria-expanded={isExpanded}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isExpanded ? (
                      <>
                        <ChevronUp size={13} aria-hidden="true" />
                        Ocultar evidencia
                      </>
                    ) : (
                      <>
                        <ChevronDown size={13} aria-hidden="true" />
                        Ver evidencia
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleDismissed(alert.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isReviewed ? (
                      <>
                        <RotateCcw size={13} aria-hidden="true" />
                        Reactivar
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={13} aria-hidden="true" />
                        Marcar revisada
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
        {report.disclaimer}
      </p>
    </section>
  );
};
