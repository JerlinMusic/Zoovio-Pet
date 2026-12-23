import '../zoovio-intelligence.css';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Clock,
  HeartPulse,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AvatarInitial } from '../AvatarInitial';
import { formatClinicalDate, localDateIso } from '../../lib/zoovioDesign';
import { formatWeightInUnit } from '../../lib/zoovioPet';
import {
  buildPetDigitalTwin,
  buildPredictiveAlerts,
  type DigitalTwinClinicalPoint,
  type DigitalTwinEventSummary,
  type DigitalTwinHorizonDays,
  type DigitalTwinScenarioId,
  type DigitalTwinTimeRange,
} from '../../lib/zoovioIntelligence';
import type { ClinicalFollowUp } from '../../lib/intelligentContinuity';
import type { SanitarySummaryCore } from '../../lib/zoovioHealth';
import type { ZoovioPetSectionId } from '../../lib/workspaceNavigation';
import type { Appointment, MedicationPlan, OwnerPetEntry, PetSpecies } from '../../types/zoovioPet';

interface PetDigitalTwinPanelProps {
  petId: string;
  petName: string;
  species: PetSpecies;
  photoUrl?: string;
  birthDate?: string;
  breed?: string;
  sex?: string;
  size?: string;
  neutered?: boolean;
  microchip?: string;
  color?: string;
  unitSystem?: 'metric' | 'imperial';
  clinicalWeightKg?: number;
  latestHomeWeightKg?: number | null;
  completenessPercent: number;
  ownerEntries: OwnerPetEntry[];
  activeMedPlans: MedicationPlan[];
  sanitarySummary?: SanitarySummaryCore;
  clinicalFollowUps?: readonly ClinicalFollowUp[];
  allergies?: string[];
  noKnownAllergies?: boolean;
  chronicConditions?: string[];
  permanentMedications?: string[];
  clinicalWeightPoints?: DigitalTwinClinicalPoint[];
  historyEvents?: DigitalTwinEventSummary[];
  appointments?: Appointment[];
  onNavigateSection: (section: ZoovioPetSectionId) => void;
}

const TIME_RANGES: Array<{ id: DigitalTwinTimeRange; label: string; days: number | null }> = [
  { id: '30d', label: '30 días', days: 30 },
  { id: '90d', label: '90 días', days: 90 },
  { id: '365d', label: '1 año', days: 365 },
  { id: 'all', label: 'Todo', days: null },
];

const HORIZON_OPTIONS: DigitalTwinHorizonDays[] = [30, 90, 180];

export const PetDigitalTwinPanel: React.FC<PetDigitalTwinPanelProps> = ({
  petId,
  petName,
  species,
  photoUrl,
  birthDate,
  breed,
  sex,
  size,
  neutered,
  microchip,
  color,
  unitSystem = 'metric',
  clinicalWeightKg,
  latestHomeWeightKg,
  completenessPercent,
  ownerEntries,
  activeMedPlans,
  sanitarySummary,
  clinicalFollowUps,
  allergies,
  noKnownAllergies,
  chronicConditions,
  permanentMedications,
  clinicalWeightPoints,
  historyEvents,
  appointments,
  onNavigateSection,
}) => {
  const [scenarioId, setScenarioId] = useState<DigitalTwinScenarioId>('preventivo');
  const [horizonDays, setHorizonDays] = useState<DigitalTwinHorizonDays>(90);
  const [timeRange, setTimeRange] = useState<DigitalTwinTimeRange>('all');
  const [showClinicalWeight, setShowClinicalWeight] = useState(true);
  const [showHomeWeight, setShowHomeWeight] = useState(true);
  const [showWellness, setShowWellness] = useState(true);
  const [evolutionFilter, setEvolutionFilter] = useState<'todos' | 'clinico' | 'tutor'>('todos');
  const checklistStorageKey = `zoovio.twin.checklist.v1.${petId.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>(() => {
    try {
      const raw = window.localStorage.getItem(checklistStorageKey);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(checklistStorageKey);
      setCheckedSteps(raw ? (JSON.parse(raw) as Record<string, boolean>) : {});
    } catch {
      setCheckedSteps({});
    }
  }, [checklistStorageKey]);

  const twin = useMemo(
    () =>
      buildPetDigitalTwin({
        petId,
        petName,
        species,
        birthDate,
        breed,
        sex,
        size,
        neutered,
        microchip,
        color,
        clinicalWeightKg,
        latestHomeWeightKg,
        completenessPercent,
        ownerEntries,
        activeMedPlans,
        sanitarySummary,
        clinicalFollowUps,
        allergies,
        noKnownAllergies,
        chronicConditions,
        permanentMedications,
        clinicalWeightPoints,
        historyEvents,
        appointments,
        horizonDays,
      }),
    [
      petId,
      petName,
      species,
      birthDate,
      breed,
      sex,
      size,
      neutered,
      microchip,
      color,
      clinicalWeightKg,
      latestHomeWeightKg,
      completenessPercent,
      ownerEntries,
      activeMedPlans,
      sanitarySummary,
      clinicalFollowUps,
      allergies,
      noKnownAllergies,
      chronicConditions,
      permanentMedications,
      clinicalWeightPoints,
      historyEvents,
      appointments,
      horizonDays,
    ]
  );

  const alerts = useMemo(
    () =>
      buildPredictiveAlerts({
        petId,
        petName,
        clinicalWeightKg,
        latestHomeWeightKg,
        ownerEntries,
        activeMedPlans,
        sanitarySummary,
        clinicalFollowUps,
      }),
    [
      petId,
      petName,
      clinicalWeightKg,
      latestHomeWeightKg,
      ownerEntries,
      activeMedPlans,
      sanitarySummary,
      clinicalFollowUps,
    ]
  );

  const filteredChartData = useMemo(() => {
    const selectedRange = TIME_RANGES.find((r) => r.id === timeRange);
    const base = !selectedRange?.days
      ? twin.fullTimeline
      : (() => {
          const todayMs = Date.parse(`${localDateIso(new Date())}T12:00:00Z`);
          const cutoffMs = todayMs - selectedRange.days * 24 * 60 * 60 * 1000;
          return twin.fullTimeline.filter((pt) => Date.parse(`${pt.date}T12:00:00Z`) >= cutoffMs);
        })();
    return base.map((pt) => ({
      ...pt,
      clinicalWeightDisplay:
        pt.clinicalWeightKg === null
          ? null
          : unitSystem === 'imperial'
            ? Number((pt.clinicalWeightKg * 2.20462).toFixed(2))
            : pt.clinicalWeightKg,
      homeWeightDisplay:
        pt.homeWeightKg === null
          ? null
          : unitSystem === 'imperial'
            ? Number((pt.homeWeightKg * 2.20462).toFixed(2))
            : pt.homeWeightKg,
    }));
  }, [twin.fullTimeline, timeRange, unitSystem]);

  const filteredEvolution = useMemo(() => {
    if (evolutionFilter === 'todos') return twin.evolutionItems.slice(0, 8);
    if (evolutionFilter === 'clinico') {
      return twin.evolutionItems
        .filter((item) => item.category !== 'peso' && item.category !== 'bienestar')
        .slice(0, 8);
    }
    return twin.evolutionItems
      .filter((item) => item.category === 'peso' || item.category === 'bienestar')
      .slice(0, 8);
  }, [twin.evolutionItems, evolutionFilter]);

  const activeScenario =
    twin.scenarios.find((s) => s.id === scenarioId) || twin.scenarios[0];

  const weightUnitLabel = unitSystem === 'imperial' ? ' lb' : ' kg';
  const hasAnyChartSeries = filteredChartData.some(
    (pt) => pt.homeWeightDisplay !== null || pt.clinicalWeightDisplay !== null || pt.wellnessScore !== null
  );

  const toggleChecklistItem = (key: string) => {
    setCheckedSteps((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        window.localStorage.setItem(checklistStorageKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota issues safely
      }
      return next;
    });
  };

  return (
    <section className="card zi-panel" aria-labelledby="zpDigitalTwinTitle">
      {/* Dynamic Identity Header */}
      <div className="zi-twin-hero">
        <div className="zi-twin-identity">
          {photoUrl ? (
            <img src={photoUrl} alt={petName} className="zi-twin-avatar" />
          ) : (
            <span className="zi-twin-avatar-fallback" aria-hidden="true">
              <AvatarInitial name={petName} />
            </span>
          )}
          <div className="zi-twin-identity-copy">
            <span className="zi-eyebrow">Perfil evolutivo dinámico</span>
            <h3 id="zpDigitalTwinTitle">
              <Sparkles size={17} aria-hidden="true" /> Gemelo digital · {petName}
            </h3>
            <div className="zi-twin-meta-line">
              <span>{species}</span>
              <span aria-hidden="true">·</span>
              <span>{twin.lifeStage}</span>
              <span aria-hidden="true">·</span>
              <span>{twin.ageLabel}</span>
            </div>
          </div>
        </div>

        <div className="zi-twin-fidelity" aria-label="Solidez de los datos del gemelo digital">
          <div className="zi-twin-fidelity-top">
            <strong>Solidez de datos</strong>
          </div>
          <div
            className="zi-gauge-wrap"
            role="progressbar"
            aria-label="Solidez de datos del perfil"
            aria-valuenow={twin.dataCompletenessScore}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <svg className="zi-gauge-svg" viewBox="0 0 120 70" aria-hidden="true">
              <path
                className="zi-gauge-track"
                d="M 14 60 A 46 46 0 0 1 106 60"
                fill="none"
                strokeWidth="10"
                strokeLinecap="round"
              />
              <path
                className="zi-gauge-arc"
                d="M 14 60 A 46 46 0 0 1 106 60"
                fill="none"
                strokeWidth="10"
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray="100"
                strokeDashoffset={Math.max(0, Math.min(100, 100 - twin.dataCompletenessScore))}
              />
            </svg>
            <span className="zi-gauge-value tabular-nums">
              {twin.dataCompletenessScore}
              <small>/100</small>
            </span>
          </div>
          <small className="muted">
            {twin.nextMissingHint || 'Perfil base completo con registros disponibles.'}
          </small>
        </div>
      </div>

      <p className="zi-disclaimer" role="note">
        {twin.disclaimer}
      </p>

      {/* Characteristics + Antecedents */}
      <div className="zi-twin-context-grid">
        <article className="zi-twin-subcard">
          <h4>
            <HeartPulse size={15} aria-hidden="true" /> Características y etapa vital
          </h4>
          <dl className="zi-trait-list">
            {twin.traits.map((trait) => (
              <div
                key={trait.label}
                className={`zi-trait-item${trait.isComplete ? '' : ' is-missing'}`}
              >
                <dt>{trait.label}</dt>
                <dd>{trait.value}</dd>
              </div>
            ))}
          </dl>
        </article>

        <article className="zi-twin-subcard">
          <h4>
            <ClipboardCheck size={15} aria-hidden="true" /> Antecedentes y contexto clínico
          </h4>
          <dl className="zi-trait-list">
            <div className="zi-trait-item">
              <dt>Alergias</dt>
              <dd>{twin.antecedents.allergiesLabel}</dd>
            </div>
            <div className="zi-trait-item">
              <dt>Última consulta</dt>
              <dd>{twin.antecedents.lastConsultationLabel}</dd>
            </div>
            <div className={`zi-trait-item${twin.antecedents.chronicConditions.length ? '' : ' is-missing'}`}>
              <dt>Condiciones registradas</dt>
              <dd>
                {twin.antecedents.chronicConditions.length > 0
                  ? twin.antecedents.chronicConditions.join(', ')
                  : 'Ninguna registrada'}
              </dd>
            </div>
            <div className={`zi-trait-item${twin.antecedents.permanentMedications.length ? '' : ' is-missing'}`}>
              <dt>Medicación permanente</dt>
              <dd>
                {twin.antecedents.permanentMedications.length > 0
                  ? twin.antecedents.permanentMedications.join(', ')
                  : 'Ninguna registrada'}
              </dd>
            </div>
          </dl>
        </article>
      </div>

      {/* Data sources / fidelity breakdown */}
      <div className="zi-factor-grid" aria-label="Fuentes disponibles en el gemelo digital">
        {twin.fidelityFactors.map((factor) => (
          <span
            key={factor.id}
            className={`zi-factor-tag${factor.met ? ' is-met' : ''}`}
            title={factor.detail}
          >
            {factor.met ? (
              <CheckCircle2 size={13} aria-hidden="true" />
            ) : (
              <Circle size={13} aria-hidden="true" />
            )}
            <strong>{factor.label}:</strong> {factor.detail}
          </span>
        ))}
      </div>

      {/* Summary KPIs */}
      <div className="zi-kpi-grid">
        <article className="zi-kpi-card">
          <span className="zi-kpi-label">Último peso registrado</span>
          <strong className="zi-kpi-value tabular-nums">
            {twin.latestWeightKg !== null
              ? formatWeightInUnit(twin.latestWeightKg, unitSystem).formatted
              : '—'}
          </strong>
          <span className="zi-kpi-sub">
            {twin.latestWeightSource === 'casa'
              ? 'Medición en casa'
              : twin.latestWeightSource === 'clinica'
                ? 'Registro clínico'
                : 'Sin mediciones aún'}
          </span>
        </article>
        <article className="zi-kpi-card">
          <span className="zi-kpi-label">Tendencia de peso</span>
          <strong className="zi-kpi-value tabular-nums">
            {twin.weightDeltaPercent !== null
              ? `${twin.weightDeltaPercent > 0 ? '+' : ''}${twin.weightDeltaPercent}%`
              : '—'}
          </strong>
          <span className="zi-kpi-sub">{twin.weightTrendLabel}</span>
        </article>
        <article className="zi-kpi-card">
          <span className="zi-kpi-label">Bienestar reciente</span>
          <strong className="zi-kpi-value tabular-nums">
            {twin.wellnessStabilityScore !== null ? `${twin.wellnessStabilityScore}/100` : '—'}
          </strong>
          <span className="zi-kpi-sub">
            {twin.avgActivityMinutes !== null
              ? `Actividad media: ${twin.avgActivityMinutes} min/día`
              : 'Promedio últimos 7 registros'}
          </span>
        </article>
        <article className="zi-kpi-card">
          <span className="zi-kpi-label">Cobertura preventiva</span>
          <strong className="zi-kpi-value">{twin.preventiveCoverageLabel}</strong>
          <span className="zi-kpi-sub">{twin.activeTreatmentsCount} tratamiento(s) activo(s)</span>
        </article>
      </div>

      {/* Interactive Evolution Chart */}
      <div className="zi-chart-card">
        <div className="zi-chart-toolbar">
          <h4>Evolución registrada en el tiempo</h4>
          <div className="zi-segmented" role="group" aria-label="Rango temporal">
            {TIME_RANGES.map((range) => (
              <button
                key={range.id}
                type="button"
                className={`zi-seg-btn${timeRange === range.id ? ' is-active' : ''}`}
                aria-pressed={timeRange === range.id}
                onClick={() => setTimeRange(range.id)}
              >
                {range.label}
              </button>
            ))}
          </div>
        </div>

        <div className="zi-metric-toggles" role="group" aria-label="Métricas visibles">
          <button
            type="button"
            className={`zi-metric-toggle${showClinicalWeight ? ' is-active' : ''}`}
            aria-pressed={showClinicalWeight}
            onClick={() => setShowClinicalWeight((v) => !v)}
          >
            <span className="zi-metric-dot" style={{ background: '#006e65' }} aria-hidden="true" />
            Peso clínico
          </button>
          <button
            type="button"
            className={`zi-metric-toggle${showHomeWeight ? ' is-active' : ''}`}
            aria-pressed={showHomeWeight}
            onClick={() => setShowHomeWeight((v) => !v)}
          >
            <span className="zi-metric-dot" style={{ background: '#7653a8' }} aria-hidden="true" />
            Peso en casa
          </button>
          <button
            type="button"
            className={`zi-metric-toggle${showWellness ? ' is-active' : ''}`}
            aria-pressed={showWellness}
            onClick={() => setShowWellness((v) => !v)}
          >
            <span className="zi-metric-dot" style={{ background: '#356ca4' }} aria-hidden="true" />
            Bienestar (0-100)
          </button>
        </div>

        {hasAnyChartSeries ? (
          <div style={{ width: '100%', height: 235 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={filteredChartData} margin={{ top: 8, right: 16, left: -8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="weight" tick={{ fontSize: 11 }} unit={weightUnitLabel} />
                <YAxis
                  yAxisId="score"
                  orientation="right"
                  domain={[0, 100]}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip />
                <Legend />
                {showClinicalWeight ? (
                  <Line
                    yAxisId="weight"
                    type="monotone"
                    dataKey="clinicalWeightDisplay"
                    name={`Peso clínico (${weightUnitLabel.trim()})`}
                    stroke="#006e65"
                    strokeWidth={2.5}
                    connectNulls
                    dot={{ r: 4, fill: '#ffffff', stroke: '#006e65', strokeWidth: 2 }}
                  />
                ) : null}
                {showHomeWeight ? (
                  <Line
                    yAxisId="weight"
                    type="monotone"
                    dataKey="homeWeightDisplay"
                    name={`Peso en casa (${weightUnitLabel.trim()})`}
                    stroke="#7653a8"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    connectNulls
                    dot={{ r: 3.5, fill: '#ffffff', stroke: '#7653a8', strokeWidth: 2 }}
                  />
                ) : null}
                {showWellness ? (
                  <Line
                    yAxisId="score"
                    type="monotone"
                    dataKey="wellnessScore"
                    name="Bienestar (0-100)"
                    stroke="#356ca4"
                    strokeWidth={2}
                    connectNulls
                    dot={{ r: 3, fill: '#ffffff', stroke: '#356ca4', strokeWidth: 2 }}
                  />
                ) : null}
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="zv-empty-state">
            <p className="muted" style={{ margin: 0 }}>
              Aún no hay puntos registrados en este rango. Registra un peso o entrada en el diario para visualizar la evolución de {petName}.
            </p>
            <div>
              <button
                type="button"
                className="pp-btn alt zv-qr-secondary"
                onClick={() => onNavigateSection('peso_bienestar')}
              >
                Registrar peso o bienestar <ArrowRight size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Unified Chronological Evolution */}
      <div className="zi-twin-subcard" role="region" aria-labelledby="zpEvolutionLogTitle">
        <div className="zi-chart-toolbar">
          <h4 id="zpEvolutionLogTitle">
            <Clock size={15} aria-hidden="true" /> Cambios e historial reciente
          </h4>
          <div className="zi-segmented" role="group" aria-label="Filtrar historial">
            {([
              { id: 'todos', label: 'Todos' },
              { id: 'clinico', label: 'Clínico' },
              { id: 'tutor', label: 'En casa' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`zi-seg-btn${evolutionFilter === tab.id ? ' is-active' : ''}`}
                aria-pressed={evolutionFilter === tab.id}
                onClick={() => setEvolutionFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredEvolution.length === 0 ? (
          <p className="muted" style={{ margin: 0, fontSize: '0.83rem' }}>
            Sin eventos en este filtro todavía. Cada consulta, vacuna, pesaje o diario enriquecerá la línea evolutiva.
          </p>
        ) : (
          <ul className="zi-evolution-list">
            {filteredEvolution.map((item) => (
              <li key={item.id} className="zi-evolution-row">
                <div className="zi-evolution-main">
                  <strong>{item.title}</strong>
                  <small className="muted">
                    {item.sourceLabel}
                    {item.detail ? ` · ${item.detail}` : ''}
                  </small>
                </div>
                <span className="zi-evolution-date tabular-nums">
                  {formatClinicalDate(item.date)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Interactive Follow-Up Scenarios */}
      <div className="zi-panel" role="region" aria-label="Escenarios de seguimiento">
        <div className="zi-scenario-header">
          <div className="zi-tabs" role="tablist" aria-label="Escenarios del gemelo digital">
            {twin.scenarios.map((scenario) => (
              <button
                key={scenario.id}
                type="button"
                role="tab"
                aria-selected={scenario.id === activeScenario.id}
                className={`zi-tab-btn${scenario.id === activeScenario.id ? ' is-active' : ''}`}
                onClick={() => setScenarioId(scenario.id)}
              >
                {scenario.label}
              </button>
            ))}
          </div>

          <div className="zi-segmented" role="group" aria-label="Horizonte de seguimiento">
            {HORIZON_OPTIONS.map((days) => (
              <button
                key={days}
                type="button"
                className={`zi-seg-btn${horizonDays === days ? ' is-active' : ''}`}
                aria-pressed={horizonDays === days}
                onClick={() => setHorizonDays(days)}
              >
                {days} días
              </button>
            ))}
          </div>
        </div>

        <div className="zi-scenario-box" role="tabpanel">
          <strong>
            <Activity size={15} aria-hidden="true" /> Escenario {activeScenario.label} · Horizonte {activeScenario.horizonDays} días
          </strong>
          <p className="muted" style={{ margin: 0 }}>{activeScenario.summary}</p>
          <ul>
            {activeScenario.focusPoints.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>

          {activeScenario.checklist.length > 0 ? (
            <div className="zi-scenario-check-list" role="group" aria-label="Lista de seguimiento sugerida">
              <small className="muted" style={{ fontWeight: 600 }}>Lista de seguimiento para preparar:</small>
              {activeScenario.checklist.map((step, idx) => {
                const key = `${petId}:${activeScenario.id}:${idx}`;
                return (
                  <label key={key} className="zi-scenario-check">
                    <input
                      type="checkbox"
                      checked={Boolean(checkedSteps[key])}
                      onChange={() => toggleChecklistItem(key)}
                    />
                    <span>{step}</span>
                  </label>
                );
              })}
            </div>
          ) : null}

          {activeScenario.dataGaps.length > 0 ? (
            <small className="muted">
              <strong>Datos útiles para mejorar este escenario:</strong> {activeScenario.dataGaps.join(' ')}
            </small>
          ) : null}

          <div>
            <button
              type="button"
              className="pp-btn alt zv-qr-secondary"
              onClick={() => onNavigateSection(activeScenario.actionSection)}
            >
              {activeScenario.actionLabel} <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Predictive Alerts */}
      <div className="zi-panel" role="region" aria-labelledby="zpPredictiveAlertsTitle">
        <div className="zi-header-bar">
          <h4 id="zpPredictiveAlertsTitle" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <ShieldAlert size={16} aria-hidden="true" /> Alertas predictivas ({alerts.length})
          </h4>
          <small className="muted">Basadas en patrones históricos con nivel de confianza</small>
        </div>

        {alerts.length === 0 ? (
          <p className="muted" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
            <CheckCircle2 size={16} aria-hidden="true" />
            Sin señales de riesgo en los patrones históricos disponibles.
          </p>
        ) : (
          <div className="zi-alert-list">
            {alerts.map((alert) => (
              <article key={alert.id} className={`zi-alert-card is-${alert.severity}`}>
                <div className="zi-alert-top">
                  <strong>
                    <AlertTriangle size={14} aria-hidden="true" /> {alert.title}
                  </strong>
                  <span className={`zi-confidence-chip is-${alert.confidence} tabular-nums`}>
                    Confianza {alert.confidence} · {alert.confidenceScore}%
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: '0.84rem' }}>
                  <strong>Por qué se genera:</strong> {alert.reason}
                </p>
                <small className="muted">
                  Evidencia: {alert.evidence} · {alert.confidenceNote}
                </small>
                <div>
                  <button
                    type="button"
                    className="pp-btn alt zv-qr-secondary"
                    onClick={() => onNavigateSection(alert.actionSection)}
                  >
                    {alert.actionLabel} <ArrowRight size={14} aria-hidden="true" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
