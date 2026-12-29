import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  ClipboardList,
  MessageSquareWarning,
  RefreshCw,
  ShoppingBag,
  Store,
  Users,
} from 'lucide-react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { hasAdminPermission, type AdminPermissions } from '../lib/adminTeam';
import type { AdminConsoleSectionId } from './AdminConsoleView';

interface AdminGlobalOverviewProps {
  adminPermissions: AdminPermissions;
  onNavigate: (section: AdminConsoleSectionId) => void;
}

interface OverviewSnapshot {
  clinicsTotal: number | null;
  clinicsPending: number | null;
  clinicsActive: number | null;
  storesTotal: number | null;
  storesPending: number | null;
  storesActive: number | null;
  ownersTotal: number | null;
  ownersPending: number | null;
  ownersActive: number | null;
  participantsTotal: number | null;
  productsTotal: number | null;
  ordersTotal: number | null;
  openAlerts: number | null;
  openFeedback: number | null;
  updatedAtIso: string;
}

const EMPTY_SNAPSHOT: OverviewSnapshot = {
  clinicsTotal: null,
  clinicsPending: null,
  clinicsActive: null,
  storesTotal: null,
  storesPending: null,
  storesActive: null,
  ownersTotal: null,
  ownersPending: null,
  ownersActive: null,
  participantsTotal: null,
  productsTotal: null,
  ordersTotal: null,
  openAlerts: null,
  openFeedback: null,
  updatedAtIso: '',
};

interface KpiCardItem {
  id: string;
  label: string;
  value: number | null;
  detail: string;
  target: AdminConsoleSectionId;
  Icon: React.ComponentType<{ size?: number; 'aria-hidden'?: boolean }>;
  highlight?: boolean;
}

export const AdminGlobalOverview: React.FC<AdminGlobalOverviewProps> = ({
  adminPermissions,
  onNavigate,
}) => {
  const [snapshot, setSnapshot] = useState<OverviewSnapshot>(EMPTY_SNAPSHOT);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const canApprovals = hasAdminPermission(adminPermissions, 'approvals');
  const canParticipants = hasAdminPermission(adminPermissions, 'participants');
  const canMarket = hasAdminPermission(adminPermissions, 'market');
  const canMetrics = hasAdminPermission(adminPermissions, 'metrics');

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    setError('');
    const next: OverviewSnapshot = {
      ...EMPTY_SNAPSHOT,
      updatedAtIso: new Date().toISOString(),
    };

    const tasks: Array<Promise<void>> = [];
    let partialFailure = false;

    if (canApprovals) {
      tasks.push(
        getDocs(query(collection(db, 'vetRegistrations'), limit(300)))
          .then((snap) => {
            next.clinicsTotal = snap.size;
            next.clinicsPending = snap.docs.filter(
              (d) => d.data()?.approvalStatus === 'pendiente_revision'
            ).length;
            next.clinicsActive = snap.docs.filter(
              (d) => d.data()?.approvalStatus === 'aprobado'
            ).length;
          })
          .catch(() => {
            partialFailure = true;
          })
      );
      tasks.push(
        getDocs(query(collection(db, 'market_providers'), limit(300)))
          .then((snap) => {
            next.storesTotal = snap.size;
            next.storesPending = snap.docs.filter(
              (d) => d.data()?.status === 'pendiente_revision'
            ).length;
            next.storesActive = snap.docs.filter((d) => d.data()?.status === 'aprobado').length;
          })
          .catch(() => {
            partialFailure = true;
          })
      );
    }

    if (canApprovals || canParticipants) {
      tasks.push(
        getDocs(query(collection(db, 'pilotParticipants'), limit(400)))
          .then((snap) => {
            next.participantsTotal = snap.size;
            const owners = snap.docs.filter((d) => d.data()?.participantType === 'owner');
            next.ownersTotal = owners.length;
            next.ownersPending = owners.filter((d) => d.data()?.status === 'invitado').length;
            next.ownersActive = owners.filter((d) => d.data()?.status === 'activo').length;
          })
          .catch(() => {
            partialFailure = true;
          })
      );
    }

    if (canMarket) {
      tasks.push(
        getDocs(query(collection(db, 'market_products'), limit(400)))
          .then((snap) => {
            next.productsTotal = snap.size;
          })
          .catch(() => {
            partialFailure = true;
          })
      );
      tasks.push(
        getDocs(query(collection(db, 'market_orders'), limit(400)))
          .then((snap) => {
            next.ordersTotal = snap.docs.filter((d) => d.data()?.kind === 'parent').length;
          })
          .catch(() => {
            partialFailure = true;
          })
      );
      tasks.push(
        getDocs(query(collection(db, 'market_trust_alerts'), limit(200)))
          .then((snap) => {
            next.openAlerts = snap.docs.filter((d) => d.data()?.status !== 'resuelta').length;
          })
          .catch(() => {
            partialFailure = true;
          })
      );
    }

    if (canMetrics) {
      tasks.push(
        getDocs(query(collection(db, 'pilotFeedback'), limit(300)))
          .then((snap) => {
            next.openFeedback = snap.docs.filter(
              (d) => d.data()?.status === 'nuevo' || d.data()?.status === 'en_revision'
            ).length;
          })
          .catch(() => {
            partialFailure = true;
          })
      );
    }

    await Promise.all(tasks);
    setSnapshot(next);
    if (partialFailure) {
      setError('Algunos indicadores no pudieron actualizarse por permisos o conexión.');
    }
    setLoading(false);
  }, [canApprovals, canMarket, canMetrics, canParticipants]);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  const cards: KpiCardItem[] = [];
  if (canApprovals) {
    cards.push({
      id: 'clinics',
      label: 'Clínicas veterinarias',
      value: snapshot.clinicsTotal,
      detail:
        snapshot.clinicsPending === null
          ? 'Consultando registros…'
          : `${snapshot.clinicsPending} pendientes · ${snapshot.clinicsActive ?? 0} activas`,
      target: 'clinics',
      Icon: Building2,
      highlight: Boolean(snapshot.clinicsPending && snapshot.clinicsPending > 0),
    });
    cards.push({
      id: 'stores',
      label: 'Tiendas aliadas',
      value: snapshot.storesTotal,
      detail:
        snapshot.storesPending === null
          ? 'Consultando registros…'
          : `${snapshot.storesPending} pendientes · ${snapshot.storesActive ?? 0} activas`,
      target: 'clinics',
      Icon: Store,
      highlight: Boolean(snapshot.storesPending && snapshot.storesPending > 0),
    });
    cards.push({
      id: 'owners',
      label: 'Propietarios',
      value: snapshot.ownersTotal,
      detail:
        snapshot.ownersPending === null
          ? 'Consultando registros…'
          : `${snapshot.ownersPending} por activar · ${snapshot.ownersActive ?? 0} activos`,
      target: 'owners',
      Icon: Users,
      highlight: Boolean(snapshot.ownersPending && snapshot.ownersPending > 0),
    });
  }
  if (canParticipants) {
    cards.push({
      id: 'participants',
      label: 'Participantes y accesos',
      value: snapshot.participantsTotal,
      detail: 'Total de invitaciones y cuentas registradas',
      target: 'participants',
      Icon: ClipboardList,
    });
  }
  if (canMarket) {
    cards.push({
      id: 'market',
      label: 'Zoovio Market',
      value: snapshot.productsTotal,
      detail:
        snapshot.ordersTotal === null
          ? 'Consultando catálogo…'
          : `productos · ${snapshot.ordersTotal} pedidos`,
      target: 'market',
      Icon: ShoppingBag,
    });
    cards.push({
      id: 'alerts',
      label: 'Alertas comerciales',
      value: snapshot.openAlerts,
      detail:
        snapshot.openAlerts === null
          ? 'Consultando alertas…'
          : snapshot.openAlerts === 0
            ? 'Sin alertas abiertas'
            : 'Requieren revisión en Market',
      target: 'market',
      Icon: AlertTriangle,
      highlight: Boolean(snapshot.openAlerts && snapshot.openAlerts > 0),
    });
  }
  if (canMetrics) {
    cards.push({
      id: 'feedback',
      label: 'Reportes pendientes',
      value: snapshot.openFeedback,
      detail:
        snapshot.openFeedback === null
          ? 'Consultando feedback…'
          : 'Nuevos o en revisión',
      target: 'metrics',
      Icon: MessageSquareWarning,
      highlight: Boolean(snapshot.openFeedback && snapshot.openFeedback > 0),
    });
  }

  if (cards.length === 0) return null;

  return (
    <section className="card zoovio-admin-overview" aria-labelledby="adminGlobalOverviewTitle">
      <div className="bar">
        <div>
          <h2 id="adminGlobalOverviewTitle">Resumen global en tiempo real</h2>
          <p className="muted completeness-meta">
            Indicadores calculados directamente desde Firestore para los módulos habilitados en tu cuenta.
            {snapshot.updatedAtIso
              ? ` Última consulta: ${new Date(snapshot.updatedAtIso).toLocaleTimeString('es-CO', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}.`
              : ''}
          </p>
        </div>
        <button
          type="button"
          className="pp-btn alt"
          disabled={loading}
          onClick={() => void loadSnapshot()}
        >
          <RefreshCw size={14} aria-hidden="true" />
          <span>{loading ? 'Actualizando…' : 'Actualizar'}</span>
        </button>
      </div>

      {error ? (
        <p className="quick-summary-status" role="alert">
          {error}
        </p>
      ) : null}

      <div className="zoovio-admin-kpi-grid" role="list" aria-label="Indicadores globales de Zoovio">
        {cards.map(({ id, label, value, detail, target, Icon, highlight }) => (
          <button
            key={id}
            type="button"
            role="listitem"
            className={`zoovio-admin-kpi-card${highlight ? ' is-attention' : ''}`}
            onClick={() => onNavigate(target)}
          >
            <div className="zoovio-admin-kpi-head">
              <Icon size={16} aria-hidden={true} />
              <span>{label}</span>
            </div>
            <strong className="zoovio-admin-kpi-value tabular-nums">
              {value === null ? '—' : value.toLocaleString('es-CO')}
            </strong>
            <small className="zoovio-admin-kpi-detail">{detail}</small>
          </button>
        ))}
      </div>
    </section>
  );
};
