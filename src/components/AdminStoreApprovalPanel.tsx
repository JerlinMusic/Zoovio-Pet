import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Store,
  XCircle,
} from 'lucide-react';
import {
  decideAdminMarketProvider,
  fetchAdminMarketProviders,
  subscribeAdminMarketProviders,
} from '../market/marketApi';
import { validateAdminDecisionReason } from '../lib/adminTeam';
import { MARKET_PROVIDER_STATUS_LABELS, type MarketProviderRecord, type MarketProviderStatus } from '../market/types';

interface AdminStoreApprovalPanelProps {
  getIdToken?: () => Promise<string | undefined | null>;
}

type StoreFilter = 'all' | 'pendiente_revision' | 'aprobado' | 'otros';

const STORE_STATUS_META: Record<
  MarketProviderStatus,
  { className: string; Icon: React.ComponentType<{ size?: number; 'aria-hidden'?: boolean }> }
> = {
  pendiente_revision: { className: 'is-warn', Icon: Clock3 },
  aprobado: { className: 'is-active', Icon: CheckCircle2 },
  observado: { className: 'is-warn', Icon: AlertCircle },
  rechazado: { className: 'is-danger', Icon: XCircle },
  suspendido: { className: 'is-danger', Icon: PauseCircle },
};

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
  const [searchTerm, setSearchTerm] = useState('');
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [pendingConfirm, setPendingConfirm] = useState<{
    providerId: string;
    status: 'rechazado' | 'suspendido';
  } | null>(null);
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
    const q = searchTerm.trim().toLowerCase();
    return providers.filter((p) => {
      if (filter === 'pendiente_revision' && p.status !== 'pendiente_revision') return false;
      if (filter === 'aprobado' && p.status !== 'aprobado') return false;
      if (
        filter === 'otros' &&
        p.status !== 'observado' &&
        p.status !== 'rechazado' &&
        p.status !== 'suspendido'
      ) {
        return false;
      }
      if (!q) return true;
      return [p.commercialName, p.nit, p.city, p.neighborhood, p.contactName, p.contactEmail, p.vendorType]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [providers, filter, searchTerm]);

  const handleDecision = async (provider: MarketProviderRecord, nextStatus: MarketProviderStatus) => {
    setFeedback('');
    setError('');
    const rawNote = notesById[provider.id] ?? provider.reviewNotes ?? '';
    const validated = validateAdminDecisionReason(nextStatus, rawNote);
    if (!validated.ok) {
      setError(validated.error);
      return;
    }

    setBusyId(provider.id);
    try {
      await decideAdminMarketProvider(getIdToken, provider.id, nextStatus, validated.reason.slice(0, 400));
      setPendingConfirm(null);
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

  const requestSensitiveDecision = (
    provider: MarketProviderRecord,
    status: 'rechazado' | 'suspendido'
  ) => {
    setError('');
    const check = validateAdminDecisionReason(
      status,
      notesById[provider.id] ?? provider.reviewNotes ?? ''
    );
    if (!check.ok) {
      setError(check.error);
      return;
    }
    setPendingConfirm({ providerId: provider.id, status });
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
            Aprueba, observa, suspende, reactiva o rechaza tiendas en Zoovio Market antes de habilitar su catálogo público.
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
        <div className="zoovio-admin-toolbar">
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
                  label: `Observadas / Suspendidas (${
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
          <input
            type="search"
            className="pp-input zoovio-admin-search-input"
            aria-label="Buscar tienda"
            placeholder="Buscar por nombre, NIT, ciudad o correo…"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      ) : null}

      {loading ? (
        <p className="muted">Cargando solicitudes de tiendas…</p>
      ) : filteredProviders.length === 0 ? (
        <p className="muted">
          {providers.length === 0
            ? 'No hay solicitudes de tiendas registradas para revisión en este momento.'
            : 'No hay tiendas que coincidan con el filtro o la búsqueda actual.'}
        </p>
      ) : (
        <div className="admin-vet-list">
          {filteredProviders.map((provider) => {
            const statusMeta = STORE_STATUS_META[provider.status];
            const StatusIcon = statusMeta.Icon;
            const confirming = pendingConfirm?.providerId === provider.id ? pendingConfirm.status : null;
            const canReactivate =
              provider.status === 'suspendido' ||
              provider.status === 'rechazado' ||
              provider.status === 'observado';
            return (
              <article key={provider.id} className="row admin-vet-row">
                <div className="admin-vet-info">
                  <div className="zoovio-admin-status-row">
                    <strong>
                      {provider.commercialName}
                      {provider.nit ? ` · NIT ${provider.nit}` : ''}
                    </strong>
                    <span className={`zoovio-admin-badge ${statusMeta.className}`}>
                      <StatusIcon size={13} aria-hidden={true} />
                      <span>{MARKET_PROVIDER_STATUS_LABELS[provider.status]}</span>
                    </span>
                  </div>
                  <small>
                    {provider.vendorType ? `Tipo: ${provider.vendorType}` : 'Comercio aliado'}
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
                    Observaciones de revisión administrativa (obligatorias para observar, rechazar o suspender)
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

                  {confirming ? (
                    <div className="zoovio-admin-confirm-box" role="alertdialog" aria-label="Confirmar acción sobre tienda">
                      <p>
                        {confirming === 'suspendido'
                          ? `¿Confirmas suspender la tienda "${provider.commercialName}"? Su catálogo público quedará inhabilitado hasta reactivarla.`
                          : `¿Confirmas rechazar la solicitud de "${provider.commercialName}"?`}
                      </p>
                      <div className="controls">
                        <button
                          type="button"
                          className="pp-btn is-danger"
                          disabled={busyId === provider.id}
                          onClick={() => void handleDecision(provider, confirming)}
                        >
                          {confirming === 'suspendido' ? <PauseCircle size={15} aria-hidden="true" /> : <XCircle size={15} aria-hidden="true" />}
                          {confirming === 'suspendido' ? 'Confirmar suspensión' : 'Confirmar rechazo'}
                        </button>
                        <button
                          type="button"
                          className="pp-btn alt"
                          onClick={() => setPendingConfirm(null)}
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="controls">
                      {canReactivate ? (
                        <button
                          type="button"
                          className="pp-btn"
                          disabled={busyId === provider.id}
                          onClick={() => void handleDecision(provider, 'aprobado')}
                        >
                          <PlayCircle size={15} aria-hidden="true" />
                          Reactivar tienda
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="pp-btn"
                          disabled={busyId === provider.id || provider.status === 'aprobado'}
                          onClick={() => void handleDecision(provider, 'aprobado')}
                        >
                          <CheckCircle2 size={15} aria-hidden="true" />
                          Aprobar tienda
                        </button>
                      )}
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
                        className="pp-btn alt is-danger"
                        disabled={busyId === provider.id || provider.status === 'rechazado'}
                        onClick={() => requestSensitiveDecision(provider, 'rechazado')}
                      >
                        <XCircle size={15} aria-hidden="true" />
                        Rechazar
                      </button>
                      {provider.status === 'aprobado' ? (
                        <button
                          type="button"
                          className="pp-btn alt is-danger"
                          disabled={busyId === provider.id}
                          onClick={() => requestSensitiveDecision(provider, 'suspendido')}
                        >
                          <PauseCircle size={15} aria-hidden="true" />
                          Suspender
                        </button>
                      ) : null}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};

