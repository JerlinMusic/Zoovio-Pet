import '../zoovio-intelligence.css';
import React, { useMemo } from 'react';
import { BarChart3, ShieldCheck } from 'lucide-react';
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
import { buildClinicAnalytics } from '../../lib/zoovioIntelligence';
import type { Appointment, MedicationPlan } from '../../types/zoovioPet';

interface ZoovioAnalyticsPanelProps {
  appointments: Appointment[];
  activeMedPlans?: MedicationPlan[];
}

const PIE_COLORS = ['#006e65', '#39205d', '#356ca4', '#956111', '#ad424a'];

export const ZoovioAnalyticsPanel: React.FC<ZoovioAnalyticsPanelProps> = ({
  appointments,
  activeMedPlans,
}) => {
  const report = useMemo(
    () => buildClinicAnalytics({ appointments, activeMedPlans }),
    [appointments, activeMedPlans]
  );

  return (
    <section className="card zi-panel" aria-labelledby="zoovioAnalyticsTitle">
      <div className="zi-header-bar">
        <div>
          <span className="zi-eyebrow">Inteligencia empresarial · Datos agregados</span>
          <h3 id="zoovioAnalyticsTitle">
            <BarChart3 size={17} aria-hidden="true" /> Zoovio Analytics
          </h3>
        </div>
        <span className="zi-confidence-chip">
          <ShieldCheck size={13} aria-hidden="true" /> Sin exposición clínica individual
        </span>
      </div>

      <div className="zi-kpi-grid">
        <article className="zi-kpi-card">
          <span className="zi-kpi-label">Pacientes atendidos</span>
          <strong className="zi-kpi-value tabular-nums">{report.patientsServed}</strong>
          <span className="zi-kpi-sub">{report.totalAppointments} citas en el registro</span>
        </article>
        <article className="zi-kpi-card">
          <span className="zi-kpi-label">Seguimiento de pacientes</span>
          <strong className="zi-kpi-value tabular-nums">{report.followUpRate}%</strong>
          <span className="zi-kpi-sub">Con 2 o más citas registradas</span>
        </article>
        <article className="zi-kpi-card">
          <span className="zi-kpi-label">Productividad</span>
          <strong className="zi-kpi-value tabular-nums">{report.productivityPerDay} citas/día</strong>
          <span className="zi-kpi-sub">Confirmación: {report.confirmationRate}%</span>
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
          <span className="zi-kpi-label">Calidad y continuidad</span>
          <strong className="zi-kpi-value tabular-nums">{report.qualityContinuityScore}/100</strong>
          <span className="zi-kpi-sub">Índice compuesto operativo</span>
        </article>
      </div>

      {report.totalAppointments > 0 ? (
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
      ) : (
        <p className="muted" style={{ margin: 0 }}>
          Aún no hay suficientes citas para generar gráficos de tendencias agregadas.
        </p>
      )}
    </section>
  );
};
