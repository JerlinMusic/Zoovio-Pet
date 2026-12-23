import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, CalendarDays, Pencil, Plus, Scale, X } from 'lucide-react';
import { ClinicalPermissionAlert } from './ClinicalPermissionAlert';
import type { WeightChartPoint } from './PetWeightChart';

type RangeFilter = 'all' | '6m' | '12m';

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
        </>
      )}
    </WrapperTag>
  );
}
