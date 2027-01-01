import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  BarChart3,
  CalendarDays,
  Pencil,
  Plus,
  Scale,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { ClinicalPermissionAlert } from './ClinicalPermissionAlert';
import type { WeightChartPoint } from './PetWeightChart';
import {
  computeMonthlyWeightStats,
  computeWeightDistributionSummary,
  type MonthlyWeightStat,
} from '../lib/weightEvolutionStats';

type RangeFilter = 'all' | '6m' | '12m';
type MonthlyChartView = 'distribution' | 'average' | 'variation';

interface WeightEvolutionTimelineCardProps {
  petName: string;
  points: WeightChartPoint[];
  theme: 'light' | 'dark';
  embedded?: boolean;
  canEditWeight?: boolean;
  selectedPointKey?: string | null;
  onSelectPointKey?: (key: string | null) => void;
  onEditConsultation?: (point: WeightChartPoint) => void;
  onInspectInTimeline?: (point: WeightChartPoint) => void;
  onOpenNewVisit?: () => void;
  onAddManualWeight?: (input: {
    date: string;
    weightKg: number;
    notes?: string;
  }) => Promise<void> | void;
  savingManualWeight?: boolean;
}

function formatWeightKg(weight: number): string {
  return `${Number(weight.toFixed(2))} kg`;
}

function getTodayLocalDateIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function subtractMonthsIso(months: number): string {
  const now = new Date();
  const target = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months, now.getUTCDate()));
  return target.toISOString().slice(0, 10);
}

function formatSignedPercent(value: number | null): string {
  if (value === null) return 'Mes base';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(1)}%`;
}

function MonthlyWeightTooltip({
  active,
  payload,
  palette,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: MonthlyWeightStat }>;
  palette: {
    tooltipBg: string;
    tooltipBorder: string;
    tooltipText: string;
    tick: string;
  };
}) {
  if (!active || !payload || payload.length === 0) return null;
  const stat = payload[0]?.payload;
  if (!stat) return null;

  return (
    <div
      className="weight-monthly-tooltip"
      role="status"
      style={{
        backgroundColor: palette.tooltipBg,
        borderColor: palette.tooltipBorder,
        color: palette.tooltipText,
      }}
    >
      <strong className="weight-monthly-tooltip-title">{stat.fullLabel}</strong>
      <div className="weight-monthly-tooltip-row tabular-nums">
        <span>Distribución mensual</span>
        <strong>{stat.sharePercent.toFixed(1)}% ({stat.count} reg.)</strong>
      </div>
      <div className="weight-monthly-tooltip-row tabular-nums">
        <span>Peso promedio</span>
        <strong>{formatWeightKg(stat.avgWeightKg)}</strong>
      </div>
      <div className="weight-monthly-tooltip-row tabular-nums">
        <span>Rango (mín – máx)</span>
        <span>{formatWeightKg(stat.minWeightKg)} – {formatWeightKg(stat.maxWeightKg)}</span>
      </div>
      <div className="weight-monthly-tooltip-row tabular-nums">
        <span>Variación vs mes anterior</span>
        <strong>{formatSignedPercent(stat.changeFromPrevPercent)}</strong>
      </div>
    </div>
  );
}

export function WeightEvolutionTimelineCard({
  petName,
  points,
  theme,
  embedded = false,
  canEditWeight = false,
  selectedPointKey,
  onSelectPointKey,
  onEditConsultation,
  onInspectInTimeline,
  onOpenNewVisit,
  onAddManualWeight,
  savingManualWeight = false,
}: WeightEvolutionTimelineCardProps) {
  const [range, setRange] = useState<RangeFilter>('all');
  const [monthlyView, setMonthlyView] = useState<MonthlyChartView>('distribution');
  const [internalSelectedKey, setInternalSelectedKey] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualDate, setManualDate] = useState(() => getTodayLocalDateIso());
  const [manualWeightRaw, setManualWeightRaw] = useState('');
  const [manualNotes, setManualNotes] = useState('');
  const [manualError, setManualError] = useState('');

  const activeKey = selectedPointKey !== undefined ? selectedPointKey : internalSelectedKey;
  const setActiveKey = (nextKey: string | null) => {
    setInternalSelectedKey(nextKey);
    onSelectPointKey?.(nextKey);
  };

  const handleOpenManualForm = () => {
    setManualError('');
    setManualDate(getTodayLocalDateIso());
    setManualWeightRaw('');
    setManualNotes('');
    setManualOpen((prev) => !prev);
  };

  const handleSubmitManualWeight = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualError('');
    if (!canEditWeight) {
      setManualError('Entrada bloqueada: solo las clínicas veterinarias autorizadas pueden registrar o actualizar el peso.');
      return;
    }

    const normalizedDate = manualDate.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(normalizedDate)) {
      setManualError('Selecciona una fecha válida para el registro de peso.');
      return;
    }

    const parsedWeight = Number(manualWeightRaw.trim().replace(',', '.'));
    if (!Number.isFinite(parsedWeight) || parsedWeight < 0.01 || parsedWeight > 250) {
      setManualError('Ingresa un peso válido en kilogramos entre 0.01 y 250 kg.');
      return;
    }

    const roundedWeight = Math.round(parsedWeight * 100) / 100;
    try {
      await onAddManualWeight?.({
        date: normalizedDate,
        weightKg: roundedWeight,
        notes: manualNotes.trim() || undefined,
      });
      setManualOpen(false);
      setManualWeightRaw('');
      setManualNotes('');
    } catch {
      setManualError('No se pudo guardar el registro de peso. Intenta de nuevo.');
    }
  };

  const filteredPoints = useMemo(() => {
    if (range === 'all') return points;
    const cutoff = subtractMonthsIso(range === '6m' ? 6 : 12);
    const matching = points.filter((p) => /^\d{4}-\d{2}-\d{2}$/.test(p.date) && p.date >= cutoff);
    return matching.length > 0 ? matching : points;
  }, [points, range]);

  const metrics = useMemo(() => {
    if (filteredPoints.length === 0) {
      return {
        latest: null as number | null,
        delta: null as number | null,
        count: 0,
      };
    }
    const latest = filteredPoints[filteredPoints.length - 1].weightKg;
    const first = filteredPoints[0].weightKg;
    const delta =
      filteredPoints.length >= 2 ? Math.round((latest - first) * 100) / 100 : null;
    return {
      latest,
      delta,
      count: filteredPoints.length,
    };
  }, [filteredPoints]);

  const monthlyStats = useMemo(
    () => computeMonthlyWeightStats(filteredPoints),
    [filteredPoints],
  );
  const monthlySummary = useMemo(
    () => computeWeightDistributionSummary(monthlyStats),
    [monthlyStats],
  );

  const selectedIndex = useMemo(() => {
    if (!activeKey) return -1;
    return filteredPoints.findIndex((p) => p.key === activeKey);
  }, [filteredPoints, activeKey]);

  const selectedPoint = selectedIndex >= 0 ? filteredPoints[selectedIndex] : null;
  const previousPoint = selectedIndex > 0 ? filteredPoints[selectedIndex - 1] : null;
  const selectedStepDelta =
    selectedPoint && previousPoint
      ? Math.round((selectedPoint.weightKg - previousPoint.weightKg) * 100) / 100
      : null;

  const isDark = theme === 'dark';
  const palette = isDark
    ? {
        grid: '#273e34',
        tick: '#a6bfb2',
        axis: '#273e34',
        line: '#5ab890',
        fillStart: 'rgba(90, 184, 144, 0.34)',
        fillEnd: 'rgba(90, 184, 144, 0.02)',
        dotFill: '#5ab890',
        dotStroke: '#13211b',
        selectedFill: '#f4c868',
        selectedRing: 'rgba(244, 200, 104, 0.3)',
        tooltipBg: '#13211b',
        tooltipBorder: '#273e34',
        tooltipText: '#e8f1ec',
        barPrimary: '#36a88f',
        barHighlight: '#f4c868',
        barPositive: '#4bc493',
        barNegative: '#e08b55',
        barNeutral: '#5c7c6f',
      }
    : {
        grid: '#e4ebe4',
        tick: '#486357',
        axis: '#dce4da',
        line: '#225643',
        fillStart: 'rgba(34, 86, 67, 0.22)',
        fillEnd: 'rgba(34, 86, 67, 0.01)',
        dotFill: '#225643',
        dotStroke: '#ffffff',
        selectedFill: '#b8760d',
        selectedRing: 'rgba(184, 118, 13, 0.22)',
        tooltipBg: '#ffffff',
        tooltipBorder: '#dce4da',
        tooltipText: '#20392f',
        barPrimary: '#1f7a68',
        barHighlight: '#b8760d',
        barPositive: '#1e7b5a',
        barNegative: '#c25e2a',
        barNeutral: '#8ea39a',
      };

  const gradientId = `weightAreaGrad-${isDark ? 'dark' : 'light'}`;

  const WrapperTag = embedded ? 'div' : 'section';

  return (
    <WrapperTag
      className={embedded ? 'weight-timeline-embedded' : 'card weight-timeline-card'}
      id="weightEvolutionSection"
      aria-labelledby="weightEvolutionTitle"
    >
      <div className="bar">
        <div>
          {embedded ? (
            <h3 id="weightEvolutionTitle" className="weight-embedded-title">
              <Scale size={17} aria-hidden="true" /> Curva y controles de peso de {petName}
            </h3>
          ) : (
            <h2 id="weightEvolutionTitle">
              <Scale size={18} aria-hidden="true" /> Evolución del peso de {petName}
            </h2>
          )}
          <p className="muted weight-timeline-sub">
            Haz clic en cualquier punto de la línea de tiempo para ver los detalles de la consulta correspondiente.
          </p>
        </div>
        <div className="controls">
          {points.length > 1 ? (
            <div className="weight-range-tabs" role="group" aria-label="Rango de tiempo del gráfico de peso">
              {(
                [
                  { id: 'all', label: 'Todo' },
                  { id: '12m', label: '1 año' },
                  { id: '6m', label: '6 meses' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`pp-btn weight-range-btn ${range === opt.id ? '' : 'alt'}`}
                  aria-pressed={range === opt.id}
                  onClick={() => setRange(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ) : null}
          {canEditWeight && onAddManualWeight ? (
            <button
              type="button"
              id="openManualWeightBtn"
              className="pp-btn"
              aria-expanded={manualOpen}
              onClick={handleOpenManualForm}
            >
              <Scale size={16} aria-hidden="true" />
              Registrar peso
            </button>
          ) : null}
          {canEditWeight && onOpenNewVisit ? (
            <button type="button" className="pp-btn alt" onClick={onOpenNewVisit}>
              <Plus size={16} aria-hidden="true" />
              Registrar consulta con peso
            </button>
          ) : null}
          {!canEditWeight ? (
            <span className="readonly-clinic-badge">
              Solo visualización · Actualizado por veterinaria
            </span>
          ) : null}
        </div>
      </div>

      {!canEditWeight ? (
        <ClinicalPermissionAlert
          compact
          title="Registro de peso exclusivo de clínicas veterinarias"
          message="Entrada bloqueada en modo propietario: solo las clínicas veterinarias autorizadas pueden registrar o actualizar el peso."
        />
      ) : null}

      {manualOpen && onAddManualWeight ? (
        <form
          className={`weight-manual-form${!canEditWeight ? ' is-permission-locked' : ''}`}
          onSubmit={(e) => void handleSubmitManualWeight(e)}
          aria-label={`Registrar nuevo punto de control de peso para ${petName}`}
        >
          <div className="weight-manual-form-head">
            <strong>Nuevo control manual de peso · {petName}</strong>
            <button
              type="button"
              className="pp-btn alt weight-detail-close"
              onClick={() => setManualOpen(false)}
            >
              <X size={14} aria-hidden="true" />
              Cancelar
            </button>
          </div>
          {!canEditWeight ? (
            <ClinicalPermissionAlert
              title="Permisos veterinarios requeridos"
              message="Sin permisos veterinarios activos, los campos de peso permanecen bloqueados."
            />
          ) : null}
          <div className="weight-manual-form-grid">
            <label className="pp-label">
              Fecha del pesaje
              <input
                type="date"
                className="pp-input"
                max={getTodayLocalDateIso()}
                required
                disabled={!canEditWeight || savingManualWeight}
                readOnly={!canEditWeight}
                value={manualDate}
                onChange={(e) => {
                  if (!canEditWeight) return;
                  setManualDate(e.target.value);
                }}
              />
            </label>
            <label className="pp-label">
              Peso (kg)
              <input
                type="number"
                className="pp-input tabular-nums"
                step="0.01"
                min="0.01"
                max="250"
                required
                disabled={!canEditWeight || savingManualWeight}
                readOnly={!canEditWeight}
                placeholder="Ej. 14.5"
                value={manualWeightRaw}
                onChange={(e) => {
                  if (!canEditWeight) return;
                  setManualWeightRaw(e.target.value);
                }}
              />
            </label>
            <label className="pp-label">
              Nota breve (opcional)
              <input
                type="text"
                className="pp-input"
                maxLength={140}
                disabled={!canEditWeight || savingManualWeight}
                readOnly={!canEditWeight}
                placeholder="Ej. Control mensual en báscula"
                value={manualNotes}
                onChange={(e) => {
                  if (!canEditWeight) return;
                  setManualNotes(e.target.value);
                }}
              />
            </label>
          </div>
          {manualError ? (
            <p className="field-error" role="alert">
              {manualError}
            </p>
          ) : null}
          <div className="controls">
            <button type="submit" className="pp-btn" disabled={!canEditWeight || savingManualWeight}>
              {savingManualWeight ? 'Guardando peso…' : 'Guardar punto de peso'}
            </button>
          </div>
        </form>
      ) : null}

      {filteredPoints.length === 0 ? (
        <div className="weight-timeline-empty">
          <p className="muted">
            {canEditWeight
              ? `Aún no hay mediciones de peso registradas para ${petName}. Usa las opciones de arriba para registrar un peso o una consulta médica.`
              : `Aún no hay mediciones de peso registradas para ${petName}. Solo las clínicas veterinarias pueden registrar o actualizar mediciones de peso.`}
          </p>
        </div>
      ) : (
        <>
          <div className="weight-timeline-kpis">
            <span className="weight-kpi-item">
              <span className="muted">Peso actual</span>{' '}
              <strong className="tabular-nums">
                {metrics.latest !== null ? formatWeightKg(metrics.latest) : '—'}
              </strong>
            </span>
            <span className="weight-kpi-sep" aria-hidden="true">·</span>
            <span className="weight-kpi-item">
              <span className="muted">Variación en período</span>{' '}
              <strong className="tabular-nums">
                {metrics.delta === null
                  ? 'Medición única'
                  : metrics.delta > 0
                  ? `+${metrics.delta} kg`
                  : `${metrics.delta} kg`}
              </strong>
            </span>
            <span className="weight-kpi-sep" aria-hidden="true">·</span>
            <span className="weight-kpi-item">
              <span className="muted">Puntos en línea de tiempo</span>{' '}
              <strong className="tabular-nums">{metrics.count}</strong>
            </span>
          </div>

          <div
            className="weight-timeline-chart-wrap"
            aria-label={`Gráfico interactivo de evolución del peso de ${petName}`}
          >
            <ResponsiveContainer width="100%" height={236}>
              <AreaChart
                data={filteredPoints}
                margin={{ top: 14, right: 18, left: -12, bottom: 4 }}
              >
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={palette.line} stopOpacity={isDark ? 0.34 : 0.22} />
                    <stop offset="100%" stopColor={palette.line} stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={palette.grid} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fill: palette.tick, fontSize: 12 }}
                  tickLine={false}
                  axisLine={{ stroke: palette.axis }}
                />
                <YAxis
                  tick={{ fill: palette.tick, fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                  domain={[
                    (dataMin: number) => Math.max(0, Math.floor((dataMin - 1) * 10) / 10),
                    (dataMax: number) => Math.ceil((dataMax + 1) * 10) / 10,
                  ]}
                  width={48}
                />
                <Tooltip
                  formatter={(value: unknown) => [
                    typeof value === 'number' ? formatWeightKg(value) : String(value ?? ''),
                    'Peso registrado',
                  ]}
                  labelFormatter={(_label, payload) => {
                    const item = payload?.[0]?.payload as WeightChartPoint | undefined;
                    if (!item) return '';
                    return `${item.date} · ${item.label} (clic para ver detalle)`;
                  }}
                  contentStyle={{
                    backgroundColor: palette.tooltipBg,
                    border: `1px solid ${palette.tooltipBorder}`,
                    borderRadius: '10px',
                    fontSize: '12.5px',
                    color: palette.tooltipText,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="weightKg"
                  stroke={palette.line}
                  strokeWidth={2.6}
                  fill={`url(#${gradientId})`}
                  isAnimationActive={false}
                  dot={(dotProps) => {
                    const pt = dotProps.payload as WeightChartPoint | undefined;
                    if (!pt || typeof dotProps.cx !== 'number' || typeof dotProps.cy !== 'number') {
                      return <g key={`empty-dot-${dotProps.index}`} />;
                    }
                    const isSelected = activeKey === pt.key;
                    return (
                      <g
                        key={pt.key}
                        role="button"
                        tabIndex={0}
                        aria-label={`Ver consulta del ${pt.date}: ${pt.label}, ${formatWeightKg(pt.weightKg)}`}
                        style={{ cursor: 'pointer', outline: 'none' }}
                        onClick={() => setActiveKey(isSelected ? null : pt.key)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveKey(isSelected ? null : pt.key);
                          }
                        }}
                      >
                        <circle cx={dotProps.cx} cy={dotProps.cy} r={16} fill="transparent" />
                        {isSelected ? (
                          <circle
                            cx={dotProps.cx}
                            cy={dotProps.cy}
                            r={10}
                            fill={palette.selectedRing}
                          />
                        ) : null}
                        <circle
                          cx={dotProps.cx}
                          cy={dotProps.cy}
                          r={isSelected ? 6.5 : 5}
                          fill={isSelected ? palette.selectedFill : palette.dotFill}
                          stroke={palette.dotStroke}
                          strokeWidth={2}
                        />
                      </g>
                    );
                  }}
                  activeDot={{
                    r: 7,
                    fill: palette.selectedFill,
                    stroke: palette.dotStroke,
                    strokeWidth: 2,
                    style: { cursor: 'pointer' },
                    onClick: (_event, payload) => {
                      const pt = (payload as { payload?: WeightChartPoint } | undefined)?.payload;
                      if (pt) {
                        setActiveKey(activeKey === pt.key ? null : pt.key);
                      }
                    },
                  }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div
            className="weight-checkpoint-strip"
            role="list"
            aria-label="Puntos cronológicos de peso"
          >
            {filteredPoints.map((pt) => {
              const isSelected = activeKey === pt.key;
              return (
                <button
                  key={pt.key}
                  type="button"
                  className={`weight-checkpoint-btn ${isSelected ? 'active' : ''}`}
                  aria-pressed={isSelected}
                  onClick={() => setActiveKey(isSelected ? null : pt.key)}
                >
                  <span className="weight-checkpoint-date tabular-nums">{pt.date}</span>
                  <span className="weight-checkpoint-val tabular-nums">
                    {formatWeightKg(pt.weightKg)}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedPoint ? (
            <div
              className="weight-detail-drawer"
              role="region"
              aria-label={`Detalle de la consulta: ${selectedPoint.label}`}
            >
              <div className="weight-detail-head">
                <div>
                  <p className="weight-detail-kicker tabular-nums">
                    <span>{selectedPoint.date}</span>
                    {selectedPoint.typeLabel ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{selectedPoint.typeLabel}</span>
                      </>
                    ) : null}
                    {selectedPoint.clinic ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{selectedPoint.clinic}</span>
                      </>
                    ) : null}
                  </p>
                  <h3 className="weight-detail-title">{selectedPoint.label}</h3>
                </div>
                <button
                  type="button"
                  className="pp-btn alt weight-detail-close"
                  aria-label="Cerrar detalle de consulta"
                  onClick={() => setActiveKey(null)}
                >
                  <X size={15} aria-hidden="true" />
                  Cerrar
                </button>
              </div>

              <div className="weight-detail-metrics tabular-nums">
                <span>
                  Peso registrado: <strong>{formatWeightKg(selectedPoint.weightKg)}</strong>
                </span>
                {selectedStepDelta !== null ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      Variación vs medición anterior:{' '}
                      <strong>
                        {selectedStepDelta > 0
                          ? `+${selectedStepDelta} kg`
                          : `${selectedStepDelta} kg`}
                      </strong>
                    </span>
                  </>
                ) : null}
                {selectedPoint.statusLabel ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{selectedPoint.statusLabel}</span>
                  </>
                ) : null}
              </div>

              {selectedPoint.notes ? (
                <p className="weight-detail-notes">{selectedPoint.notes}</p>
              ) : (
                <p className="muted weight-detail-notes">
                  {selectedPoint.isBaseline
                    ? 'Peso registrado en el perfil inicial de la mascota.'
                    : 'Sin notas clínicas adicionales registradas en esta consulta.'}
                </p>
              )}

              {selectedPoint.followUp ? (
                <p className="weight-detail-followup tabular-nums">
                  <CalendarDays size={14} aria-hidden="true" />
                  Próximo control programado: <strong>{selectedPoint.followUp}</strong>
                </p>
              ) : null}

              <div className="controls">
                {canEditWeight && onEditConsultation && !selectedPoint.isBaseline && selectedPoint.entryKey ? (
                  <button
                    type="button"
                    className="pp-btn"
                    onClick={() => onEditConsultation(selectedPoint)}
                  >
                    <Pencil size={15} aria-hidden="true" />
                    Editar consulta
                  </button>
                ) : null}
                {!selectedPoint.isBaseline && onInspectInTimeline ? (
                  <button
                    type="button"
                    className="pp-btn alt"
                    onClick={() => onInspectInTimeline(selectedPoint)}
                  >
                    <Activity size={15} aria-hidden="true" />
                    {embedded ? 'Ubicar en línea cronológica' : 'Ver en Historial de salud'}
                  </button>
                ) : null}
              </div>
            </div>
          ) : (
            <p className="muted weight-timeline-hint">
              Selecciona cualquier punto de la gráfica o de la barra cronológica para ver clínica, notas y seguimiento de la consulta.
            </p>
          )}

          {monthlyStats.length > 0 ? (
            <div
              className="weight-monthly-panel"
              role="region"
              aria-labelledby="weightMonthlyTitle"
            >
              <div className="weight-monthly-head">
                <div>
                  <h4 id="weightMonthlyTitle" className="weight-monthly-title">
                    <BarChart3 size={16} aria-hidden="true" />
                    Distribución porcentual mensual
                  </h4>
                  <p className="muted weight-monthly-sub">
                    Concentración de registros por mes junto con el promedio de peso y variación porcentual respecto al mes anterior.
                  </p>
                </div>
                <div
                  className="weight-monthly-modes"
                  role="group"
                  aria-label="Modo de visualización mensual del peso"
                >
                  {(
                    [
                      { id: 'distribution', label: 'Distribución %' },
                      { id: 'average', label: 'Promedio kg' },
                      { id: 'variation', label: 'Variación %' },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      className={`pp-btn weight-monthly-mode-btn ${monthlyView === mode.id ? '' : 'alt'}`}
                      aria-pressed={monthlyView === mode.id}
                      onClick={() => setMonthlyView(mode.id)}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="weight-monthly-summary-grid">
                <div className="weight-monthly-stat">
                  <span className="weight-monthly-stat-label">Meses cubiertos</span>
                  <strong className="tabular-nums">{monthlySummary.monthsCount}</strong>
                  <span className="muted weight-monthly-stat-sub tabular-nums">
                    {monthlySummary.totalRecords}{' '}
                    {monthlySummary.totalRecords === 1 ? 'pesaje' : 'pesajes'} en el período
                  </span>
                </div>
                <div className="weight-monthly-stat">
                  <span className="weight-monthly-stat-label">Mayor participación</span>
                  <strong className="tabular-nums">
                    {monthlySummary.peakMonth
                      ? `${monthlySummary.peakMonth.label} · ${monthlySummary.peakMonth.sharePercent.toFixed(1)}%`
                      : '—'}
                  </strong>
                  <span className="muted weight-monthly-stat-sub tabular-nums">
                    {monthlySummary.peakMonth
                      ? `${monthlySummary.peakMonth.count} ${monthlySummary.peakMonth.count === 1 ? 'registro' : 'registros'}`
                      : 'Sin datos'}
                  </span>
                </div>
                <div className="weight-monthly-stat">
                  <span className="weight-monthly-stat-label">Variación acumulada</span>
                  <strong className="tabular-nums weight-monthly-trend-val">
                    {monthlySummary.overallChangePercent !== null ? (
                      <>
                        {monthlySummary.overallChangePercent > 0 ? (
                          <TrendingUp size={15} aria-hidden="true" />
                        ) : monthlySummary.overallChangePercent < 0 ? (
                          <TrendingDown size={15} aria-hidden="true" />
                        ) : null}
                        {formatSignedPercent(monthlySummary.overallChangePercent)}
                      </>
                    ) : (
                      'Mes base'
                    )}
                  </strong>
                  <span className="muted weight-monthly-stat-sub tabular-nums">
                    {monthlySummary.minMonthlyAvgKg !== null && monthlySummary.maxMonthlyAvgKg !== null
                      ? `Promedio entre ${formatWeightKg(monthlySummary.minMonthlyAvgKg)} y ${formatWeightKg(monthlySummary.maxMonthlyAvgKg)}`
                      : 'Un mes registrado'}
                  </span>
                </div>
              </div>

              <div
                className="weight-monthly-chart-wrap"
                aria-label={`Gráfico de distribución porcentual mensual del peso de ${petName}`}
              >
                <ResponsiveContainer width="100%" height={248}>
                  <ComposedChart
                    data={monthlyStats}
                    margin={{ top: 20, right: monthlyView === 'distribution' ? 14 : 16, left: -8, bottom: 4 }}
                  >
                    <CartesianGrid stroke={palette.grid} strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: palette.tick, fontSize: 12 }}
                      tickLine={false}
                      axisLine={{ stroke: palette.axis }}
                    />
                    {monthlyView === 'distribution' ? (
                      <>
                        <YAxis
                          yAxisId="pct"
                          tick={{ fill: palette.tick, fontSize: 12 }}
                          tickLine={false}
                          axisLine={false}
                          unit="%"
                          domain={[0, 100]}
                          width={46}
                        />
                        <YAxis
                          yAxisId="kg"
                          orientation="right"
                          tick={{ fill: palette.tick, fontSize: 11 }}
                          tickLine={false}
                          axisLine={false}
                          unit=" kg"
                          width={48}
                          domain={[
                            (dataMin: number) => Math.max(0, Math.floor((dataMin - 1) * 10) / 10),
                            (dataMax: number) => Math.ceil((dataMax + 1) * 10) / 10,
                          ]}
                        />
                      </>
                    ) : monthlyView === 'average' ? (
                      <YAxis
                        yAxisId="kg"
                        tick={{ fill: palette.tick, fontSize: 12 }}
                        tickLine={false}
                        axisLine={false}
                        unit=" kg"
                        width={52}
                        domain={[
                          (dataMin: number) => Math.max(0, Math.floor((dataMin - 1) * 10) / 10),
                          (dataMax: number) => Math.ceil((dataMax + 1) * 10) / 10,
                        ]}
                      />
                    ) : (
                      <YAxis
                        yAxisId="var"
                        tick={{ fill: palette.tick, fontSize: 12 }}
                        tickLine={false}
                        axisLine={false}
                        unit="%"
                        width={48}
                      />
                    )}
                    <Tooltip
                      content={<MonthlyWeightTooltip palette={palette} />}
                      cursor={{ fill: isDark ? 'rgba(90, 184, 144, 0.08)' : 'rgba(31, 122, 104, 0.06)' }}
                    />
                    {monthlyView === 'distribution' ? (
                      <>
                        <Bar
                          yAxisId="pct"
                          dataKey="sharePercent"
                          name="Distribución mensual (%)"
                          radius={[8, 8, 0, 0]}
                          maxBarSize={48}
                          isAnimationActive={false}
                          onClick={(entry) => {
                            const payload = (entry as unknown as MonthlyWeightStat | undefined);
                            if (payload?.latestPointKey) {
                              setActiveKey(activeKey === payload.latestPointKey ? null : payload.latestPointKey);
                            }
                          }}
                        >
                          {monthlyStats.map((entry) => (
                            <Cell
                              key={entry.monthKey}
                              cursor="pointer"
                              fill={
                                activeKey === entry.latestPointKey
                                  ? palette.barHighlight
                                  : palette.barPrimary
                              }
                            />
                          ))}
                          <LabelList
                            dataKey="sharePercent"
                            position="top"
                            formatter={(val: unknown) =>
                              typeof val === 'number' ? `${val.toFixed(1)}%` : String(val ?? '')
                            }
                            style={{ fill: palette.tick, fontSize: 11, fontWeight: 700 }}
                          />
                        </Bar>
                        <Line
                          yAxisId="kg"
                          type="monotone"
                          dataKey="avgWeightKg"
                          name="Peso promedio (kg)"
                          stroke={palette.selectedFill}
                          strokeWidth={2.4}
                          isAnimationActive={false}
                          dot={{ r: 4, fill: palette.selectedFill, stroke: palette.dotStroke, strokeWidth: 1.5 }}
                        />
                      </>
                    ) : monthlyView === 'average' ? (
                      <Bar
                        yAxisId="kg"
                        dataKey="avgWeightKg"
                        name="Peso promedio (kg)"
                        radius={[8, 8, 0, 0]}
                        maxBarSize={48}
                        isAnimationActive={false}
                        onClick={(entry) => {
                          const payload = (entry as unknown as MonthlyWeightStat | undefined);
                          if (payload?.latestPointKey) {
                            setActiveKey(activeKey === payload.latestPointKey ? null : payload.latestPointKey);
                          }
                        }}
                      >
                        {monthlyStats.map((entry) => (
                          <Cell
                            key={entry.monthKey}
                            cursor="pointer"
                            fill={
                              activeKey === entry.latestPointKey
                                ? palette.barHighlight
                                : palette.barPrimary
                            }
                          />
                        ))}
                        <LabelList
                          dataKey="avgWeightKg"
                          position="top"
                          formatter={(val: unknown) =>
                            typeof val === 'number' ? `${Number(val.toFixed(1))} kg` : String(val ?? '')
                          }
                          style={{ fill: palette.tick, fontSize: 11, fontWeight: 700 }}
                        />
                      </Bar>
                    ) : (
                      <>
                        <ReferenceLine yAxisId="var" y={0} stroke={palette.axis} strokeWidth={1.5} />
                        <Bar
                          yAxisId="var"
                          dataKey={(row: MonthlyWeightStat) => row.changeFromPrevPercent ?? 0}
                          name="Variación mensual (%)"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={48}
                          isAnimationActive={false}
                        >
                          {monthlyStats.map((entry) => (
                            <Cell
                              key={entry.monthKey}
                              fill={
                                entry.changeFromPrevPercent === null || entry.changeFromPrevPercent === 0
                                  ? palette.barNeutral
                                  : entry.changeFromPrevPercent > 0
                                  ? palette.barPositive
                                  : palette.barNegative
                              }
                            />
                          ))}
                          <LabelList
                            dataKey={(row: MonthlyWeightStat) =>
                              row.changeFromPrevPercent === null
                                ? 'Base'
                                : `${row.changeFromPrevPercent > 0 ? '+' : ''}${row.changeFromPrevPercent.toFixed(1)}%`
                            }
                            position="top"
                            style={{ fill: palette.tick, fontSize: 11, fontWeight: 700 }}
                          />
                        </Bar>
                      </>
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

              <div
                className="weight-monthly-breakdown"
                role="list"
                aria-label="Resumen porcentual por mes"
              >
                {monthlyStats.map((stat) => {
                  const isSelected = activeKey === stat.latestPointKey;
                  const deltaClass =
                    stat.changeFromPrevPercent === null || stat.changeFromPrevPercent === 0
                      ? 'is-neutral'
                      : stat.changeFromPrevPercent > 0
                      ? 'is-up'
                      : 'is-down';
                  return (
                    <button
                      key={stat.monthKey}
                      type="button"
                      className={`weight-monthly-row${isSelected ? ' is-selected' : ''}`}
                      aria-pressed={isSelected}
                      onClick={() => setActiveKey(isSelected ? null : stat.latestPointKey)}
                    >
                      <div className="weight-monthly-row-top">
                        <span className="weight-monthly-row-label">{stat.fullLabel}</span>
                        <span className={`weight-monthly-row-delta tabular-nums ${deltaClass}`}>
                          {formatSignedPercent(stat.changeFromPrevPercent)}
                        </span>
                      </div>
                      <div className="weight-monthly-progress-track" aria-hidden="true">
                        <div
                          className="weight-monthly-progress-fill"
                          style={{ width: `${Math.min(100, Math.max(2, stat.sharePercent))}%` }}
                        />
                      </div>
                      <div className="weight-monthly-row-meta tabular-nums">
                        <span>
                          <strong>{stat.sharePercent.toFixed(1)}%</strong> · {stat.count}{' '}
                          {stat.count === 1 ? 'registro' : 'registros'}
                        </span>
                        <span>
                          Prom. <strong>{formatWeightKg(stat.avgWeightKg)}</strong>
                          {stat.minWeightKg !== stat.maxWeightKg
                            ? ` (${formatWeightKg(stat.minWeightKg)}–${formatWeightKg(stat.maxWeightKg)})`
                            : ''}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </>
      )}
    </WrapperTag>
  );
}
