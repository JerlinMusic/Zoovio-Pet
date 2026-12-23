import React from 'react';
import { CalendarDays } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export interface WeightChartPoint {
  key: string;
  date: string;
  label: string;
  weightKg: number;
  entryKey?: string;
  entryId?: string;
  clinic?: string;
  notes?: string;
  followUp?: string;
  statusLabel?: string;
  typeLabel?: string;
  isBaseline?: boolean;
}

interface PetWeightChartProps {
  points: WeightChartPoint[];
  deltaKg: number | null;
  theme?: 'light' | 'dark';
  selectedKey?: string | null;
  onSelectPoint?: (point: WeightChartPoint) => void;
}

const weightFormatter = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 });
function formatWeightLabel(weight: number): string {
  return `${weightFormatter.format(weight)} kg`;
}

interface CustomWeightTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: WeightChartPoint }>;
  interactive: boolean;
}

const CustomWeightTooltip: React.FC<CustomWeightTooltipProps> = ({
  active,
  payload,
  interactive,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="pet-weight-tooltip" role="status">
      <div className="pet-weight-tooltip-date tabular-nums">
        <CalendarDays size={12} aria-hidden="true" />
        <span>{point.date}</span>
        {point.typeLabel ? (
          <>
            <span aria-hidden="true">·</span>
            <span>{point.typeLabel}</span>
          </>
        ) : null}
      </div>
      <strong className="pet-weight-tooltip-title">{point.label}</strong>
      <div className="pet-weight-tooltip-weight tabular-nums">
        Peso registrado: <strong>{formatWeightLabel(point.weightKg)}</strong>
      </div>
      {point.clinic ? (
        <div className="pet-weight-tooltip-meta">{point.clinic}</div>
      ) : null}
      {interactive ? (
        <div className="pet-weight-tooltip-hint">Clic para resaltar en línea de tiempo</div>
      ) : null}
    </div>
  );
};

const PetWeightChartBase: React.FC<PetWeightChartProps> = ({
  points,
  deltaKg,
  theme = 'light',
  selectedKey = null,
  onSelectPoint,
}) => {
  const isDark = theme === 'dark';
  const palette = isDark
    ? {
        grid: '#273e34',
        tick: '#a6bfb2',
        axis: '#273e34',
        line: '#5ab890',
        dotFill: '#5ab890',
        dotStroke: '#13211b',
        activeDotFill: '#f4c868',
        selectedRing: 'rgba(244, 200, 104, 0.28)',
        refLine: 'rgba(244, 200, 104, 0.55)',
      }
    : {
        grid: '#e4ebe4',
        tick: '#486357',
        axis: '#dce4da',
        line: '#225643',
        dotFill: '#225643',
        dotStroke: '#ffffff',
        activeDotFill: '#d97706',
        selectedRing: 'rgba(217, 119, 6, 0.22)',
        refLine: 'rgba(217, 119, 6, 0.55)',
      };

  const datesByKey = React.useMemo(() => new Map(points.map(point => [point.key, point.date])), [points]);
  const selectedPoint = selectedKey ? points.find((pt) => pt.key === selectedKey) || null : null;

  if (points.length === 0) {
    return (
      <div className="weight-chart-section">
        <p className="weight-chart-title">Historial de peso</p>
        <p className="muted weight-chart-empty">
          Registra el peso al crear la mascota o en una consulta para ver su gráfica de crecimiento.
        </p>
      </div>
    );
  }

  return (
    <div className="weight-chart-section">
      <div className="weight-chart-header">
        <p className="weight-chart-title">Historial de peso</p>
        {deltaKg !== null ? (
          <span className="weight-chart-delta" aria-label={`Variación de peso: ${deltaKg > 0 ? "+" : ""}${formatWeightLabel(deltaKg)}`}>
            Variación: {deltaKg > 0 ? "+" : ""}{formatWeightLabel(deltaKg)}
          </span>
        ) : null}
      </div>

      <p className="weight-chart-meta muted">{points.length} {points.length === 1 ? "registro" : "registros"} de peso</p>
      <div className="weight-chart-box" aria-label="Gráfica de evolución de peso en kilogramos">
        <ResponsiveContainer width="100%" height={164} minWidth={0}>
          <LineChart data={points} margin={{ top: 10, right: 12, left: -18, bottom: 2 }}>
            <CartesianGrid stroke={palette.grid} strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="key"
              tickFormatter={(key: string) => datesByKey.get(key) || ""}
              tick={{ fill: palette.tick, fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: palette.axis }}
            />
            <YAxis
              tick={{ fill: palette.tick, fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              domain={[
                (dataMin: number) => Math.max(0, Math.floor((dataMin - 1) * 10) / 10),
                (dataMax: number) => Math.ceil((dataMax + 1) * 10) / 10,
              ]}
              width={44}
            />
            {selectedPoint ? (
              <ReferenceLine
                x={selectedPoint.key}
                stroke={palette.refLine}
                strokeDasharray="4 3"
                strokeWidth={1.5}
              />
            ) : null}
            <Tooltip
              cursor={{ stroke: palette.line, strokeWidth: 1, strokeDasharray: '4 4' }}
              content={<CustomWeightTooltip interactive={Boolean(onSelectPoint)} />}
            />
            <Line
              type="monotone"
              dataKey="weightKg"
              stroke={palette.line}
              strokeWidth={2.5}
              dot={(dotProps) => {
                const pt = dotProps.payload as WeightChartPoint | undefined;
                if (!pt || typeof dotProps.cx !== 'number' || typeof dotProps.cy !== 'number') {
                  return <g key={`empty-${dotProps.index}`} />;
                }
                const isSelected = selectedKey === pt.key;
                return (
                  <g
                    key={pt.key}
                    role={onSelectPoint ? 'button' : undefined}
                    tabIndex={onSelectPoint ? 0 : undefined}
                    aria-label={`${pt.date}: ${pt.label}, ${formatWeightLabel(pt.weightKg)}`}
                    className={onSelectPoint ? 'pet-weight-dot-btn' : undefined}
                    onClick={() => onSelectPoint?.(pt)}
                    onKeyDown={(e) => {
                      if (!onSelectPoint) return;
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectPoint(pt);
                      }
                    }}
                  >
                    {onSelectPoint ? (
                      <circle cx={dotProps.cx} cy={dotProps.cy} r={12} fill="transparent" />
                    ) : null}
                    {isSelected ? (
                      <circle
                        cx={dotProps.cx}
                        cy={dotProps.cy}
                        r={10.5}
                        fill={palette.selectedRing}
                      />
                    ) : null}
                    <circle
                      cx={dotProps.cx}
                      cy={dotProps.cy}
                      r={isSelected ? 6.5 : 4.2}
                      fill={isSelected ? palette.activeDotFill : palette.dotFill}
                      stroke={palette.dotStroke}
                      strokeWidth={2}
                    />
                  </g>
                );
              }}
              activeDot={{
                r: 7,
                fill: palette.activeDotFill,
                stroke: palette.dotStroke,
                strokeWidth: 2,
                cursor: onSelectPoint ? 'pointer' : 'default',
                onClick: (_event, payload) => {
                  const pt = (payload as { payload?: WeightChartPoint } | undefined)?.payload;
                  if (pt) onSelectPoint?.(pt);
                },
              }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="weight-chart-list muted" role="list" aria-label="Registros de peso en línea de tiempo">
        {points.map((point) => {
          const isSelected = selectedKey === point.key;
          if (onSelectPoint) {
            return (
              <button
                key={point.key}
                type="button"
                className={`weight-chart-row is-interactive ${isSelected ? 'is-selected' : ''}`}
                aria-pressed={isSelected}
                onClick={() => onSelectPoint(point)}
              >
                <span className="weight-chart-row-meta">
                  <span className="tabular-nums">{point.date}</span>
                  <span className="weight-chart-row-title">{point.label}</span>
                </span>
                <span className="weight-chart-value">{formatWeightLabel(point.weightKg)}</span>
              </button>
            );
          }
          return (
            <div key={point.key} className={`weight-chart-row ${isSelected ? 'is-selected' : ''}`}>
              <span className="weight-chart-row-meta">
                <span className="tabular-nums">{point.date}</span>
                <span className="weight-chart-row-title">{point.label}</span>
              </span>
              <span className="weight-chart-value">{formatWeightLabel(point.weightKg)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const PetWeightChart = React.memo(PetWeightChartBase);
