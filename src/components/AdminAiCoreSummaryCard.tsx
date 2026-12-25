import React, { useCallback, useEffect, useState } from 'react';
import { Activity, RefreshCw, ShieldCheck } from 'lucide-react';
import { auth } from '../lib/firebase';
import type { ZoovioAiCoreSummary, ZoovioAiFeature } from '../lib/zoovioAiCore';

const FEATURE_LABELS: Record<ZoovioAiFeature, string> = {
  petbot_chat: 'PetBot IA',
  chat_assistant: 'Asistente general',
  document_analysis: 'Digitalización OCR',
  intelligence_analyze: 'Zoovio Intelligence',
  exam_analysis: 'Análisis de exámenes',
  voice_transcribe: 'Transcripción de voz',
  market_ai: 'Zoovio Market IA',
};

const OUTCOME_LABELS = {
  success: 'Correcto',
  fallback: 'Respaldo',
  error: 'Error',
  quota_blocked: 'Límite',
} as const;

export const AdminAiCoreSummaryCard: React.FC = () => {
  const [summary, setSummary] = useState<ZoovioAiCoreSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const user = auth.currentUser;
      if (!user) {
        setError('Inicia sesión como administrador para consultar Zoovio AI Core.');
        return;
      }
      const token = await user.getIdToken();
      const response = await fetch('/api/admin/ai-core-summary', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: 'no-store',
      });
      if (!response.ok) {
        setError(
          response.status === 403
            ? 'Tu cuenta no tiene permisos para consultar el resumen interno de IA.'
            : 'No se pudo cargar la supervisión de Zoovio AI Core.'
        );
        return;
      }
      const data = (await response.json()) as ZoovioAiCoreSummary;
      setSummary(data);
    } catch {
      setError('No se pudo conectar con el servidor para consultar Zoovio AI Core.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const featureRows = summary
    ? (Object.entries(summary.byFeature) as Array<[ZoovioAiFeature, ZoovioAiCoreSummary['byFeature'][ZoovioAiFeature]]>)
    : [];

  return (
    <section
      className="card"
      aria-labelledby="adminAiCoreTitle"
      style={{ marginTop: '1.25rem', display: 'grid', gap: '1rem' }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
        <div style={{ display: 'grid', gap: '0.25rem' }}>
          <span className="active-pet-kicker">Zoovio AI Core · Modo Zero Cost ($0 COP)</span>
          <h2
            id="adminAiCoreTitle"
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0, fontSize: '1.1rem' }}
          >
            <Activity size={18} aria-hidden="true" />
            <span>Supervisión interna de IA</span>
          </h2>
          <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }}>
            Métricas agregadas en memoria del día UTC actual. No almacena prompts, datos personales ni texto clínico.
          </p>
        </div>

        <button
          type="button"
          className="pp-btn alt"
          onClick={() => void loadSummary()}
          disabled={loading}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
        >
          <RefreshCw size={14} aria-hidden="true" />
          <span>{loading ? 'Actualizando…' : 'Actualizar'}</span>
        </button>
      </div>

      {error ? (
        <p className="muted" role="alert" style={{ margin: 0 }}>
          {error}
        </p>
      ) : null}

      {!error && summary ? (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))',
              gap: '0.75rem',
            }}
          >
            <div className="card" style={{ padding: '0.75rem' }}>
              <span className="muted" style={{ fontSize: '0.75rem' }}>Solicitudes hoy ({summary.dateUtc})</span>
              <strong style={{ display: 'block', fontSize: '1.25rem' }}>
                {summary.totalRequests} / {summary.softDailyLimit}
              </strong>
            </div>
            <div className="card" style={{ padding: '0.75rem' }}>
              <span className="muted" style={{ fontSize: '0.75rem' }}>Cuota suave restante</span>
              <strong style={{ display: 'block', fontSize: '1.25rem' }}>{summary.remainingSoftQuota}</strong>
            </div>
            <div className="card" style={{ padding: '0.75rem' }}>
              <span className="muted" style={{ fontSize: '0.75rem' }}>Respaldos / errores</span>
              <strong style={{ display: 'block', fontSize: '1.25rem' }}>
                {summary.fallbackCount} / {summary.errorCount + summary.quotaBlockedCount}
              </strong>
            </div>
            <div className="card" style={{ padding: '0.75rem' }}>
              <span className="muted" style={{ fontSize: '0.75rem' }}>Estado de cuota</span>
              <strong style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.95rem', marginTop: '0.2rem' }}>
                <ShieldCheck size={15} aria-hidden="true" />
                {summary.quotaState === 'limit_reached'
                  ? 'Límite alcanzado'
                  : summary.quotaState === 'warning'
                    ? 'Alerta preventiva'
                    : 'Operación normal'}
              </strong>
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-card)' }}>
                  <th style={{ padding: '0.45rem 0.5rem' }}>Servicio</th>
                  <th style={{ padding: '0.45rem 0.5rem' }}>Total</th>
                  <th style={{ padding: '0.45rem 0.5rem' }}>Correctas</th>
                  <th style={{ padding: '0.45rem 0.5rem' }}>Respaldos</th>
                  <th style={{ padding: '0.45rem 0.5rem' }}>Errores</th>
                  <th style={{ padding: '0.45rem 0.5rem' }}>Límite</th>
                </tr>
              </thead>
              <tbody>
                {featureRows.map(([feature, stats]) => (
                  <tr key={feature} style={{ borderBottom: '1px solid var(--border-card)' }}>
                    <td style={{ padding: '0.45rem 0.5rem' }}>{FEATURE_LABELS[feature]}</td>
                    <td style={{ padding: '0.45rem 0.5rem' }}>{stats.requests}</td>
                    <td style={{ padding: '0.45rem 0.5rem' }}>{stats.successes}</td>
                    <td style={{ padding: '0.45rem 0.5rem' }}>{stats.fallbacks}</td>
                    <td style={{ padding: '0.45rem 0.5rem' }}>{stats.errors}</td>
                    <td style={{ padding: '0.45rem 0.5rem' }}>{stats.quotaBlocked}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ display: 'grid', gap: '0.4rem' }}>
            <strong style={{ fontSize: '0.88rem' }}>Últimos eventos técnicos (sin PII)</strong>
            {summary.recentEvents.length === 0 ? (
              <p className="muted" style={{ margin: 0, fontSize: '0.82rem' }}>
                Aún no se han registrado llamadas de IA en este día UTC.
              </p>
            ) : (
              <ul style={{ margin: 0, paddingLeft: '1.1rem', display: 'grid', gap: '0.25rem', fontSize: '0.82rem' }}>
                {summary.recentEvents.slice(0, 8).map((ev, index) => (
                  <li key={`${ev.timestampIso}-${ev.feature}-${index}`}>
                    {ev.timestampIso.slice(11, 19)} UTC · {FEATURE_LABELS[ev.feature]} · {OUTCOME_LABELS[ev.outcome]} ({ev.roleMode}, {ev.durationMs} ms)
                    {ev.errorCode ? ` · ${ev.errorCode}` : ''}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      ) : null}
    </section>
  );
};
