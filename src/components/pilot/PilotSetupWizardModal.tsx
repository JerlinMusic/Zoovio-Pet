import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Circle, ListChecks, Save, X } from 'lucide-react';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';
import { getPilotSetupChecklist } from '../../lib/pilotResources';
import type { PilotOnboardingState } from '../../types/zoovioPet';

interface PilotSetupWizardModalProps {
  open: boolean;
  roleContext: 'owner' | 'vet';
  state: PilotOnboardingState;
  saving?: boolean;
  isDemoMode?: boolean;
  onSave: (nextState: PilotOnboardingState) => Promise<void> | void;
  onOpenHelpLegal?: () => void;
  onClose: () => void;
}

export const PilotSetupWizardModal: React.FC<PilotSetupWizardModalProps> = ({
  open,
  roleContext,
  state,
  saving = false,
  isDemoMode = false,
  onSave,
  onOpenHelpLegal,
  onClose,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  useAccessibleModal(open, panelRef, onClose);

  const checklist = getPilotSetupChecklist(roleContext);
  const [completedSteps, setCompletedSteps] = useState<string[]>(state.completedSteps);
  const [clinicNameHint, setClinicNameHint] = useState(state.clinicNameHint || '');
  const [preferredReminderLead, setPreferredReminderLead] = useState(
    state.preferredReminderLead || (roleContext === 'vet' ? '08:00-18:00' : '24h')
  );
  const [emergencyContactHint, setEmergencyContactHint] = useState(
    state.emergencyContactHint || ''
  );
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setCompletedSteps(state.completedSteps || []);
    setClinicNameHint(state.clinicNameHint || '');
    setPreferredReminderLead(
      state.preferredReminderLead || (roleContext === 'vet' ? '08:00-18:00' : '24h')
    );
    setEmergencyContactHint(state.emergencyContactHint || '');
    setErrorMsg('');
  }, [open, state, roleContext]);

  if (!open) return null;

  const toggleStep = (stepId: string) => {
    setCompletedSteps((prev) =>
      prev.includes(stepId) ? prev.filter((id) => id !== stepId) : [...prev, stepId]
    );
  };

  const requiredStepIds = checklist.filter((s) => s.required).map((s) => s.id);
  const allRequiredDone = requiredStepIds.every((id) => completedSteps.includes(id));
  const completedCount = checklist.filter((s) => completedSteps.includes(s.id)).length;
  const pct = Math.round((completedCount / checklist.length) * 100);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!completedSteps.includes('consentimiento_piloto')) {
      setErrorMsg('Confirma la lectura del consentimiento y términos de la plataforma antes de finalizar.');
      return;
    }

    const nextState: PilotOnboardingState = {
      ...state,
      roleContext,
      completedSteps: Array.from(new Set(completedSteps)),
      setupCompleted: allRequiredDone,
      clinicNameHint: clinicNameHint.trim().slice(0, 100),
      preferredReminderLead: preferredReminderLead.trim().slice(0, 40),
      emergencyContactHint: emergencyContactHint.trim().slice(0, 120),
      updatedAtIso: new Date().toISOString(),
    };

    try {
      await onSave(nextState);
      onClose();
    } catch {
      setErrorMsg('No se pudo guardar la configuración inicial. Intenta de nuevo.');
    }
  };

  return (
    <div className="pp-modal-overlay" role="presentation" onClick={onClose}>
      <div
        ref={panelRef}
        id="pilotSetupWizardModal"
        className="pp-modal-card pilot-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pilotSetupWizardTitle"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pp-modal-head">
          <div className="pilot-modal-head-copy">
            <span className="active-pet-kicker">
              <ListChecks size={13} aria-hidden="true" />
              <span>
                Asistente de configuración inicial ·{' '}
                {roleContext === 'vet' ? 'Clínica Veterinaria' : 'Propietario'}
              </span>
            </span>
            <h2 id="pilotSetupWizardTitle">Prepara tu entorno para tu cuenta</h2>
          </div>
          <button
            type="button"
            className="header-icon-btn"
            aria-label="Cerrar asistente de configuración"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="pilot-tour-progress-wrap">
          <progress
            className="pilot-tour-progress"
            value={pct}
            max={100}
            aria-label={`Configuración completada al ${pct}%`}
          />
          <span className="pilot-tour-progress-label tabular-nums">
            {completedCount} de {checklist.length} pasos ({pct}%)
          </span>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="pilot-setup-form">
          <div className="pilot-checklist-grid" role="group" aria-label="Lista de verificación inicial">
            {checklist.map((step) => {
              const checked = completedSteps.includes(step.id);
              return (
                <button
                  key={step.id}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  className={`pilot-checklist-item ${checked ? 'is-checked' : ''}`}
                  onClick={() => toggleStep(step.id)}
                >
                  <span className="pilot-checklist-icon" aria-hidden="true">
                    {checked ? <CheckCircle2 size={18} /> : <Circle size={18} />}
                  </span>
                  <span className="pilot-checklist-copy">
                    <strong>
                      {step.title}{' '}
                      <small className="pilot-step-req">
                        ({step.required ? 'Requerido' : 'Opcional'})
                      </small>
                    </strong>
                    <span>{step.description}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="pilot-setup-fields">
            <label className="pp-label">
              {roleContext === 'vet'
                ? 'Nombre visible de la clínica / sede principal'
                : 'Veterinaria habitual o de preferencia (opcional)'}
              <input
                type="text"
                className="pp-input"
                maxLength={100}
                placeholder={
                  roleContext === 'vet'
                    ? 'Ej. Clínica Veterinaria San Marcos'
                    : 'Ej. Clínica Veterinaria Alba'
                }
                value={clinicNameHint}
                onChange={(e) => setClinicNameHint(e.target.value)}
              />
            </label>

            <label className="pp-label">
              {roleContext === 'vet'
                ? 'Franja horaria habitual de atención'
                : 'Anticipación preferida para recordatorios'}
              <select
                className="pp-select"
                value={preferredReminderLead}
                onChange={(e) => setPreferredReminderLead(e.target.value)}
              >
                {roleContext === 'vet' ? (
                  <>
                    <option value="08:00-18:00">Lunes a sábado · 08:00 a 18:00</option>
                    <option value="07:00-20:00">Jornada extendida · 07:00 a 20:00</option>
                    <option value="24h">Urgencias 24 horas</option>
                  </>
                ) : (
                  <>
                    <option value="24h">24 horas antes de citas y vacunas</option>
                    <option value="48h">48 horas antes</option>
                    <option value="1h">1 hora antes para dosis diarias</option>
                  </>
                )}
              </select>
            </label>

            <label className="pp-label">
              {roleContext === 'vet'
                ? 'Canal prioritario de urgencias / coordinación'
                : 'Contacto de emergencia para Identificación QR'}
              <input
                type="text"
                className="pp-input"
                maxLength={120}
                placeholder={
                  roleContext === 'vet'
                    ? 'Ej. Línea clínica o recepción'
                    : 'Ej. Nombre y teléfono de contacto alternativo'
                }
                value={emergencyContactHint}
                onChange={(e) => setEmergencyContactHint(e.target.value)}
              />
            </label>
          </div>

          {onOpenHelpLegal ? (
            <div className="pilot-setup-legal-link-row">
              <button
                type="button"
                className="pp-btn alt"
                onClick={() => {
                  onClose();
                  onOpenHelpLegal();
                }}
              >
                Leer términos y política de privacidad vigentes
              </button>
            </div>
          ) : null}

          {errorMsg ? (
            <p className="auth-feedback-error" role="alert">
              {errorMsg}
            </p>
          ) : null}

          <div className="pilot-modal-actions">
            <span className="muted pilot-save-scope-note">
              {isDemoMode
                ? 'Se guarda solo en la memoria temporal del modo demostración.'
                : 'Se sincroniza de forma privada en tu perfil de la plataforma.'}
            </span>
            <div className="pilot-modal-actions-right">
              <button type="button" className="pp-btn alt" onClick={onClose}>
                Cancelar
              </button>
              <button
                type="submit"
                id="pilotSetupSaveBtn"
                className="pp-btn"
                disabled={saving}
              >
                <Save size={15} aria-hidden="true" />
                <span>{saving ? 'Guardando…' : 'Guardar configuración'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
