import React, { useState, useEffect, useRef } from 'react';
import { createFormSubmitGate, describeFormFailure, FORM_OFFLINE_MESSAGE, isFormOffline } from '../lib/formSubmitResilience';
import { FileEdit, AlertCircle, X, ShieldCheck } from 'lucide-react';
import type {
  ClinicalAddendum,
  RecordCategory,
  RecordStatus,
} from '../types/zoovioPet';

export interface AddendumTargetRecord {
  id: string;
  petId: string;
  ownerId: string;
  title: string;
  date: string;
  category: RecordCategory;
  severityOrDose: string;
  nextDueDate: string;
  status: RecordStatus;
  notes: string;
  clinicOrVet: string;
  verificationLabel: string;
}

interface ClinicalAddendumModalProps {
  open: boolean;
  target: AddendumTargetRecord | null;
  clinicName: string;
  professionalName: string;
  onClose: () => void;
  onSubmitAddendum: (params: {
    target: AddendumTargetRecord;
    correctionReason: string;
    newSnapshot: ClinicalAddendum['newSnapshot'];
  }) => Promise<void>;
}

const CATEGORY_OPTIONS: Array<{ value: RecordCategory; label: string }> = [
  { value: 'consulta', label: 'Consulta clínica' },
  { value: 'vacuna', label: 'Vacuna' },
  { value: 'desparasitacion', label: 'Desparasitación' },
  { value: 'alergia', label: 'Alergia / Reacción' },
  { value: 'diagnostico', label: 'Diagnóstico / Condición' },
  { value: 'medicamento', label: 'Medicamento' },
  { value: 'tratamiento', label: 'Tratamiento' },
  { value: 'examen', label: 'Examen clínico' },
  { value: 'resultado', label: 'Resultado laboratorio' },
  { value: 'procedimiento', label: 'Procedimiento' },
  { value: 'cirugia', label: 'Cirugía' },
  { value: 'hospitalizacion', label: 'Hospitalización' },
  { value: 'control', label: 'Control / Peso' },
];

const STATUS_OPTIONS: Array<{ value: RecordStatus; label: string }> = [
  { value: 'vigente', label: 'Vigente' },
  { value: 'pendiente', label: 'Pendiente' },
  { value: 'completado', label: 'Completado' },
  { value: 'critico', label: 'Crítico / Prioritario' },
];

export const ClinicalAddendumModal: React.FC<ClinicalAddendumModalProps> = (props) => {
  if (!props.open || !props.target) return null;
  return <ClinicalAddendumEditor key={JSON.stringify([props.target.ownerId, props.target.petId, props.target.id])} {...props} target={props.target} />;
};

function ClinicalAddendumEditor({
  target,
  clinicName,
  professionalName,
  onClose,
  onSubmitAddendum,
}: Omit<ClinicalAddendumModalProps, 'target'> & { target: AddendumTargetRecord }) {
  const [title, setTitle] = useState(target.title);
  const [date, setDate] = useState(target.date);
  const [category, setCategory] = useState<RecordCategory>(target.category);
  const [severityOrDose, setSeverityOrDose] = useState(target.severityOrDose || '');
  const [nextDueDate, setNextDueDate] = useState(target.nextDueDate || '');
  const [status, setStatus] = useState<RecordStatus>(target.status);
  const [notes, setNotes] = useState(target.notes.replace('[Emitido por veterinaria]', '').trim());
  const [correctionReason, setCorrectionReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitGate] = useState(createFormSubmitGate);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const requestClose = () => { if (!submitGate.hasPending()) onClose(); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitGate.hasPending()) return;
    const cleanReason = correctionReason.trim();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('El título clínico actualizado es obligatorio.');
      return;
    }
    if (cleanReason.length < 6) {
      setError('Indica el motivo técnico de la adenda clínica (mínimo 6 caracteres).');
      return;
    }
    if (isFormOffline()) {
      setError(FORM_OFFLINE_MESSAGE);
      return;
    }
    const release = submitGate.tryAcquire();
    if (!release) return;
    setSubmitting(true);
    setError('');
    try {
      await onSubmitAddendum({
        target,
        correctionReason: cleanReason,
        newSnapshot: {
          title: cleanTitle,
          date: date || target.date,
          category,
          severityOrDose: severityOrDose.trim(),
          nextDueDate: nextDueDate.trim(),
          status,
          notes: notes.trim(),
        },
      });
      if (mounted.current) onClose();
    } catch (err) {
      setError(describeFormFailure(err, 'No se pudo guardar la adenda clínica.'));
    } finally {
      release();
      setSubmitting(false);
    }
  };

  return (
    <div
      className="pp-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="zh-addendum-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div className="pp-modal-panel zh-modal-panel">
        <div className="zh-modal-header">
          <div className="zh-modal-title-row">
            <span className="zh-modal-icon is-amber">
              <FileEdit size={18} />
            </span>
            <div>
              <h3 id="zh-addendum-title">Agregar adenda clínica inmutable</h3>
              <p>
                Los registros consolidados nunca se sobrescriben ni eliminan. Esta adenda quedará
                vinculada preservando la versión original.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="pp-icon-close"
            onClick={requestClose}
            disabled={submitting}
            aria-label="Cerrar modal de adenda"
          >
            <X size={18} />
          </button>
        </div>

        <div className="zh-addendum-readonly-box">
          <div className="zh-addendum-readonly-head">
            <ShieldCheck size={15} />
            <span>Registro original conservado · {target.verificationLabel}</span>
          </div>
          <div className="zh-addendum-readonly-grid">
            <div>
              <small>Título original</small>
              <strong>{target.title}</strong>
            </div>
            <div>
              <small>Fecha y origen</small>
              <span>
                {target.date} · {target.clinicOrVet || 'Origen registrado'}
              </span>
            </div>
            {target.severityOrDose ? (
              <div>
                <small>Dosis / Medida</small>
                <span>{target.severityOrDose}</span>
              </div>
            ) : null}
            {target.nextDueDate ? (
              <div>
                <small>Próximo control</small>
                <span>{target.nextDueDate}</span>
              </div>
            ) : null}
          </div>
          {target.notes ? (
            <p className="zh-addendum-readonly-notes">
              {target.notes.replace('[Emitido por veterinaria]', '').trim()}
            </p>
          ) : null}
        </div>

        <form onSubmit={handleSubmit} className="zh-modal-form" aria-busy={submitting}>
          <div className="zh-form-meta-line">
            <span>
              Emisor de la adenda: <strong>{clinicName || 'Clínica autorizada'}</strong>
              {professionalName ? ` · ${professionalName}` : ''}
            </span>
          </div>

          <label className="zh-field">
            <span>Motivo clínico / justificación de la adenda *</span>
            <input
              type="text"
              required
              maxLength={240}
              value={correctionReason}
              onChange={(e) => setCorrectionReason(e.target.value)}
              placeholder="Ej. Actualización de lote vacunal, ajuste de diagnóstico o aclaración posológica"
            />
          </label>

          <div className="zh-form-grid-2">
            <label className="zh-field">
              <span>Título actualizado *</span>
              <input
                type="text"
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label className="zh-field">
              <span>Categoría clínica</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as RecordCategory)}
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="zh-form-grid-3">
            <label className="zh-field">
              <span>Fecha del evento</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label className="zh-field">
              <span>Dosis / Resultado / Peso</span>
              <input
                type="text"
                maxLength={120}
                value={severityOrDose}
                onChange={(e) => setSeverityOrDose(e.target.value)}
                placeholder="Ej. 12.4 kg o 1 ml SC"
              />
            </label>
            <label className="zh-field">
              <span>Próximo control</span>
              <input
                type="date"
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
              />
            </label>
          </div>

          <div className="zh-form-grid-2">
            <label className="zh-field">
              <span>Estado clínico resultante</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as RecordStatus)}
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="zh-field zh-field-info">
              <span>Estado de trazabilidad</span>
              <div className="zh-inline-static-note">
                Pasará a <strong>Corregido mediante adenda clínica</strong>
              </div>
            </div>
          </div>

          <label className="zh-field">
            <span>Observaciones clínicas actualizadas</span>
            <textarea
              rows={3}
              maxLength={800}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Detalle clínico complementario o corrección documentada..."
            />
          </label>

          {error ? (
            <div className="zh-error-banner" role="alert">
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="zh-modal-actions">
            <button
              type="button"
              className="pp-btn pp-btn-secondary"
              onClick={requestClose}
              disabled={submitting}
            >
              Cancelar
            </button>
            <button type="submit" className="pp-btn pp-btn-primary" disabled={submitting}>
              {submitting ? 'Guardando adenda...' : 'Registrar adenda inmutable'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
