import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, CalendarCheck2, PieChart as PieChartIcon } from 'lucide-react';
import type { Appointment, ExamConfirmation, SharedPacket } from '../types/zoovioPet';

interface VetDashboardPanelProps {
  appointments: Appointment[];
  packets: SharedPacket[];
  examConfirmations: ExamConfirmation[];
  onGoToAgenda: () => void;
  onSeedPilot: () => Promise<void>;
  seeding: boolean;
}

type RangeFilter = '6m' | '12m' | 'all';
type StatusScope = 'atendidas' | 'activas' | 'todas';

interface MonthlyBucket {
  monthKey: string;
  label: string;
  completadas: number;
  confirmadas: number;
  pendientes: number;
  canceladas: number;
  total: number;
}

interface SpeciesBucket {
  species: string;
  citas: number;
  pacientesUnicos: number;
  porcentaje: number;
  color: string;
}

const MONTH_SHORT_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

const SPECIES_COLORS: Record<string, string> = {
  Perro: '#0F766E',
  Gato: '#0284C7',
  Conejo: '#7C3AED',
  Otro: '#D97706',
};

const FALLBACK_SPECIES_COLORS = ['#6366F1', '#059669', '#EA580C', '#64748B'];

function getMonthKey(dateStr: string): string | null {
  const match = /^(\d{4})-(\d{2})/.exec((dateStr || '').trim());
  if (!match) return null;
  return `${match[1]}-${match[2]}`;
}

function formatMonthShort(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const monthIdx = Number(monthStr) - 1;
  const monthLabel = MONTH_SHORT_ES[monthIdx] || monthStr;
  return `${monthLabel} ${yearStr.slice(2)}`;
}

function formatMonthLong(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const idx = Number(monthStr) - 1;
  const date = new Date(Number(yearStr), Math.max(0, idx), 1);
  if (Number.isNaN(date.getTime())) return monthKey;
  const label = new Intl.DateTimeFormat('es-CO', {
    month: 'long',
    year: 'numeric',
  }).format(date);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function addMonths(baseYear: number, baseMonthZero: number, offset: number): string {
  const d = new Date(baseYear, baseMonthZero + offset, 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function normalizeSpeciesLabel(raw: string): string {
  const clean = (raw || '').trim();
  if (!clean) return 'Otro';
  const lower = clean.toLowerCase();
  if (lower.startsWith('perr') || lower === 'canino') return 'Perro';
  if (lower.startsWith('gat') || lower === 'felino') return 'Gato';
  if (lower.startsWith('conej')) return 'Conejo';
  if (lower === 'otro') return 'Otro';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export function VetDashboardPanel({
  appointments,
  packets,
  examConfirmations,
  onGoToAgenda,
  onSeedPilot,
  seeding,
}: VetDashboardPanelProps) {
  const [rangeFilter, setRangeFilter] = useState<RangeFilter>('6m');
  const [statusScope, setStatusScope] = useState<StatusScope>('activas');

  // Filter appointments according to status scope
  const scopedAppointments = useMemo(() => {
    if (statusScope === 'atendidas') {
      return appointments.filter(
        (a) => a.status === 'completada' || a.status === 'confirmada'
      );
    }
    if (statusScope === 'activas') {
      return appointments.filter((a) => a.status !== 'cancelada');
    }
    return appointments;
  }, [appointments, statusScope]);

  // Determine anchor month (latest appointment month or current month) so pilot/future dates are included smoothly
  const anchorMonth = useMemo(() => {
    const now = new Date();
    const currentKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    let maxKey = currentKey;
    for (const appt of appointments) {
      const k = getMonthKey(appt.requestedDate);
      if (k && k > maxKey) maxKey = k;
    }
    const [y, m] = maxKey.split('-').map(Number);
    return { year: y, monthZero: m - 1, key: maxKey };
  }, [appointments]);

  // Filter appointments by selected month window
  const windowMonthKeys = useMemo(() => {
    if (rangeFilter === 'all') {
      const unique = new Set<string>();
      for (const a of scopedAppointments) {
        const k = getMonthKey(a.requestedDate);
        if (k) unique.add(k);
      }
      if (unique.size === 0) {
        return Array.from({ length: 6 }, (_, i) =>
          addMonths(anchorMonth.year, anchorMonth.monthZero, i - 5)
        );
      }
      return Array.from(unique).sort();
    }
    const count = rangeFilter === '6m' ? 6 : 12;
    return Array.from({ length: count }, (_, i) =>
      addMonths(anchorMonth.year, anchorMonth.monthZero, i - (count - 1))
    );
  }, [rangeFilter, scopedAppointments, anchorMonth]);

  const windowAppointments = useMemo(() => {
    const allowed = new Set(windowMonthKeys);
    return scopedAppointments.filter((a) => {
      const k = getMonthKey(a.requestedDate);
      return k ? allowed.has(k) : false;
    });
  }, [scopedAppointments, windowMonthKeys]);

  // Monthly volume series for Recharts BarChart
  const monthlyData: MonthlyBucket[] = useMemo(() => {
    const map = new Map<string, MonthlyBucket>();
    for (const key of windowMonthKeys) {
      map.set(key, {
        monthKey: key,
        label: formatMonthShort(key),
        completadas: 0,
        confirmadas: 0,
        pendientes: 0,
        canceladas: 0,
        total: 0,
      });
    }

    for (const appt of windowAppointments) {
      const key = getMonthKey(appt.requestedDate);
      if (!key) continue;
      const bucket = map.get(key);
      if (!bucket) continue;

      bucket.total += 1;
      if (appt.status === 'completada') {
        bucket.completadas += 1;
      } else if (appt.status === 'confirmada') {
        bucket.confirmadas += 1;
      } else if (appt.status === 'cancelada') {
        bucket.canceladas += 1;
      } else {
        bucket.pendientes += 1;
      }
    }

    return Array.from(map.values());
  }, [windowMonthKeys, windowAppointments]);

  // Species distribution series for Recharts PieChart
  const speciesData: SpeciesBucket[] = useMemo(() => {
    const counts = new Map<string, { citas: number; petIds: Set<string> }>();
    for (const appt of windowAppointments) {
      const label = normalizeSpeciesLabel(appt.petSpecies);
      const entry = counts.get(label) || { citas: 0, petIds: new Set<string>() };
      entry.citas += 1;
      if (appt.petId) entry.petIds.add(appt.petId);
      counts.set(label, entry);
    }

    const total = windowAppointments.length;
    let fallbackIdx = 0;

    return Array.from(counts.entries())
      .map(([species, info]) => {
        const assignedColor =
          SPECIES_COLORS[species] ||
          FALLBACK_SPECIES_COLORS[fallbackIdx++ % FALLBACK_SPECIES_COLORS.length];
        return {
          species,
          citas: info.citas,
          pacientesUnicos: info.petIds.size,
          porcentaje: total > 0 ? Math.round((info.citas / total) * 100) : 0,
          color: assignedColor,
        };
      })
      .sort((a, b) => b.citas - a.citas);
  }, [windowAppointments]);

  // Summary metrics
  const summaryStats = useMemo(() => {
    const totalWindow = windowAppointments.length;
    const completedCount = windowAppointments.filter((a) => a.status === 'completada').length;
    const confirmedCount = windowAppointments.filter((a) => a.status === 'confirmada').length;
    const activeMonths = Math.max(1, monthlyData.length);
    const avgMonthly = (totalWindow / activeMonths).toFixed(1);
    const fulfillmentRate =
      totalWindow > 0
        ? Math.round(((completedCount + confirmedCount) / totalWindow) * 100)
        : 0;
    const uniquePatients = new Set(windowAppointments.map((a) => a.petId).filter(Boolean)).size;
    const topSpecies = speciesData[0] || null;

    return {
      totalWindow,
      completedCount,
      confirmedCount,
      avgMonthly,
      fulfillmentRate,
      uniquePatients,
      topSpecies,
    };
  }, [windowAppointments, monthlyData.length, speciesData]);

  if (appointments.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-12 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center mx-auto">
          <BarChart3 className="w-6 h-6" />
        </div>
        <div className="space-y-1.5 max-w-md mx-auto">
          <h2 className="font-display text-xl font-bold text-slate-900">
            Tablero clínico sin datos de citas todavía
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Cuando tu clínica reciba o complete consultas veterinarias, aquí verás la evolución
            mensual de citas y la distribución por especie atendida.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={onGoToAgenda}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 transition-colors"
          >
            <CalendarCheck2 className="w-4 h-4" />
            Ir a la agenda
          </button>
          <button
            type="button"
            disabled={seeding}
            onClick={() => void onSeedPilot()}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors"
          >
            {seeding ? 'Cargando datos...' : 'Cargar datos de ejemplo'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Toolbar: Header & Interactive Filters */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-bold text-slate-900">
            Tablero de control clínico
          </h2>
          <p className="text-sm text-slate-600">
            Volumen mensual de consultas y distribución de especies atendidas en tu clínica.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Status Scope Filter */}
          <div
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200"
            role="group"
            aria-label="Filtrar estado de citas en el tablero"
          >
            {(
              [
                { id: 'activas', label: 'Activas' },
                { id: 'atendidas', label: 'Atendidas' },
                { id: 'todas', label: 'Todas' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusScope(opt.id)}
                className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  statusScope === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Time Window Filter */}
          <div
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200"
            role="group"
            aria-label="Seleccionar rango de meses"
          >
            {(
              [
                { id: '6m', label: '6 meses' },
                { id: '12m', label: '12 meses' },
                { id: 'all', label: 'Todo' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRangeFilter(opt.id)}
                className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  rangeFilter === opt.id
                    ? 'bg-white text-teal-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Operational KPI Strip (clean 1-level grid with tabular-nums) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Citas en el periodo</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums">
            {summaryStats.totalWindow}
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            {summaryStats.avgMonthly} citas / mes en promedio
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <p className="text-xs font-medium text-emerald-700">Confirmadas y completadas</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums">
            {summaryStats.fulfillmentRate}%
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            {summaryStats.completedCount} completadas · {summaryStats.confirmedCount} confirmadas
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <p className="text-xs font-medium text-teal-700">Especie con mayor demanda</p>
          <p className="text-2xl font-bold text-slate-900 truncate">
            {summaryStats.topSpecies ? summaryStats.topSpecies.species : '—'}
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            {summaryStats.topSpecies
              ? `${summaryStats.topSpecies.citas} citas (${summaryStats.topSpecies.porcentaje}%)`
              : 'Sin registros en el rango'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Pacientes y respaldo clínico</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums">
            {summaryStats.uniquePatients}
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            {packets.length} fichas · {examConfirmations.length} exámenes
          </p>
        </div>
      </div>

      {/* Main Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Chart 1: Monthly Appointments Volume */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base sm:text-lg font-bold text-slate-900">
                Volumen de citas mensuales
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Desglose por estado de agenda en cada mes calendario
              </p>
            </div>
            <BarChart3 className="w-5 h-5 text-teal-700 shrink-0" aria-hidden="true" />
          </div>

          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlyData}
                margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#475569', fontSize: 12 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#475569', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F1F5F9' }}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#0F172A',
                  }}
                  labelFormatter={(_, payload) => {
                    const key = payload?.[0]?.payload?.monthKey;
                    return key ? formatMonthLong(key) : '';
                  }}
                />
                <Legend
                  wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                  iconType="circle"
                />
                <Bar
                  dataKey="completadas"
                  name="Completadas"
                  stackId="citas"
                  fill="#0F766E"
                  radius={[0, 0, 0, 0]}
                />
                <Bar
                  dataKey="confirmadas"
                  name="Confirmadas"
                  stackId="citas"
                  fill="#16A34A"
                  radius={[0, 0, 0, 0]}
                />
                <Bar
                  dataKey="pendientes"
                  name="Por confirmar / Reprog."
                  stackId="citas"
                  fill="#D97706"
                  radius={statusScope === 'todas' ? [0, 0, 0, 0] : [4, 4, 0, 0]}
                />
                {statusScope === 'todas' ? (
                  <Bar
                    dataKey="canceladas"
                    name="Canceladas"
                    stackId="citas"
                    fill="#DC2626"
                    radius={[4, 4, 0, 0]}
                  />
                ) : null}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Chart 2: Species Distribution */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base sm:text-lg font-bold text-slate-900">
                Distribución de especies atendidas
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Participación por tipo de mascota en el periodo
              </p>
            </div>
            <PieChartIcon className="w-5 h-5 text-teal-700 shrink-0" aria-hidden="true" />
          </div>

          {speciesData.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-12 text-center space-y-2">
              <p className="text-sm font-medium text-slate-800">
                No hay citas en este filtro
              </p>
              <p className="text-xs text-slate-500 max-w-xs">
                Cambia el filtro de estado o amplía la ventana de meses para ver la distribución.
              </p>
            </div>
          ) : (
            <>
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={speciesData}
                      dataKey="citas"
                      nameKey="species"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={84}
                      paddingAngle={3}
                    >
                      {speciesData.map((entry) => (
                        <Cell key={entry.species} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #E2E8F0',
                        borderRadius: '12px',
                        fontSize: '12px',
                        color: '#0F172A',
                      }}
                      formatter={(value, name) => [`${value} citas`, String(name)]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="border-t border-slate-100 divide-y divide-slate-100">
                {speciesData.map((item) => (
                  <div
                    key={item.species}
                    className="py-2.5 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: item.color }}
                        aria-hidden="true"
                      />
                      <span className="font-medium text-slate-900 truncate">
                        {item.species}
                      </span>
                      <span className="text-xs text-slate-500 tabular-nums">
                        {item.pacientesUnicos}{' '}
                        {item.pacientesUnicos === 1 ? 'paciente' : 'pacientes'}
                      </span>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <span className="font-semibold text-slate-900">{item.citas}</span>
                      <span className="text-xs text-slate-500 ml-1.5">
                        ({item.porcentaje}%)
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Compact Monthly Summary Table */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Detalle mensual de agenda
            </h3>
            <p className="text-xs text-slate-500">
              Conteo consolidado por mes y acceso directo a la gestión de citas
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToAgenda}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 self-start sm:self-auto whitespace-nowrap"
          >
            <CalendarCheck2 className="w-3.5 h-3.5 text-teal-700" />
            Abrir agenda de citas
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-5">Mes</th>
                <th className="py-2.5 px-4 text-right">Completadas</th>
                <th className="py-2.5 px-4 text-right">Confirmadas</th>
                <th className="py-2.5 px-4 text-right">Pendientes</th>
                {statusScope === 'todas' ? (
                  <th className="py-2.5 px-4 text-right">Canceladas</th>
                ) : null}
                <th className="py-2.5 px-5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {monthlyData.map((row) => (
                <tr key={row.monthKey} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-5 font-medium text-slate-900">
                    {formatMonthLong(row.monthKey)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-teal-800">
                    {row.completadas}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700">
                    {row.confirmadas}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-700">
                    {row.pendientes}
                  </td>
                  {statusScope === 'todas' ? (
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-red-700">
                      {row.canceladas}
                    </td>
                  ) : null}
                  <td className="py-2.5 px-5 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {row.total}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
