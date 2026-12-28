import { DocumentPreviewAction } from './DocumentPreviewAction';
import React, { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { VetRegistration, VetSupportingDoc } from '../types/zoovioPet';

interface AdminVetApprovalPanelProps {
  adminUid: string;
}

export function AdminVetApprovalPanel({ adminUid }: AdminVetApprovalPanelProps) {
  const [registrations, setRegistrations] = useState<VetRegistration[]>([]);
  const [docsByReg, setDocsByReg] = useState<Record<string, VetSupportingDoc[]>>({});
  const [notesByReg, setNotesByReg] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [feedback, setFeedback] = useState('');

  const loadRegistrations = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(collection(db, 'vetRegistrations'));
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<VetRegistration, 'id'>),
      }));
      setRegistrations(list);
    } catch {
      setFeedback('No se pudieron actualizar las solicitudes de veterinarias.');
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
        setRegistrations(list);
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const handleLoadSupportingDocs = async (regId: string) => {
    try {
      const snap = await getDocs(collection(db, 'vetRegistrations', regId, 'documents'));
      const list = snap.docs.map((d) => d.data() as VetSupportingDoc);
      setDocsByReg((prev) => ({ ...prev, [regId]: list }));
    } catch {
      setFeedback('No se pudieron cargar los documentos de soporte.');
    }
  };

  const handleDecision = async (
    reg: VetRegistration,
    nextStatus: 'aprobado' | 'observado' | 'rechazado'
  ) => {
    setBusyId(reg.id);
    setFeedback('');
    try {
      const batch = writeBatch(db);
      const now = serverTimestamp();
      const reviewNotes = (notesByReg[reg.id] ?? reg.reviewNotes ?? '').trim().slice(0, 500);

      batch.update(doc(db, 'vetRegistrations', reg.id), {
        approvalStatus: nextStatus,
        reviewedByUid: adminUid,
        reviewNotes,
        updatedAt: now,
      });

      batch.update(doc(db, 'users', reg.ownerId), {
        vetApprovalStatus: nextStatus,
        updatedAt: now,
      });

      await batch.commit();
      setFeedback(
        `Solicitud de "${reg.commercialName}" actualizada a estado: ${nextStatus.toUpperCase()}.`
      );
    } catch {
      setFeedback('No se pudo actualizar el estado administrativo de la solicitud.');
    } finally {
      setBusyId('');
    }
  };

  if (registrations.length === 0) {
    return (
      <section className="card" aria-labelledby="adminVetTitle">
        <div className="bar">
          <div>
            <h2 id="adminVetTitle">
              <ShieldCheck size={18} aria-hidden="true" /> Validación administrativa de veterinarias
            </h2>
            <p className="muted completeness-meta">
              Solo administradores autorizados pueden aprobar o rechazar establecimientos antes de habilitar privilegios clínicos.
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
        <p className="muted">
          {loading
            ? 'Cargando solicitudes de veterinarias…'
            : 'No hay solicitudes empresariales registradas para revisión en este momento.'}
        </p>
      </section>
    );
  }

  return (
    <section className="card" aria-labelledby="adminVetTitle">
      <div className="bar">
        <div>
          <h2 id="adminVetTitle">
            <ShieldCheck size={18} aria-hidden="true" /> Validación administrativa de veterinarias (
            {registrations.length})
          </h2>
          <p className="muted completeness-meta">
            Solo administradores autorizados pueden aprobar o rechazar establecimientos antes de habilitar privilegios clínicos.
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

      <div className="admin-vet-list">
        {registrations.map((reg) => {
          const loadedDocs = docsByReg[reg.id];
          return (
            <article key={reg.id} className="row admin-vet-row">
              <div className="admin-vet-info">
                <strong>
                  {reg.commercialName} · NIT {reg.nit}
                </strong>
                <small>
                  Estado actual: <strong>{reg.approvalStatus}</strong> · Correo: {reg.corporateEmail} ·{' '}
                  {reg.city}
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
                  Observaciones de revisión administrativa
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

                <div className="controls">
                  <button
                    type="button"
                    className="pp-btn"
                    disabled={busyId === reg.id}
                    onClick={() => void handleDecision(reg, 'aprobado')}
                  >
                    <CheckCircle2 size={15} aria-hidden="true" />
                    Aprobar clínica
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
                    className="pp-btn alt"
                    disabled={busyId === reg.id}
                    onClick={() => void handleDecision(reg, 'rechazado')}
                  >
                    <XCircle size={15} aria-hidden="true" />
                    Rechazar
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
