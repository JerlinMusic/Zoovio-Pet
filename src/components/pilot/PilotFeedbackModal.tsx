import React, { useEffect, useRef, useState } from 'react';
import { MessageSquareWarning, Send, ShieldAlert, X } from 'lucide-react';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';
import {
  FEEDBACK_CATEGORY_LABELS,
  FEEDBACK_SEVERITY_LABELS,
} from '../../lib/pilotResources';
import { ZOOVIO_MODULES } from '../../modules/registry';
import type {
  PilotFeedbackCategory,
  PilotFeedbackItem,
  PilotFeedbackSeverity,
} from '../../types/zoovioPet';

interface PilotFeedbackModalProps {
  open: boolean;
  defaultModuleId: string;
  portalMode: 'owner' | 'vet' | 'admin';
  isDemoMode: boolean;
  recentFeedback: PilotFeedbackItem[];
  onSubmitFeedback: (draft: {
    moduleId: string;
    category: PilotFeedbackCategory;
    severity: PilotFeedbackSeverity;
    title: string;
    description: string;
    stepsToReproduce: string;
  }) => Promise<void> | void;
  onClose: () => void;
}

const STATUS_BADGE_LABELS: Record<PilotFeedbackItem['status'], string> = {
  nuevo: 'Nuevo',
  en_revision: 'En revisión',
  resuelto: 'Resuelto',
  descartado: 'Descartado',
};

export const PilotFeedbackModal: React.FC<PilotFeedbackModalProps> = ({
  open,
  defaultModuleId,
  portalMode,
  isDemoMode,
  recentFeedback,
  onSubmitFeedback,
  onClose,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const submitLock = useRef(false);
  const requestClose = () => { if (!submitLock.current) onClose(); };
  useAccessibleModal(open, panelRef, requestClose);

  const [moduleId, setModuleId] = useState(defaultModuleId || 'zoovio_pet');
  const [category, setCategory] = useState<PilotFeedbackCategory>('usabilidad');
  const [severity, setSeverity] = useState<PilotFeedbackSeverity>('media');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [stepsToReproduce, setStepsToReproduce] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (open && !title.trim() && !description.trim() && !stepsToReproduce.trim()) {
      setModuleId(defaultModuleId || 'zoovio_pet');
      setErrorMsg(''); setSuccessMsg('');
    }
  }, [open, defaultModuleId]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLock.current) return;
    if (!isDemoMode && !navigator.onLine) { setErrorMsg('Sin conexión. El borrador sigue aquí; reconecta antes de enviar.'); return; }
    setErrorMsg('');
    setSuccessMsg('');

    if (title.trim().length < 4) {
      setErrorMsg('Escribe un título breve de al menos 4 caracteres.');
      return;
    }
    if (description.trim().length < 10) {
      setErrorMsg('Describe lo observado o tu sugerencia con al menos 10 caracteres.');
      return;
    }

    submitLock.current = true;
    setSubmitting(true);
    try {
      await onSubmitFeedback({
        moduleId,
        category,
        severity,
        title: title.trim().slice(0, 120),
        description: description.trim().slice(0, 1500),
        stepsToReproduce: stepsToReproduce.trim().slice(0, 1000),
      });
      setTitle('');
      setDescription('');
      setStepsToReproduce('');
      setSuccessMsg(
        isDemoMode
          ? 'Reporte registrado en la sesión de demostración (sin envío a servidores).'
          : 'Reporte enviado correctamente al canal de la plataforma en Zoovio Admin.'
      );
    } catch {
      setErrorMsg('No pudimos guardar tu reporte. Verifica tu conexión e intenta nuevamente.');
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="pp-modal-overlay" role="presentation" onClick={requestClose}>
      <div
        ref={panelRef}
        id="pilotFeedbackModal"
        className="pp-modal-card pilot-modal-card"
        role="dialog"
        aria-modal="true"
        aria-busy={submitting}
        aria-labelledby="pilotFeedbackTitle"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pp-modal-head">
          <div className="pilot-modal-head-copy">
            <span className="active-pet-kicker">
              <MessageSquareWarning size={13} aria-hidden="true" />
              <span>Canal de retroalimentación y reporte de errores · {portalMode.toUpperCase()}</span>
            </span>
            <h2 id="pilotFeedbackTitle">Cuéntanos qué funciona bien o qué falla</h2>
          </div>
          <button
            type="button"
            className="header-icon-btn"
            aria-label="Cerrar canal de retroalimentación"
            onClick={requestClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="pilot-security-notice" role="note">
          <ShieldAlert size={16} aria-hidden="true" />
          <span>
            Por seguridad, no incluyas contraseñas, códigos OTP, nombres, documentos ni datos clínicos identificables. Describe el recorrido y el resultado observado. En la demo usa datos ficticios.
          </span>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="pilot-feedback-form">
          <div className="pilot-feedback-select-grid">
            <label className="pp-label">
              Módulo
              <select
                id="feedbackModuleSelect"
                className="pp-select"
                value={moduleId}
                onChange={(e) => setModuleId(e.target.value)}
              >
                {ZOOVIO_MODULES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="pp-label">
              Categoría
              <select
                id="feedbackCategorySelect"
                className="pp-select"
                value={category}
                onChange={(e) => setCategory(e.target.value as PilotFeedbackCategory)}
              >
                {Object.entries(FEEDBACK_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            <label className="pp-label">
              Prioridad / Severidad
              <select
                id="feedbackSeveritySelect"
                className="pp-select"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as PilotFeedbackSeverity)}
              >
                {Object.entries(FEEDBACK_SEVERITY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="pp-label">
            Título breve *
            <input
              id="feedbackTitleInput"
              type="text"
              className="pp-input"
              maxLength={120}
              required
              placeholder="Ej. Al cambiar de mascota el calendario mantiene la fecha previa"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>

          <label className="pp-label">
            Descripción detallada *
            <textarea
              id="feedbackDescriptionInput"
              className="pp-textarea"
              maxLength={1500}
              required
              placeholder="Qué esperabas que ocurriera y qué ocurrió realmente, o qué mejora propones."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>

          <label className="pp-label">
            Pasos para reproducir (recomendado para errores)
            <textarea
              id="feedbackStepsInput"
              className="pp-textarea"
              maxLength={1000}
              placeholder="1. Ir a... 2. Pulsar... 3. Resultado observado..."
              value={stepsToReproduce}
              onChange={(e) => setStepsToReproduce(e.target.value)}
            />
          </label>

          {errorMsg ? (
            <p className="auth-feedback-error" role="alert">
              {errorMsg}
            </p>
          ) : null}
          {successMsg ? (
            <p className="auth-feedback-info" role="status">
              {successMsg}
            </p>
          ) : null}

          <div className="pilot-modal-actions">
            <span className="muted">
              {isDemoMode ? 'Almacenamiento temporal en memoria demo' : 'Envío directo a Zoovio Admin'}
            </span>
            <div className="pilot-modal-actions-right">
              <button type="button" className="pp-btn alt" onClick={requestClose}>
                Cerrar
              </button>
              <button
                type="submit"
                id="feedbackSubmitBtn"
                className="pp-btn"
                disabled={submitting}
              >
                <Send size={15} aria-hidden="true" />
                <span>{submitting ? 'Enviando…' : 'Enviar reporte'}</span>
              </button>
            </div>
          </div>
        </form>

        {recentFeedback.length > 0 ? (
          <div className="pilot-recent-feedback-box">
            <h3>Tus reportes recientes ({recentFeedback.length})</h3>
            <ul className="pilot-recent-feedback-list">
              {recentFeedback.slice(0, 5).map((item) => (
                <li key={item.id} className="pilot-recent-feedback-item">
                  <div>
                    <strong>{item.title}</strong>
                    <small className="muted">
                      {item.moduleId} · {FEEDBACK_SEVERITY_LABELS[item.severity]} ·{' '}
                      {item.createdAtIso.slice(0, 10)}
                    </small>
                  </div>
                  <span className={`pilot-status-tag status-${item.status}`}>
                    {STATUS_BADGE_LABELS[item.status]}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
};
