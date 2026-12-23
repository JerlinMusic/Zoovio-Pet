import React from 'react';
import {
  BookOpen,
  Compass,
  FlaskConical,
  ListChecks,
  LogOut,
  MessageSquareWarning,
  RefreshCw,
} from 'lucide-react';
import type { PilotDemoRole } from '../../types/zoovioPet';

interface PilotDemoBannerProps {
  demoRole: PilotDemoRole;
  onSwitchDemoRole: (role: PilotDemoRole) => void;
  onStartTour: () => void;
  onOpenSetup: () => void;
  onOpenHelp: () => void;
  onOpenFeedback: () => void;
  onResetDemo: () => void;
  onExitDemo: () => void;
}

export const PilotDemoBanner: React.FC<PilotDemoBannerProps> = ({
  demoRole,
  onSwitchDemoRole,
  onStartTour,
  onOpenSetup,
  onOpenHelp,
  onOpenFeedback,
  onResetDemo,
  onExitDemo,
}) => {
  return (
    <section
      id="pilotDemoBanner"
      className="pilot-demo-banner"
      role="region"
      aria-label="Controles del modo demostración aislado"
    >
      <div className="pilot-demo-banner-main">
        <div className="pilot-demo-banner-copy">
          <span className="pilot-demo-badge">
            <FlaskConical size={14} aria-hidden="true" />
            <span>Modo demostración · Datos sintéticos aislados</span>
          </span>
          <p className="pilot-demo-subtitle">
            Sin lectura ni escritura en cuentas reales ni en Firestore. Perfil{' '}
            <strong>{demoRole === 'owner' ? 'Propietario Demo' : 'Veterinaria Independiente Demo'}</strong>.
          </p>
        </div>

        <div className="pilot-demo-role-switch" role="group" aria-label="Cambiar perfil de demostración">
          <button
            type="button"
            id="demoSwitchOwnerBtn"
            className="pp-btn alt"
            aria-pressed={demoRole === 'owner'}
            onClick={() => onSwitchDemoRole('owner')}
          >
            Propietario Demo
          </button>
          <button
            type="button"
            id="demoSwitchVetBtn"
            className="pp-btn alt"
            aria-pressed={demoRole === 'vet'}
            onClick={() => onSwitchDemoRole('vet')}
          >
            Veterinaria Demo
          </button>
        </div>
      </div>

      <div className="pilot-demo-banner-actions">
        <button type="button" id="demoStartTourBtn" className="pp-btn alt" onClick={onStartTour}>
          <Compass size={15} aria-hidden="true" />
          <span>Recorrido guiado</span>
        </button>
        <button type="button" id="demoOpenSetupBtn" className="pp-btn alt" onClick={onOpenSetup}>
          <ListChecks size={15} aria-hidden="true" />
          <span>Configuración inicial</span>
        </button>
        <button type="button" id="demoOpenHelpBtn" className="pp-btn alt" onClick={onOpenHelp}>
          <BookOpen size={15} aria-hidden="true" />
          <span>Centro de ayuda</span>
        </button>
        <button type="button" id="demoOpenFeedbackBtn" className="pp-btn alt" onClick={onOpenFeedback}>
          <MessageSquareWarning size={15} aria-hidden="true" />
          <span>Reportar / Feedback</span>
        </button>
        <button type="button" id="demoResetBtn" className="pp-btn alt" onClick={onResetDemo}>
          <RefreshCw size={15} aria-hidden="true" />
          <span>Reiniciar demo</span>
        </button>
        <button type="button" id="demoExitBtn" className="pp-btn alt" onClick={onExitDemo}>
          <LogOut size={15} aria-hidden="true" />
          <span>Salir de demo</span>
        </button>
      </div>
    </section>
  );
};
