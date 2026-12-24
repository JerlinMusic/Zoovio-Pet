import '../zoovio-intelligence.css';
import React, { useMemo, useState } from 'react';
import { BarChart3, Download, ShieldCheck } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  buildClinicAnalytics,
  buildClinicAnalyticsCsv,
  type AnalyticsRangeDays,
} from '../../lib/zoovioIntelligence';
import type { Appointment, MedicationPlan } from '../../types/zoovioPet';

interface ZoovioAnalyticsPanelProps {
  appointments: Appointment[];
  activeMedPlans?: MedicationPlan[];
}

const PIE_COLORS = ['#006e65', '#39205d', '#356ca4', '#956111', '#ad424a'];

const RANGE_OPTIONS: Array<{ value: AnalyticsRangeDays; label: string }> = [
  { value: 30, label: '30 días' },
  { value: 90, label: '90 días' },
  { value: 365, label: '12 meses' },
  { value: 'all', label: 'Todo' },
];

export const ZoovioAnalyticsPanel: React.FC<ZoovioAnalyticsPanelProps> = ({
  appointments,
  activeMedPlans,
}) => {
  const [rangeDays, setRangeDays] = useState<AnalyticsRangeDays>('all');
  const [exportNote, setExportNote] = useState('');

  const rangeLabel =
    RANGE_OPTIONS.find((opt) => opt.value === rangeDays)?.label || 'Todo';

  const report = useMemo(
    () => buildClinicAnalytics({ appointments, activeMedPlans, rangeDays }),
    [appointments, activeMedPlans, rangeDays]
  );

  const handleDownloadCsv = () => {
    const csv = buildClinicAnalyticsCsv(report, rangeLabel);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `zoovio-analytics-${rangeDays}-${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setExportNote('Reporte agregado exportado en CSV sin datos personales individuales.');
    window.setTimeout(() => setExportNote(''), 3500);
  };

  return (
    <section className="card zi-panel" aria-labelledby="zoovioAnalyticsTitle">
      <div className="zi-header-bar">
        <div>
          <span className="zi-eyebrow">Inteligencia empresarial · Datos agregados</span>
          <h3 id="zoovioAnalyticsTitle">
            <BarChart3 size={17} aria-hidden="true" /> Zoovio Analytics
          </h3>
        </div>
        <div className="zi-inline-actions">
          <div className="zi-segmented" role="tablist" aria-label="Rango temporal de analítica">
            {RANGE_OPTIONS.map((opt) => {
              const active = rangeDays === opt.value;
              return (
                <button
                  key={String(opt.value)}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`zi-seg-btn ${active ? 'is-active' : ''}`}
                  onClick={() => setRangeDays(opt.value)}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="pp-btn alt zi-btn-compact"
            onClick={handleDownloadCsv}
            disabled={report.totalAppointments === 0}
          >
            <Download size={14} aria-hidden="true" /> Exportar CSV agregado
          </button>
        </div>
      </div>

      <p className="zi-privacy-note">
        <ShieldCheck size={14} aria-hidden="true" />
        <span>
          Indicadores agregados para gestión clínica sin exponer nombres, historiales ni datos clínicos individuales.
        </span>
      </p>

      {exportNote ? (
        <p className="zi-status-feedback" role="status">
          {exportNote}
        </p>
      ) : null}

      <div className="zi-kpi-grid">
        <article className="zi-kpi-card">
          <span className="zi-kpi-label">Pacientes atendidos</span>
          <strong className="zi-kpi-value tabular-nums">{report.patientsServed}</strong>
          <span className="zi-kpi-sub tabular-nums">
            {report.totalAppointments} citas · {report.completedRate}% completadas
          </span>
        </article>
        <article className="zi-kpi-card">
          <span className="zi-kpi-label">Seguimiento de pacientes</span>
          <strong className="zi-kpi-value tabular-nums">{report.followUpRate}%</strong>
          <span className="zi-kpi-sub tabular-nums">
            {report.returningPatientsCount} paciente(s) con 2 o más citas
          </span>
        </article>
        <article className="zi-kpi-card">
          <span className="zi-kpi-label">Productividad</span>
          <strong className="zi-kpi-value tabular-nums">{report.productivityPerDay} citas/día</strong>
          <span className="zi-kpi-sub tabular-nums">
            Confirmación: {report.confirmationRate}%
          </span>
        </article>
        <article className="zi-kpi-card">
          <span className="zi-kpi-label">Canceladas / Inasistencias</span>
          <strong className="zi-kpi-value tabular-nums">
            {report.cancelledCount} / {report.noShowCount}
          </strong>
          <span className="zi-kpi-sub tabular-nums">
            {report.cancellationRate}% cancel. · {report.noShowRate}% posible inasist.
          </span>
        </article>
        <article className="zi-kpi-card">
          <span className="zi-kpi-label">Cierre documentado</span>
          <strong className="zi-kpi-value tabular-nums">{report.documentedClosureRate}%</strong>
          <span className="zi-kpi-sub tabular-nums">
            {report.activePlansCount} plan(es) de tratamiento activos
          </span>
        </article>
        <article className="zi-kpi-card">
          <span className="zi-kpi-label">Calidad y continuidad</span>
          <strong className="zi-kpi-value tabular-nums">{report.qualityContinuityScore}/100</strong>
          <span className="zi-kpi-sub">Índice compuesto operativo</span>
        </article>
      </div>

      {report.totalAppointments > 0 ? (
        <>
          <div className="zi-chart-grid">
            <div className="zi-chart-card">
              <h4>Consultas por especialidad</h4>
              <div style={{ width: '100%', height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={report.consultationsBySpecialty.slice(0, 6)}
                    margin={{ top: 8, right: 12, left: -12, bottom: 24 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis
                      dataKey="specialty"
                      tick={{ fontSize: 10 }}
                      angle={-15}
                      textAnchor="end"
                      interval={0}
                    />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Citas" fill="#006e65" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="zi-chart-card">
              <h4>Demanda por día de la semana</h4>
              <div style={{ width: '100%', height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={report.weekdayLoad}
                    margin={{ top: 8, right: 12, left: -12, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Citas" fill="#356ca4" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="zi-chart-card">
              <h4>Distribución de estado y continuidad</h4>
              <div style={{ width: '100%', height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={report.statusBreakdown}
                      dataKey="count"
                      nameKey="label"
                      cx="50%"
                      cy="50%"
                      outerRadius={74}
                      label={({ name, value }) => `${name}: ${value}`}
                    >
                      {report.statusBreakdown.map((entry, idx) => (
                        <Cell key={entry.status} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="zi-table-wrap">
            <h4>Productividad y cierre por especialidad ({rangeLabel})</h4>
            <table className="zi-table" aria-label="Productividad por especialidad">
              <thead>
                <tr>
                  <th scope="col">Especialidad</th>
                  <th scope="col">Citas</th>
                  <th scope="col">Participación</th>
                  <th scope="col">Completadas</th>
                  <th scope="col">Tasa de cierre</th>
                </tr>
              </thead>
              <tbody>
                {report.consultationsBySpecialty.map((row) => (
                  <tr key={row.specialty}>
                    <td>{row.specialty}</td>
                    <td className="tabular-nums">{row.count}</td>
                    <td className="tabular-nums">{row.sharePct}%</td>
                    <td className="tabular-nums">{row.completed}</td>
                    <td className="tabular-nums">{row.completionPct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p className="muted zi-empty-copy">
          Aún no hay suficientes citas en el periodo ({rangeLabel}) para generar gráficos agregados.
        </p>
      )}
    </section>
  );
};
