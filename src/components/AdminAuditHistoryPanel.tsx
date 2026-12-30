import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { History, RefreshCw, Search, ShieldCheck, X } from 'lucide-react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { hasAdminPermission, type AdminPermissions } from '../lib/adminTeam';

interface AdminAuditHistoryPanelProps {
  adminPermissions: AdminPermissions;
}

type AuditSourceKey = 'all' | 'market' | 'clinics' | 'stores' | 'owners' | 'team' | 'feedback';

interface UnifiedAuditItem {
  id: string;
  source: Exclude<AuditSourceKey, 'all'>;
  sourceLabel: string;
  action: string;
  target: string;
  actor: string;
  status: string;
  details: string;
  timestampIso: string;
}

const SOURCE_LABELS: Record<Exclude<AuditSourceKey, 'all'>, string> = {
  market: 'Zoovio Market',
  clinics: 'Clínicas',
  stores: 'Tiendas',
  owners: 'Propietarios',
  team: 'Equipo admin',
  feedback: 'Reportes',
};

function toIsoString(raw: unknown): string {
  if (!raw) return '';
  if (typeof raw === 'string') return raw;
  if (typeof raw === 'object' && raw !== null && 'toDate' in raw && typeof (raw as { toDate: () => Date }).toDate === 'function') {
    try {
      return (raw as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return '';
    }
  }
  return '';
}

function formatAuditDate(iso: string): string {
  if (!iso) return 'Sin fecha';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('es-CO', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const AdminAuditHistoryPanel: React.FC<AdminAuditHistoryPanelProps> = ({
  adminPermissions,
}) => {
  const [items, setItems] = useState<UnifiedAuditItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchText, setSearchText] = useState('');
  const [sourceFilter, setSourceFilter] = useState<AuditSourceKey>('all');

  const canApprovals = hasAdminPermission(adminPermissions, 'approvals');
  const canMarket = hasAdminPermission(adminPermissions, 'market');
  const canMetrics = hasAdminPermission(adminPermissions, 'metrics');
  const canTeam = hasAdminPermission(adminPermissions, 'team');
  const canParticipants = hasAdminPermission(adminPermissions, 'participants');

  const loadAudit = useCallback(async () => {
    setLoading(true);
    setError('');
    const collected: UnifiedAuditItem[] = [];
    const tasks: Array<Promise<void>> = [];
    let partialFailure = false;

    if (canMarket) {
      tasks.push(
        getDocs(query(collection(db, 'market_audit_logs'), limit(80)))
          .then((snap) => {
            for (const d of snap.docs) {
              const data = d.data() || {};
              collected.push({
                id: `market-${d.id}`,
                source: 'market',
                sourceLabel: SOURCE_LABELS.market,
                action: String(data.action || 'Acción comercial'),
                target: `${data.targetType || 'recurso'}: ${data.targetId || d.id}`,
                actor: String(data.actorRole || data.actorUid || 'sistema'),
                status: 'Registrado',
                details: String(data.details || ''),
                timestampIso: toIsoString(data.createdAtIso || data.createdAt),
              });
            }
          })
          .catch(() => { partialFailure = true; })
      );
    }

    if (canApprovals) {
      tasks.push(
        getDocs(query(collection(db, 'vetRegistrations'), limit(60)))
          .then((snap) => {
            for (const d of snap.docs) {
              const data = d.data() || {};
              const status = String(data.approvalStatus || 'pendiente_revision');
              collected.push({
                id: `clinic-${d.id}`,
                source: 'clinics',
                sourceLabel: SOURCE_LABELS.clinics,
                action: 'Validación de clínica veterinaria',
                target: String(data.clinicName || data.name || data.email || d.id),
                actor: String(data.reviewedBy || data.reviewedByUid || data.approvedBy || data.email || 'Admin'),
                status,
                details: String(data.reviewNotes || data.reviewNote || data.rejectionReason || ''),
                timestampIso: toIsoString(data.reviewedAtIso || data.updatedAtIso || data.updatedAt || data.createdAt),
              });
            }
          })
          .catch(() => { partialFailure = true; })
      );
      tasks.push(
        getDocs(query(collection(db, 'market_providers'), limit(60)))
          .then((snap) => {
            for (const d of snap.docs) {
              const data = d.data() || {};
              collected.push({
                id: `store-${d.id}`,
                source: 'stores',
                sourceLabel: SOURCE_LABELS.stores,
                action: 'Estado de tienda aliada',
                target: String(data.commercialName || data.name || d.id),
                actor: String(data.reviewedBy || data.ownerEmail || 'Admin'),
                status: String(data.status || 'pendiente_revision'),
                details: String(data.reviewNote || data.suspensionReason || ''),
                timestampIso: toIsoString(data.updatedAtIso || data.updatedAt || data.createdAtIso || data.createdAt),
              });
            }
          })
          .catch(() => { partialFailure = true; })
      );
    }

    if (canApprovals || canParticipants) {
      tasks.push(
        getDocs(query(collection(db, 'pilotParticipants'), limit(80)))
          .then((snap) => {
            for (const d of snap.docs) {
              const data = d.data() || {};
              if (data.participantType !== 'owner' && !canParticipants) continue;
              collected.push({
                id: `owner-${d.id}`,
                source: 'owners',
                sourceLabel: SOURCE_LABELS.owners,
                action: `Cuenta ${data.participantType || 'participante'}`,
                target: String(data.displayName || data.email || d.id),
                actor: String(data.updatedBy || data.invitedBy || data.createdBy || 'Admin'),
                status: String(data.status || 'invitado'),
                details: String(data.notes || ''),
                timestampIso: toIsoString(data.updatedAtIso || data.updatedAt || data.createdAtIso || data.createdAt),
              });
            }
          })
          .catch(() => { partialFailure = true; })
      );
    }

    if (canTeam) {
      tasks.push(
        getDocs(query(collection(db, 'adminTeam'), limit(40)))
          .then((snap) => {
            for (const d of snap.docs) {
              const data = d.data() || {};
              collected.push({
                id: `team-${d.id}`,
                source: 'team',
                sourceLabel: SOURCE_LABELS.team,
                action: `Rol: ${data.role || 'miembro'}`,
                target: String(data.displayName || data.email || d.id),
                actor: String(data.updatedBy || data.invitedBy || 'Super admin'),
                status: String(data.status || 'activo'),
                details: String(data.statusReason || ''),
                timestampIso: toIsoString(data.updatedAtIso || data.updatedAt || data.createdAtIso || data.createdAt),
              });
            }
          })
          .catch(() => { partialFailure = true; })
      );
    }

    if (canMetrics) {
      tasks.push(
        getDocs(query(collection(db, 'pilotFeedback'), limit(60)))
          .then((snap) => {
            for (const d of snap.docs) {
              const data = d.data() || {};
              collected.push({
                id: `feedback-${d.id}`,
                source: 'feedback',
                sourceLabel: SOURCE_LABELS.feedback,
                action: String(data.category || data.type || 'Reporte de plataforma'),
                target: String(data.title || data.module || d.id),
                actor: String(data.resolvedByUid || data.authorEmail || data.userEmail || data.reporterEmail || 'Usuario'),
                status: String(data.status || 'nuevo'),
                details: String(data.adminNotes || data.message || data.summary || '').slice(0, 160),
                timestampIso: toIsoString(data.updatedAtIso || data.createdAtIso || data.createdAt),
              });
            }
          })
          .catch(() => { partialFailure = true; })
      );
    }

    await Promise.all(tasks);
    collected.sort((a, b) => (b.timestampIso || '').localeCompare(a.timestampIso || ''));
    setItems(collected);
    if (partialFailure) {
      setError('Algunos registros de auditoría no pudieron cargarse por permisos o conexión.');
    }
    setLoading(false);
  }, [canApprovals, canMarket, canMetrics, canParticipants, canTeam]);

  useEffect(() => {
    void loadAudit();
  }, [loadAudit]);

  const filteredItems = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return items.filter((item) => {
      if (sourceFilter !== 'all' && item.source !== sourceFilter) return false;
      if (!q) return true;
      return [item.action, item.target, item.actor, item.status, item.details, item.sourceLabel]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [items, searchText, sourceFilter]);

  const availableSources = useMemo(() => {
    const seen = new Set<Exclude<AuditSourceKey, 'all'>>();
    for (const item of items) seen.add(item.source);
    return Array.from(seen);
  }, [items]);

  return (
    <section className="card zaud-panel" aria-labelledby="adminAuditHistoryTitle">
      <div className="bar">
        <div className="zaud-head-copy">
          <h2 id="adminAuditHistoryTitle" className="zaud-title">
            <History size={19} aria-hidden="true" />
            <span>Historial de acciones y supervisión</span>
          </h2>
          <p className="muted completeness-meta">
            Registro consolidado de quién realizó cada modificación, sobre qué módulo y cuándo, sin exponer ni alterar expedientes clínicos.
          </p>
        </div>
        <button
          type="button"
          className="pp-btn alt"
          disabled={loading}
          onClick={() => void loadAudit()}
        >
          <RefreshCw size={14} aria-hidden="true" />
          <span>{loading ? 'Actualizando…' : 'Actualizar'}</span>
        </button>
      </div>

      <div className="zaud-filters" role="search" aria-label="Filtrar historial administrativo">
        <span className="zaud-search-wrap">
          <Search size={16} className="zaud-search-icon" aria-hidden="true" />
          <input
            className="pp-input zaud-search-input"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Buscar por acción, responsable, correo, estado o motivo…"
            aria-label="Buscar en el historial administrativo"
          />
          {searchText ? (
            <button
              type="button"
              className="zaud-clear-btn"
              aria-label="Limpiar búsqueda"
              onClick={() => setSearchText('')}
            >
              <X size={14} aria-hidden="true" />
            </button>
          ) : null}
        </span>

        {availableSources.length > 1 ? (
          <div className="zaud-source-group" role="group" aria-label="Filtrar por módulo">
            <button
              type="button"
              className={`pp-btn alt${sourceFilter === 'all' ? ' is-active' : ''}`}
              aria-pressed={sourceFilter === 'all'}
              onClick={() => setSourceFilter('all')}
            >
              Todo <span className="tabular-nums">{items.length}</span>
            </button>
            {availableSources.map((src) => (
              <button
                key={src}
                type="button"
                className={`pp-btn alt${sourceFilter === src ? ' is-active' : ''}`}
                aria-pressed={sourceFilter === src}
                onClick={() => setSourceFilter(src)}
              >
                {SOURCE_LABELS[src]}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {error ? (
        <p className="quick-summary-status" role="alert">{error}</p>
      ) : null}

      {loading ? (
        <p className="muted" role="status">Cargando historial administrativo…</p>
      ) : filteredItems.length === 0 ? (
        <div className="zaud-empty">
          <ShieldCheck size={22} aria-hidden="true" />
          <p className="muted">No se encontraron movimientos administrativos con los filtros actuales.</p>
        </div>
      ) : (
        <ul className="zaud-list" aria-label="Movimientos administrativos recientes">
          {filteredItems.slice(0, 50).map((item) => (
            <li key={item.id} className="zaud-row">
              <div className="zaud-row-main">
                <p className="zaud-row-title">
                  <strong>{item.action}</strong>
                  <span aria-hidden="true">·</span>
                  <span>{item.target}</span>
                </p>
                <p className="muted zaud-row-meta">
                  <span>{item.sourceLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>Responsable: {item.actor}</span>
                  <span aria-hidden="true">·</span>
                  <span>Estado: {item.status}</span>
                </p>
                {item.details ? (
                  <p className="zaud-row-detail">{item.details}</p>
                ) : null}
              </div>
              <time className="muted zaud-row-time tabular-nums" dateTime={item.timestampIso || undefined}>
                {formatAuditDate(item.timestampIso)}
              </time>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
