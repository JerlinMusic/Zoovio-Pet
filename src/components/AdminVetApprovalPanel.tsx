import { DocumentPreviewAction } from './DocumentPreviewAction';
import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { validateAdminDecisionReason } from '../lib/adminTeam';
import type { VetRegistration, VetSupportingDoc } from '../types/zoovioPet';

interface AdminVetApprovalPanelProps {
  adminUid: string;
}

type VetFilter = 'all' | 'pendiente_revision' | 'aprobado' | 'otros';

const VET_STATUS_META: Record<
  string,
  { label: string; className: string; Icon: React.ComponentType<{ size?: number; 'aria-hidden'?: boolean }> }
> = {
  pendiente_revision: { label: 'Pendiente de aprobación', className: 'is-warn', Icon: Clock3 },
  aprobado: { label: 'Activa', className: 'is-active', Icon: CheckCircle2 },
  observado: { label: 'Requiere revisión', className: 'is-warn', Icon: AlertCircle },
  rechazado: { label: 'Rechazada', className: 'is-danger', Icon: XCircle },
};

function sortVets(list: VetRegistration[]): VetRegistration[] {
  return [...list].sort((a, b) => {
    const aPending = a.approvalStatus === 'pendiente_revision' ? 0 : 1;
    const bPending = b.approvalStatus === 'pendiente_revision' ? 0 : 1;
    return aPending - bPending;
  });
}

export function AdminVetApprovalPanel({ adminUid }: AdminVetApprovalPanelProps) {
  const [registrations, setRegistrations] = useState<VetRegistration[]>([]);
  const [docsByReg, setDocsByReg] = useState<Record<string, VetSupportingDoc[]>>({});
  const [notesByReg, setNotesByReg] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<VetFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [pendingConfirm, setPendingConfirm] = useState<{ regId: string; status: 'rechazado' } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const loadRegistrations = async () => {
    setLoading(true);
    setError('');
    try {
      const snap = await getDocs(collection(db, 'vetRegistrations'));
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<VetRegistration, 'id'>),
      }));
      setRegistrations(sortVets(list));
    } catch {
      setError('No se pudieron actualizar las solicitudes de veterinarias.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    const unsub = onSnapshot(
      collection(db, 'vetRegistrations'),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<VetRegistration, 'id'>),
        }));
        setRegistrations(sortVets(list));
        setLoading(false);
      },
      () => {
        setError('No se pudieron cargar las solicitudes de veterinarias.');
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const pendingCount = useMemo(
    () => registrations.filter((r) => r.approvalStatus === 'pendiente_revision').length,
    [registrations]
  );

  const filteredRegistrations = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return registrations.filter((reg) => {
      if (filter === 'pendiente_revision' && reg.approvalStatus !== 'pendiente_revision') return false;
      if (filter === 'aprobado' && reg.approvalStatus !== 'aprobado') return false;
      if (filter === 'otros' && reg.approvalStatus !== 'observado' && reg.approvalStatus !== 'rechazado') return false;
      if (!q) return true;
      return [
        reg.commercialName,
        reg.nit,
        reg.city,
        reg.corporateEmail,
        reg.contactName,
        reg.contactEmail,
        reg.responsibleVetName,
      ]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q));
    });
  }, [registrations, filter, searchTerm]);

  const handleLoadSupportingDocs = async (regId: string) => {
    setError('');
    try {
      const snap = await getDocs(collection(db, 'vetRegistrations', regId, 'documents'));
      const list = snap.docs.map((d) => d.data() as VetSupportingDoc);
      setDocsByReg((prev) => ({ ...prev, [regId]: list }));
    } catch {
      setError('No se pudieron cargar los documentos de soporte.');
    }
  };

  const handleDecision = async (
    reg: VetRegistration,
    nextStatus: 'aprobado' | 'observado' | 'rechazado'
  ) => {
    setFeedback('');
    setError('');
    const rawNote = notesByReg[reg.id] ?? reg.reviewNotes ?? '';
    const validated = validateAdminDecisionReason(nextStatus, rawNote);
    if (!validated.ok) {
      setError(validated.error);
      return;
    }

    setBusyId(reg.id);
    try {
      const batch = writeBatch(db);
      const now = serverTimestamp();

      batch.update(doc(db, 'vetRegistrations', reg.id), {
        approvalStatus: nextStatus,
        reviewedByUid: adminUid,
        reviewNotes: validated.reason.slice(0, 500),
        updatedAt: now,
      });

      batch.update(doc(db, 'users', reg.ownerId), {
        vetApprovalStatus: nextStatus,
        updatedAt: now,
      });

      await batch.commit();
      setPendingConfirm(null);
      setFeedback(
        `Solicitud de "${reg.commercialName}" actualizada a estado: ${VET_STATUS_META[nextStatus]?.label ?? nextStatus}.`
      );
    } catch {
      setError('No se pudo actualizar el estado administrativo de la solicitud.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <section className="card" aria-labelledby="adminVetTitle">
      <div className="bar">
        <div>
          <h2 id="adminVetTitle">
            <ShieldCheck size={18} aria-hidden="true" /> Validación administrativa de veterinarias
            {registrations.length > 0 ? ` (${registrations.length})` : ''}
          </h2>
          <p className="muted completeness-meta">
            Solo administradores autorizados pueden aprobar o rechazar establecimientos antes de habilitar privilegios clínicos.
            {pendingCount > 0 ? ` Tienes ${pendingCount} ${pendingCount === 1 ? 'solicitud pendiente' : 'solicitudes pendientes'}.` : ''}
          </p>
        </div>
        <button
          type="button"
          className="pp-btn alt"
          disabled={loading}
          onClick={() => void loadRegistrations()}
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

      {registrations.length > 0 ? (
        <div className="zoovio-admin-toolbar">
          <div className="controls" role="group" aria-label="Filtrar solicitudes de veterinarias">
            {(
              [
                { id: 'all', label: `Todas (${registrations.length})` },
                { id: 'pendiente_revision', label: `Pendientes (${pendingCount})` },
                {
                  id: 'aprobado',
                  label: `Activas (${registrations.filter((r) => r.approvalStatus === 'aprobado').length})`,
                },
                {
                  id: 'otros',
                  label: `Revisión / Rechazadas (${
                    registrations.filter(
                      (r) => r.approvalStatus === 'observado' || r.approvalStatus === 'rechazado'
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
            aria-label="Buscar clínica veterinaria"
            placeholder="Buscar por nombre, NIT, ciudad o correo…"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      ) : null}

      {loading ? (
        <p className="muted">Cargando solicitudes de veterinarias…</p>
      ) : filteredRegistrations.length === 0 ? (
        <p className="muted">
          {registrations.length === 0
            ? 'No hay solicitudes empresariales registradas para revisión en este momento.'
            : 'No hay clínicas que coincidan con el filtro o la búsqueda actual.'}
        </p>
      ) : (
        <div className="admin-vet-list">
          {filteredRegistrations.map((reg) => {
            const loadedDocs = docsByReg[reg.id];
            const statusMeta = VET_STATUS_META[reg.approvalStatus] ?? {
              label: reg.approvalStatus,
              className: '',
              Icon: Clock3,
            };
            const StatusIcon = statusMeta.Icon;
            const confirmingReject =
              pendingConfirm?.regId === reg.id && pendingConfirm.status === 'rechazado';
            return (
              <article key={reg.id} className="row admin-vet-row">
                <div className="admin-vet-info">
                  <div className="zoovio-admin-status-row">
                    <strong>
                      {reg.commercialName} · NIT {reg.nit}
                    </strong>
                    <span className={`zoovio-admin-badge ${statusMeta.className}`}>
                      <StatusIcon size={13} aria-hidden={true} />
                      <span>{statusMeta.label}</span>
                    </span>
                  </div>
                  <small>
                    Correo: {reg.corporateEmail} · {reg.city}
                  </small>
                  <small>
                    Contacto: {reg.contactName} ({reg.contactEmail} · {reg.contactPhone})
                  </small>
                  <small>
                    Médico veterinario: {reg.responsibleVetName} ({reg.responsibleVetProfession}) · Matrícula:{' '}
                    {reg.professionalLicenseNumber} ({reg.licenseIssuingEntity})
                  </small>

                  <div className="controls">
                    <button
                      type="button"
                      className="pp-btn alt"
                      onClick={() => void handleLoadSupportingDocs(reg.id)}
                    >
                      <ClipboardCheck size={15} aria-hidden="true" />
                      Ver documentos adjuntos
                    </button>
                  </div>

                  {loadedDocs ? (
                    <ul className="vet-supporting-doc-list">
                      {loadedDocs.map((d, idx) => (
                        <li key={`${d.fileName}-${idx}`} className="vet-supporting-doc-item">
                          <DocumentPreviewAction source={d} />
                          <a
                            href={d.fileDataUrl}
                            download={d.fileName}
                            className="pp-link"
                          >
                            Descargar {d.fileName}
                          </a>
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  <label className="pp-label">
                    Observaciones de revisión administrativa (obligatorias para solicitar ajustes o rechazar)
                    <input
                      type="text"
                      className="pp-input"
                      maxLength={500}
                      placeholder="Motivo de aprobación, observación o rechazo"
                      value={notesByReg[reg.id] ?? reg.reviewNotes ?? ''}
                      onChange={(e) =>
                        setNotesByReg((prev) => ({ ...prev, [reg.id]: e.target.value }))
                      }
                    />
                  </label>

                  {confirmingReject ? (
                    <div className="zoovio-admin-confirm-box" role="alertdialog" aria-label="Confirmar rechazo de clínica">
                      <p>
                        ¿Confirmas rechazar la solicitud de <strong>{reg.commercialName}</strong>? La clínica no podrá acceder a expedientes clínicos hasta ser aprobada.
                      </p>
                      <div className="controls">
                        <button
                          type="button"
                          className="pp-btn is-danger"
                          disabled={busyId === reg.id}
                          onClick={() => void handleDecision(reg, 'rechazado')}
                        >
                          <XCircle size={15} aria-hidden="true" />
                          Confirmar rechazo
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
                        disabled={busyId === reg.id || reg.approvalStatus === 'aprobado'}
                        onClick={() => void handleDecision(reg, 'aprobado')}
                      >
                        <CheckCircle2 size={15} aria-hidden="true" />
                        {reg.approvalStatus === 'rechazado' || reg.approvalStatus === 'observado'
                          ? 'Aprobar / Reactivar clínica'
                          : 'Aprobar clínica'}
                      </button>
                      <button
                        type="button"
                        className="pp-btn alt"
                        disabled={busyId === reg.id}
                        onClick={() => void handleDecision(reg, 'observado')}
                      >
                        Solicitar ajustes
                      </button>
                      <button
                        type="button"
                        className="pp-btn alt is-danger"
                        disabled={busyId === reg.id || reg.approvalStatus === 'rechazado'}
                        onClick={() => {
                          setError('');
                          const check = validateAdminDecisionReason(
                            'rechazado',
                            notesByReg[reg.id] ?? reg.reviewNotes ?? ''
                          );
                          if (!check.ok) {
                            setError(check.error);
                            return;
                          }
                          setPendingConfirm({ regId: reg.id, status: 'rechazado' });
                        }}
                      >
                        <XCircle size={15} aria-hidden="true" />
                        Rechazar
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
}

