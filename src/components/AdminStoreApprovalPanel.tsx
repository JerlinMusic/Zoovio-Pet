import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, PauseCircle, RefreshCw, Store, XCircle } from 'lucide-react';
import {
  decideAdminMarketProvider,
  fetchAdminMarketProviders,
  subscribeAdminMarketProviders,
} from '../market/marketApi';
import { MARKET_PROVIDER_STATUS_LABELS, type MarketProviderRecord, type MarketProviderStatus } from '../market/types';

interface AdminStoreApprovalPanelProps {
  getIdToken?: () => Promise<string | undefined | null>;
}

type StoreFilter = 'all' | 'pendiente_revision' | 'aprobado' | 'otros';

function sortStoreRequests(list: MarketProviderRecord[]): MarketProviderRecord[] {
  return [...list].sort((a, b) => {
    const aPending = a.status === 'pendiente_revision' ? 0 : 1;
    const bPending = b.status === 'pendiente_revision' ? 0 : 1;
    if (aPending !== bPending) return aPending - bPending;
    return (b.updatedAtIso || b.createdAtIso || '').localeCompare(a.updatedAtIso || a.createdAtIso || '');
  });
}

export const AdminStoreApprovalPanel: React.FC<AdminStoreApprovalPanelProps> = ({ getIdToken }) => {
  const [providers, setProviders] = useState<MarketProviderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<StoreFilter>('all');
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState('');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const loadProviders = async () => {
    setLoading(true);
    setError('');
    try {
      const list = await fetchAdminMarketProviders(getIdToken);
      setProviders(sortStoreRequests(list));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar las solicitudes de registro de tiendas.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    const unsub = subscribeAdminMarketProviders(
      (list) => {
        setProviders(sortStoreRequests(list));
        setError('');
        setLoading(false);
      },
      (err) => {
        setError(
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar las solicitudes de registro de tiendas.'
        );
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const pendingCount = useMemo(
    () => providers.filter((p) => p.status === 'pendiente_revision').length,
    [providers]
  );

  const filteredProviders = useMemo(() => {
    if (filter === 'all') return providers;
    if (filter === 'pendiente_revision') return providers.filter((p) => p.status === 'pendiente_revision');
    if (filter === 'aprobado') return providers.filter((p) => p.status === 'aprobado');
    return providers.filter((p) => p.status === 'observado' || p.status === 'rechazado' || p.status === 'suspendido');
  }, [providers, filter]);

  const handleDecision = async (provider: MarketProviderRecord, nextStatus: MarketProviderStatus) => {
    setBusyId(provider.id);
    setFeedback('');
    setError('');
    try {
      const notes = (notesById[provider.id] ?? provider.reviewNotes ?? '').trim().slice(0, 400);
      await decideAdminMarketProvider(getIdToken, provider.id, nextStatus, notes);
      setFeedback(
        `Solicitud de la tienda "${provider.commercialName}" actualizada a estado: ${MARKET_PROVIDER_STATUS_LABELS[nextStatus]}.`
      );
      await loadProviders();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar el estado de la solicitud de tienda.'
      );
    } finally {
      setBusyId('');
    }
  };

  return (
    <section className="card" aria-labelledby="adminStoreApprovalTitle">
      <div className="bar">
        <div>
          <h2 id="adminStoreApprovalTitle">
            <Store size={18} aria-hidden="true" /> Validación administrativa de tiendas
            {providers.length > 0 ? ` (${providers.length})` : ''}
          </h2>
          <p className="muted completeness-meta">
            Aprueba, observa o rechaza las tiendas que solicitan registro en Zoovio Market antes de habilitar su catálogo público.
            {pendingCount > 0 ? ` Tienes ${pendingCount} ${pendingCount === 1 ? 'solicitud pendiente' : 'solicitudes pendientes'}.` : ''}
          </p>
        </div>
        <button
          type="button"
          className="pp-btn alt"
          disabled={loading}
          onClick={() => void loadProviders()}
        >
          <RefreshCw size={14} aria-hidden="true" />
          <span>Actualizar</span>
        </button>
      </div>

      {feedback ? (
        <p className="quick-summary-status" role="status">
          {feedback}
        </p>
      ) : null}
      {error ? (
        <p className="quick-summary-status" role="alert">
          {error}
        </p>
      ) : null}

      {providers.length > 0 ? (
        <div className="controls" role="group" aria-label="Filtrar solicitudes de tiendas">
          {(
            [
              { id: 'all', label: `Todas (${providers.length})` },
              { id: 'pendiente_revision', label: `Pendientes (${pendingCount})` },
              {
                id: 'aprobado',
                label: `Aprobadas (${providers.filter((p) => p.status === 'aprobado').length})`,
              },
              {
                id: 'otros',
                label: `Observadas / Rechazadas (${
                  providers.filter((p) =>
                    p.status === 'observado' || p.status === 'rechazado' || p.status === 'suspendido'
                  ).length
                })`,
              },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={filter === item.id}
              className={`pp-btn ${filter === item.id ? '' : 'alt'}`}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}

      {loading ? (
        <p className="muted">Cargando solicitudes de tiendas…</p>
      ) : filteredProviders.length === 0 ? (
        <p className="muted">
          {providers.length === 0
            ? 'No hay solicitudes de tiendas registradas para revisión en este momento.'
            : 'No hay tiendas en esta categoría.'}
        </p>
      ) : (
        <div className="admin-vet-list">
          {filteredProviders.map((provider) => (
            <article key={provider.id} className="row admin-vet-row">
              <div className="admin-vet-info">
                <strong>
                  {provider.commercialName}
                  {provider.nit ? ` · NIT ${provider.nit}` : ''}
                </strong>
                <small>
                  Estado actual:{' '}
                  <strong>{MARKET_PROVIDER_STATUS_LABELS[provider.status]}</strong>
                  {provider.vendorType ? ` · Tipo: ${provider.vendorType}` : ''}
                  {provider.city ? ` · ${provider.city}` : ''}
                  {provider.neighborhood ? ` (${provider.neighborhood})` : ''}
                </small>
                <small>
                  Contacto: {provider.contactName || 'Sin nombre'}
                  {provider.contactEmail ? ` (${provider.contactEmail}` : ''}
                  {provider.contactPhone ? `${provider.contactEmail ? ' · ' : ' ('}${provider.contactPhone}` : ''}
                  {provider.contactEmail || provider.contactPhone ? ')' : ''}
                </small>
                {provider.specialty || provider.description ? (
                  <small>
                    {provider.specialty ? `Especialidad: ${provider.specialty}` : ''}
                    {provider.specialty && provider.description ? ' · ' : ''}
                    {provider.description ? provider.description : ''}
                  </small>
                ) : null}
                {provider.address ? <small>Dirección: {provider.address}</small> : null}

                <label className="pp-label">
                  Observaciones de revisión administrativa
                  <input
                    type="text"
                    className="pp-input"
                    maxLength={400}
                    placeholder="Motivo de aprobación, observación, rechazo o suspensión"
                    value={notesById[provider.id] ?? provider.reviewNotes ?? ''}
                    onChange={(e) =>
                      setNotesById((prev) => ({ ...prev, [provider.id]: e.target.value }))
                    }
                  />
                </label>

                <div className="controls">
                  <button
                    type="button"
                    className="pp-btn"
                    disabled={busyId === provider.id}
                    onClick={() => void handleDecision(provider, 'aprobado')}
                  >
                    <CheckCircle2 size={15} aria-hidden="true" />
                    Aprobar tienda
                  </button>
                  <button
                    type="button"
                    className="pp-btn alt"
                    disabled={busyId === provider.id}
                    onClick={() => void handleDecision(provider, 'observado')}
                  >
                    Solicitar ajustes
                  </button>
                  <button
                    type="button"
                    className="pp-btn alt"
                    disabled={busyId === provider.id}
                    onClick={() => void handleDecision(provider, 'rechazado')}
                  >
                    <XCircle size={15} aria-hidden="true" />
                    Rechazar
                  </button>
                  {provider.status === 'aprobado' ? (
                    <button
                      type="button"
                      className="pp-btn alt"
                      disabled={busyId === provider.id}
                      onClick={() => void handleDecision(provider, 'suspendido')}
                    >
                      <PauseCircle size={15} aria-hidden="true" />
                      Suspender
                    </button>
                  ) : null}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};
