import React, { useState } from 'react';
import {
  ClipboardList,
  Lock,
  MessageSquare,
  Scale,
  Stethoscope,
  Syringe,
} from 'lucide-react';

interface QuickClinicalActionsProps {
  petName: string;
  canEditWeight: boolean;
  canEditVaccines: boolean;
  canSwitchToVetPortal?: boolean;
  onRegisterWeight: () => void;
  onAddVaccine: () => void;
  onCreateClinicalSummary: () => void;
  onSwitchToVetPortal?: () => void;
  onOpenClinicContact?: () => void;
}

export const QuickClinicalActions: React.FC<QuickClinicalActionsProps> = ({
  petName,
  canEditWeight,
  canEditVaccines,
  canSwitchToVetPortal = false,
  onRegisterWeight,
  onAddVaccine,
  onCreateClinicalSummary,
  onSwitchToVetPortal,
  onOpenClinicContact,
}) => {
  const [notice, setNotice] = useState<{
    title: string;
    message: string;
    actionTarget: 'weight' | 'vaccine';
  } | null>(null);

  const handleWeightClick = () => {
    setNotice(null);
    onRegisterWeight();
    if (!canEditWeight) {
      setNotice({
        actionTarget: 'weight',
        title: 'Registro de peso exclusivo de clínicas veterinarias',
        message: `Puedes consultar la curva histórica de ${petName} abajo. Para agregar un nuevo pesaje oficial, solicita la actualización a tu clínica veterinaria.`,
      });
    }
  };

  const handleVaccineClick = () => {
    setNotice(null);
    if (canEditVaccines) {
      onAddVaccine();
      return;
    }
    setNotice({
      actionTarget: 'vaccine',
      title: 'Vacunas administradas por clínicas autorizadas',
      message: `En el portal de propietario las vacunas de ${petName} son de consulta y descarga. Coordina con tu veterinaria autorizada para registrar una nueva dosis en el expediente.`,
    });
  };

  return (
    <section
      className="card quick-clinical-actions-card"
      aria-labelledby="quickClinicalActionsTitle"
    >
      <div className="quick-clinical-actions-head">
        <div>
          <span className="active-pet-kicker">Acciones Rápidas Clínicas</span>
          <h2 id="quickClinicalActionsTitle" className="quick-clinical-actions-title">
            Atención inmediata para {petName}
          </h2>
        </div>
        <span className="muted quick-clinical-actions-hint">
          Acceso directo en un clic a peso, vacunación y resumen clínico
        </span>
      </div>

      <div className="quick-clinical-actions-grid" role="group" aria-label="Acciones rápidas clínicas">
        <button
          type="button"
          id="quickActionRegisterWeightBtn"
          className="quick-clinical-action-btn"
          onClick={handleWeightClick}
        >
          <span className="quick-clinical-action-icon" aria-hidden="true">
            <Scale size={18} />
          </span>
          <span className="quick-clinical-action-copy">
            <strong>Registrar peso</strong>
            <small>
              {canEditWeight ? 'Añadir nuevo control ponderal' : 'Ver curva y solicitar registro clínico'}
            </small>
          </span>
          {!canEditWeight ? (
            <Lock size={14} className="quick-clinical-lock-icon" aria-hidden="true" />
          ) : null}
        </button>

        <button
          type="button"
          id="quickActionAddVaccineBtn"
          className="quick-clinical-action-btn"
          onClick={handleVaccineClick}
        >
          <span className="quick-clinical-action-icon" aria-hidden="true">
            <Syringe size={18} />
          </span>
          <span className="quick-clinical-action-copy">
            <strong>Añadir una vacuna</strong>
            <small>
              {canEditVaccines ? 'Registrar dosis y próximo refuerzo' : 'Solicitar carga a tu clínica'}
            </small>
          </span>
          {!canEditVaccines ? (
            <Lock size={14} className="quick-clinical-lock-icon" aria-hidden="true" />
          ) : null}
        </button>

        <button
          type="button"
          id="quickActionClinicalSummaryBtn"
          className="quick-clinical-action-btn is-primary-action"
          onClick={() => {
            setNotice(null);
            onCreateClinicalSummary();
          }}
        >
          <span className="quick-clinical-action-icon" aria-hidden="true">
            <ClipboardList size={18} />
          </span>
          <span className="quick-clinical-action-copy">
            <strong>Crear un resumen clínico</strong>
            <small>Generar ficha y enlace protegido al instante</small>
          </span>
        </button>
      </div>

      {notice ? (
        <div className="quick-clinical-permission-note" role="status">
          <div>
            <strong>{notice.title}</strong>
            <p>{notice.message}</p>
          </div>
          <div className="controls">
            {canSwitchToVetPortal && onSwitchToVetPortal ? (
              <button
                type="button"
                className="pp-btn"
                onClick={() => {
                  setNotice(null);
                  onSwitchToVetPortal();
                }}
              >
                <Stethoscope size={14} aria-hidden="true" />
                Ir a Zoovio Vet
              </button>
            ) : null}
            {onOpenClinicContact ? (
              <button
                type="button"
                className="pp-btn alt"
                onClick={() => {
                  setNotice(null);
                  onOpenClinicContact();
                }}
              >
                <MessageSquare size={14} aria-hidden="true" />
                Contactar clínica
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
};
