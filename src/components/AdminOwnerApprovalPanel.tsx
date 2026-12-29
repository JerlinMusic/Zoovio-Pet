import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { canChangeEnrollment, normalizePilotEmail } from '../lib/controlledPilotRc3';
import { formatBoundedAdminOwnerNote, validateAdminDecisionReason } from '../lib/adminTeam';
import { auth, db } from '../lib/firebase';
import type { PilotParticipant, PilotParticipantStatus } from '../types/zoovioPet';

interface AdminOwnerApprovalPanelProps {
  adminUid: string;
}

type OwnerFilter = 'all' | 'invitado' | 'activo' | 'otros';

const OWNER_STATUS_META: Record<
  PilotParticipantStatus,
  { label: string; className: string; Icon: React.ComponentType<{ size?: number; 'aria-hidden'?: boolean }> }
> = {
  invitado: { label: 'Pendiente de activar', className: 'is-warn', Icon: Clock3 },
  activo: { label: 'Activo', className: 'is-active', Icon: CheckCircle2 },
  pausado: { label: 'Pausado', className: 'is-warn', Icon: PauseCircle },
  revocado: { label: 'Revocado', className: 'is-danger', Icon: XCircle },
};

function sortOwners(list: PilotParticipant[]): PilotParticipant[] {
  return [...list].sort((a, b) => {
    const aPending = a.status === 'invitado' ? 0 : 1;
    const bPending = b.status === 'invitado' ? 0 : 1;
    if (aPending !== bPending) return aPending - bPending;
    return (b.updatedAtIso || b.createdAtIso || '').localeCompare(
      a.updatedAtIso || a.createdAtIso || ''
    );
  });
}

export const AdminOwnerApprovalPanel: React.FC<AdminOwnerApprovalPanelProps> = ({ adminUid }) => {
  const [owners, setOwners] = useState<PilotParticipant[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<OwnerFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [reasonById, setReasonById] = useState<Record<string, string>>({});
  const [pendingConfirm, setPendingConfirm] = useState<{
    ownerId: string;
    status: 'pausado' | 'revocado';
  } | null>(null);
  const [busyId, setBusyId] = useState('');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const actionLock = useRef(false);

  const loadOwners = async () => {
    setLoading(true);
    setError('');
    try {
      const q = query(
        collection(db, 'pilotParticipants'),
        where('participantType', '==', 'owner'),
        limit(200)
      );
      const snap = await getDocs(q);
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PilotParticipant, 'id'>),
      }));
      setOwners(sortOwners(list));
    } catch {
      setError('No se pudieron cargar las solicitudes de propietarios. Revisa tu conexión.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    let active = true;
    const q = query(
      collection(db, 'pilotParticipants'),
      where('participantType', '==', 'owner'),
      limit(200)
    );
    const unsub = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snap) => {
        if (!active || auth.currentUser?.uid !== adminUid) return;
        if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PilotParticipant, 'id'>),
        }));
        setOwners(sortOwners(list));
        setError('');
        setLoading(false);
      },
      () => {
        if (!active) return;
        setError('No se pudieron cargar las solicitudes de propietarios. Revisa tu conexión.');
        setLoading(false);
      }
    );
    return () => {
      active = false;
      unsub();
    };
  }, [adminUid]);

  const emailCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const owner of owners) {
      const key = normalizePilotEmail(owner.email);
      if (!key) continue;
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [owners]);

  const pendingCount = useMemo(
    () => owners.filter((o) => o.status === 'invitado').length,
    [owners]
  );

  const activeCount = useMemo(
    () => owners.filter((o) => o.status === 'activo').length,
    [owners]
  );

  const otherCount = useMemo(
    () => owners.filter((o) => o.status === 'pausado' || o.status === 'revocado').length,
    [owners]
  );

  const filteredOwners = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return owners.filter((o) => {
      if (filter === 'invitado' && o.status !== 'invitado') return false;
      if (filter === 'activo' && o.status !== 'activo') return false;
      if (filter === 'otros' && o.status !== 'pausado' && o.status !== 'revocado') return false;
      if (!q) return true;
      return [o.displayName, o.email, o.inviteCode, o.cohortTag]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [owners, filter, searchTerm]);

  const handleDecision = async (owner: PilotParticipant, nextStatus: PilotParticipantStatus) => {
    if (actionLock.current) return;
    setFeedback('');
    setError('');

    const reasonInput = reasonById[owner.id] ?? '';
    const validated = validateAdminDecisionReason(nextStatus, reasonInput);
    if (!validated.ok) {
      setError(validated.error);
      return;
    }

    const email = normalizePilotEmail(owner.email);
    if (!email || !navigator.onLine || auth.currentUser?.uid !== adminUid) {
      setError('Confirma tu conexión y sesión administrativa para modificar accesos.');
      return;
    }

    actionLock.current = true;
    setBusyId(owner.id);
    try {
      await runTransaction(db, async (tx) => {
        if (auth.currentUser?.uid !== adminUid) throw new Error('SESSION_CHANGED');
        const enrollment = await tx.get(doc(db, 'pilotEnrollment', email));
        const participantRef = doc(db, 'pilotParticipants', owner.id);
        const fresh = await tx.get(participantRef);
        if (
          !fresh.exists() ||
          fresh.data()?.email !== email ||
          !canChangeEnrollment(
            owner.id,
            enrollment.data()?.participantId,
            owner.status,
            fresh.data()?.status,
            nextStatus
          )
        ) {
          throw new Error('STALE_ENROLLMENT');
        }
        if (auth.currentUser?.uid !== adminUid) throw new Error('SESSION_CHANGED');
        const nowIso = new Date().toISOString();
        const freshNotes = typeof fresh.data()?.notes === 'string' ? fresh.data()?.notes : '';
        const updatedNotes = validated.reason
          ? formatBoundedAdminOwnerNote(
              freshNotes,
              OWNER_STATUS_META[nextStatus].label,
              validated.reason,
              nowIso
            )
          : freshNotes;

        tx.update(participantRef, {
          status: nextStatus,
          notes: updatedNotes,
          updatedAtIso: nowIso,
          activatedAtIso:
            nextStatus === 'activo'
              ? fresh.data()?.activatedAtIso || nowIso
              : fresh.data()?.activatedAtIso || '',
          updatedAt: serverTimestamp(),
        });
      });
      setPendingConfirm(null);
      setReasonById((prev) => ({ ...prev, [owner.id]: '' }));
      setFeedback(
        `Estado del propietario "${owner.displayName}" actualizado a: ${OWNER_STATUS_META[nextStatus].label}.`
      );
    } catch (err) {
      setError(
        err instanceof Error && err.message === 'STALE_ENROLLMENT'
          ? 'La inscripción cambió o dejó de estar vigente. Pulsa Actualizar para ver el estado reciente.'
          : 'No se pudo actualizar el estado del propietario. Verifica tu conexión antes de reintentar.'
      );
    } finally {
      actionLock.current = false;
      setBusyId('');
    }
  };

  const requestSensitiveDecision = (owner: PilotParticipant, status: 'pausado' | 'revocado') => {
    setError('');
    const check = validateAdminDecisionReason(status, reasonById[owner.id] ?? '');
    if (!check.ok) {
      setError(check.error);
      return;
    }
    setPendingConfirm({ ownerId: owner.id, status });
  };

  return (
    <section className="card" aria-labelledby="adminOwnerApprovalTitle">
      <div className="bar">
        <div>
          <h2 id="adminOwnerApprovalTitle">
            <UserCheck size={18} aria-hidden="true" /> Validación administrativa de propietarios
            {owners.length > 0 ? ` (${owners.length})` : ''}
          </h2>
          <p className="muted completeness-meta">
            Aprueba, pausa, reactiva o revoca el acceso de propietarios de mascotas registrados en la plataforma.
            {pendingCount > 0
              ? ` Tienes ${pendingCount} ${pendingCount === 1 ? 'solicitud pendiente' : 'solicitudes pendientes'}.`
              : ''}
          </p>
        </div>
        <button
          type="button"
          className="pp-btn alt"
          disabled={loading}
          onClick={() => void loadOwners()}
        >
          <RefreshCw size={14} aria-hidden="true" />
          <span>Actualizar</span>
        </button>
      </div>

      <p className="zoovio-admin-privacy-note">
        Protección de datos: pausar o revocar un acceso restringe el ingreso a la cuenta, pero conserva intactos las mascotas, expedientes y documentos clínicos asociados.
      </p>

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

      {owners.length > 0 ? (
        <div className="zoovio-admin-toolbar">
          <div className="controls" role="group" aria-label="Filtrar solicitudes de propietarios">
            {(
              [
                { id: 'all', label: `Todos (${owners.length})` },
                { id: 'invitado', label: `Pendientes (${pendingCount})` },
                { id: 'activo', label: `Activos (${activeCount})` },
                { id: 'otros', label: `Pausados / Revocados (${otherCount})` },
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
            aria-label="Buscar propietario"
            placeholder="Buscar por nombre, correo o código…"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      ) : null}

      {loading ? (
        <p className="muted">Cargando solicitudes de propietarios…</p>
      ) : filteredOwners.length === 0 ? (
        <p className="muted">
          {owners.length === 0
            ? 'No hay propietarios registrados para revisión en este momento.'
            : 'No hay propietarios que coincidan con el filtro o la búsqueda actual.'}
        </p>
      ) : (
        <div className="admin-vet-list">
          {filteredOwners.map((owner) => {
            const statusMeta = OWNER_STATUS_META[owner.status];
            const StatusIcon = statusMeta.Icon;
            const normalizedOwnerEmail = normalizePilotEmail(owner.email);
            const isDuplicate = Boolean(
              normalizedOwnerEmail && (emailCounts.get(normalizedOwnerEmail) ?? 0) > 1
            );
            const confirming = pendingConfirm?.ownerId === owner.id ? pendingConfirm.status : null;
            return (
              <article key={owner.id} className="row admin-vet-row">
                <div className="admin-vet-info">
                  <div className="zoovio-admin-status-row">
                    <strong>{owner.displayName}</strong>
                    <span className={`zoovio-admin-badge ${statusMeta.className}`}>
                      <StatusIcon size={13} aria-hidden={true} />
                      <span>{statusMeta.label}</span>
                    </span>
                    {isDuplicate ? (
                      <span className="zoovio-admin-badge is-danger">
                        <AlertTriangle size={13} aria-hidden={true} />
                        <span>Posible duplicado</span>
                      </span>
                    ) : null}
                  </div>
                  <small>
                    Correo: <bdi>{owner.email}</bdi>
                  </small>
                  <small className="tabular-nums">
                    Código: <strong>{owner.inviteCode}</strong> · Cohorte: {owner.cohortTag} ·
                    Configuración: {owner.onboardingCompleted ? 'Completa' : 'Pendiente'} · Recorrido:{' '}
                    {owner.tourCompleted ? 'Completado' : 'Pendiente'}
                  </small>
                  {owner.notes ? <small className="muted">Historial de notas: {owner.notes}</small> : null}

                  {owner.status !== 'revocado' ? (
                    <label className="pp-label">
                      Motivo / nota administrativa (obligatorio para pausar o revocar)
                      <input
                        type="text"
                        className="pp-input"
                        maxLength={240}
                        placeholder="Ej. Solicitud del tutor o revisión de seguridad"
                        value={reasonById[owner.id] ?? ''}
                        onChange={(e) =>
                          setReasonById((prev) => ({ ...prev, [owner.id]: e.target.value }))
                        }
                      />
                    </label>
                  ) : null}

                  {confirming ? (
                    <div className="zoovio-admin-confirm-box" role="alertdialog" aria-label="Confirmar cambio de acceso">
                      <p>
                        {confirming === 'revocado'
                          ? `¿Confirmas revocar el acceso de "${owner.displayName}"? Esta acción es definitiva. Sus mascotas e historial clínico permanecerán resguardados.`
                          : `¿Confirmas pausar el acceso de "${owner.displayName}"? Podrás reactivarlo más adelante.`}
                      </p>
                      <div className="controls">
                        <button
                          type="button"
                          className="pp-btn is-danger"
                          disabled={busyId === owner.id}
                          onClick={() => void handleDecision(owner, confirming)}
                        >
                          {confirming === 'revocado' ? <XCircle size={15} aria-hidden="true" /> : <PauseCircle size={15} aria-hidden="true" />}
                          {confirming === 'revocado' ? 'Confirmar revocación' : 'Confirmar pausa'}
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
                      <button
                        type="button"
                        className="pp-btn"
                        disabled={
                          busyId === owner.id || owner.status === 'activo' || owner.status === 'revocado'
                        }
                        onClick={() => void handleDecision(owner, 'activo')}
                      >
                        {owner.status === 'pausado' ? (
                          <PlayCircle size={15} aria-hidden="true" />
                        ) : (
                          <CheckCircle2 size={15} aria-hidden="true" />
                        )}
                        {owner.status === 'pausado' ? 'Reactivar acceso' : 'Aprobar propietario'}
                      </button>
                      <button
                        type="button"
                        className="pp-btn alt"
                        disabled={
                          busyId === owner.id ||
                          owner.status === 'pausado' ||
                          owner.status === 'revocado'
                        }
                        onClick={() => requestSensitiveDecision(owner, 'pausado')}
                      >
                        <PauseCircle size={15} aria-hidden="true" />
                        Pausar
                      </button>
                      <button
                        type="button"
                        className="pp-btn alt is-danger"
                        disabled={busyId === owner.id || owner.status === 'revocado'}
                        onClick={() => requestSensitiveDecision(owner, 'revocado')}
                      >
                        <XCircle size={15} aria-hidden="true" />
                        Revocar
                      </button>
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

