import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  PauseCircle,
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
import { auth, db } from '../lib/firebase';
import type { PilotParticipant, PilotParticipantStatus } from '../types/zoovioPet';

interface AdminOwnerApprovalPanelProps {
  adminUid: string;
}

type OwnerFilter = 'all' | 'invitado' | 'activo' | 'otros';

const OWNER_STATUS_LABELS: Record<PilotParticipantStatus, string> = {
  invitado: 'Pendiente de activar',
  activo: 'Activo',
  pausado: 'Pausado',
  revocado: 'Revocado',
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
    if (filter === 'all') return owners;
    if (filter === 'invitado') return owners.filter((o) => o.status === 'invitado');
    if (filter === 'activo') return owners.filter((o) => o.status === 'activo');
    return owners.filter((o) => o.status === 'pausado' || o.status === 'revocado');
  }, [owners, filter]);

  const handleDecision = async (owner: PilotParticipant, nextStatus: PilotParticipantStatus) => {
    if (actionLock.current) return;
    const email = normalizePilotEmail(owner.email);
    if (!email || !navigator.onLine || auth.currentUser?.uid !== adminUid) {
      setError('Confirma tu conexión y sesión administrativa para modificar accesos.');
      return;
    }

    actionLock.current = true;
    setBusyId(owner.id);
    setFeedback('');
    setError('');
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
        tx.update(participantRef, {
          status: nextStatus,
          updatedAtIso: nowIso,
          activatedAtIso:
            nextStatus === 'activo'
              ? fresh.data()?.activatedAtIso || nowIso
              : fresh.data()?.activatedAtIso || '',
          updatedAt: serverTimestamp(),
        });
      });
      setFeedback(
        `Estado del propietario "${owner.displayName}" actualizado a: ${OWNER_STATUS_LABELS[nextStatus]}.`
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

  return (
    <section className="card" aria-labelledby="adminOwnerApprovalTitle">
      <div className="bar">
        <div>
          <h2 id="adminOwnerApprovalTitle">
            <UserCheck size={18} aria-hidden="true" /> Validación administrativa de propietarios
            {owners.length > 0 ? ` (${owners.length})` : ''}
          </h2>
          <p className="muted completeness-meta">
            Aprueba, pausa o revoca el acceso de propietarios de mascotas registrados en la plataforma.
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
      ) : null}

      {loading ? (
        <p className="muted">Cargando solicitudes de propietarios…</p>
      ) : filteredOwners.length === 0 ? (
        <p className="muted">
          {owners.length === 0
            ? 'No hay propietarios registrados para revisión en este momento.'
            : 'No hay propietarios en esta categoría.'}
        </p>
      ) : (
        <div className="admin-vet-list">
          {filteredOwners.map((owner) => (
            <article key={owner.id} className="row admin-vet-row">
              <div className="admin-vet-info">
                <strong>{owner.displayName}</strong>
                <small>
                  Estado actual: <strong>{OWNER_STATUS_LABELS[owner.status]}</strong> · Correo:{' '}
                  <bdi>{owner.email}</bdi>
                </small>
                <small className="tabular-nums">
                  Código: <strong>{owner.inviteCode}</strong> · Cohorte: {owner.cohortTag} ·
                  Configuración: {owner.onboardingCompleted ? 'Completa' : 'Pendiente'} · Recorrido:{' '}
                  {owner.tourCompleted ? 'Completado' : 'Pendiente'}
                </small>
                {owner.notes ? <small className="muted">Notas: {owner.notes}</small> : null}

                <div className="controls">
                  <button
                    type="button"
                    className="pp-btn"
                    disabled={
                      busyId === owner.id || owner.status === 'activo' || owner.status === 'revocado'
                    }
                    onClick={() => void handleDecision(owner, 'activo')}
                  >
                    <CheckCircle2 size={15} aria-hidden="true" />
                    Aprobar propietario
                  </button>
                  <button
                    type="button"
                    className="pp-btn alt"
                    disabled={
                      busyId === owner.id ||
                      owner.status === 'pausado' ||
                      owner.status === 'revocado'
                    }
                    onClick={() => void handleDecision(owner, 'pausado')}
                  >
                    <PauseCircle size={15} aria-hidden="true" />
                    Pausar
                  </button>
                  <button
                    type="button"
                    className="pp-btn alt is-danger"
                    disabled={busyId === owner.id || owner.status === 'revocado'}
                    onClick={() => void handleDecision(owner, 'revocado')}
                  >
                    <XCircle size={15} aria-hidden="true" />
                    Revocar
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};
