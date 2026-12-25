import React, { useId, useRef, useState } from 'react';
import { BarChart3, FileCheck2, Lock, ShieldCheck, ShoppingBag, Users } from 'lucide-react';
import { AdminVetApprovalPanel } from './AdminVetApprovalPanel';
import { AdminPilotConsole } from './pilot/AdminPilotConsole';
import { AdminAiCoreSummaryCard } from './AdminAiCoreSummaryCard';
import './admin-console-polish.css';

const AdminMarketPanel = React.lazy(() =>
  import('./zoovioMarket/AdminMarketPanel').then((m) => ({ default: m.AdminMarketPanel }))
);

interface AdminConsoleViewProps {
  adminUid: string;
  adminEmail: string;
  getIdToken?: () => Promise<string | undefined | null>;
}

const ADMIN_TABS = [
  { key: 'clinics', id: 'adminTabClinicsBtn', label: 'Clínicas y aprobaciones', Icon: ShieldCheck },
  { key: 'participants', id: 'adminTabParticipantsBtn', label: 'Participantes piloto', Icon: Users },
  { key: 'metrics', id: 'adminTabMetricsBtn', label: 'Métricas y feedback', Icon: BarChart3 },
  { key: 'legal', id: 'adminTabLegalBtn', label: 'Textos legales y consentimientos', Icon: FileCheck2 },
  { key: 'market', id: 'adminTabMarketBtn', label: 'Zoovio Market', Icon: ShoppingBag },
] as const;

type AdminTab = (typeof ADMIN_TABS)[number]['key'];

export const AdminConsoleView: React.FC<AdminConsoleViewProps> = ({
  adminUid,
  adminEmail,
  getIdToken,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('clinics');
  const [focusTab, setFocusTab] = useState<AdminTab>('clinics');
  const tabButtonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const panelId = useId();
  const activeTabId = ADMIN_TABS.find(({ key }) => key === activeTab)?.id;

  const handleTabNavigation = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = ADMIN_TABS.length - 1;
    let nextIndex: number;
    switch (event.key) {
      case 'ArrowRight': nextIndex = index === last ? 0 : index + 1; break;
      case 'ArrowLeft': nextIndex = index === 0 ? last : index - 1; break;
      case 'Home': nextIndex = 0; break;
      case 'End': nextIndex = last; break;
      default: return;
    }
    event.preventDefault();
    // Rove focus without loading another section until Enter, Space, or a click.
    setFocusTab(ADMIN_TABS[nextIndex].key);
    tabButtonRefs.current[nextIndex]?.focus();
  };

  return (
    <div className="zoovio-admin-console">
      <section className="card zoovio-admin-hero" aria-labelledby="zoovioAdminTitle">
        <div className="zoovio-admin-intro">
          <div className="zoovio-admin-copy">
            <span className="active-pet-kicker zoovio-admin-kicker">Módulo Zoovio Admin · Acceso restringido</span>
            <h1 id="zoovioAdminTitle" className="zoovio-admin-heading">
              <ShieldCheck size={22} aria-hidden="true" />
              <span>Gobierno, validación clínica y gestión del piloto</span>
            </h1>
            <p className="muted zoovio-admin-description">
              Sesión administrativa verificada (<bdi className="zoovio-admin-email">{adminEmail}</bdi>).
              Cada aprobación clínica, gestión de cohorte y publicación legal queda auditada en Firestore Rules.
            </p>
          </div>
          <span className="zoovio-admin-security-tag">
            <Lock size={14} aria-hidden="true" />
            <span>Verificación en servidor activa</span>
          </span>
        </div>

        <nav
          className="pilot-admin-tabs zoovio-admin-nav"
          role="tablist"
          aria-label="Secciones de Zoovio Admin"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setFocusTab(activeTab);
          }}
        >
          {ADMIN_TABS.map(({ key, id, label, Icon }, index) => (
            <button
              key={key}
              ref={(element) => { tabButtonRefs.current[index] = element; }}
              type="button"
              role="tab"
              id={id}
              aria-selected={activeTab === key}
              aria-controls={panelId}
              tabIndex={focusTab === key ? 0 : -1}
              className={`pp-btn zoovio-admin-tab ${activeTab === key ? '' : 'alt'}`}
              onFocus={() => setFocusTab(key)}
              onKeyDown={(event) => handleTabNavigation(event, index)}
              onClick={() => {
                setActiveTab(key);
                setFocusTab(key);
              }}
            >
              <Icon size={15} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </section>

      <div className="zoovio-admin-content" id={panelId} role="tabpanel" aria-labelledby={activeTabId} tabIndex={0}>
        {activeTab === 'clinics' ? (
          <AdminVetApprovalPanel adminUid={adminUid} />
        ) : activeTab === 'market' ? (
          <React.Suspense fallback={<p className="muted">Cargando administración de Zoovio Market…</p>}>
            <AdminMarketPanel getIdToken={getIdToken} />
          </React.Suspense>
        ) : (
          <>
            <AdminPilotConsole
              adminUid={adminUid}
              adminEmail={adminEmail}
              section={activeTab}
            />
            {activeTab === 'metrics' ? <AdminAiCoreSummaryCard /> : null}
          </>
        )}
      </div>
    </div>
  );
};
