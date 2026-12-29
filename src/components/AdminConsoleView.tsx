import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { BarChart3, FileCheck2, Lock, ShieldCheck, ShoppingBag, UserCheck, UserCog, Users } from 'lucide-react';
import { AdminVetApprovalPanel } from './AdminVetApprovalPanel';
import { AdminStoreApprovalPanel } from './AdminStoreApprovalPanel';
import { AdminOwnerApprovalPanel } from './AdminOwnerApprovalPanel';
import { AdminTeamPanel } from './AdminTeamPanel';
import { AdminPilotConsole } from './pilot/AdminPilotConsole';
import { AdminAiCoreSummaryCard } from './AdminAiCoreSummaryCard';
import { AdminAuditHistoryPanel } from './AdminAuditHistoryPanel';
import { AdminGlobalOverview } from './AdminGlobalOverview';
import {
  ADMIN_ROLE_LABELS,
  FULL_ADMIN_PERMISSIONS,
  hasAdminPermission,
  type AdminPermissionKey,
  type AdminPermissions,
  type AdminTeamRole,
} from '../lib/adminTeam';
import './admin-console-polish.css';

const AdminMarketPanel = React.lazy(() =>
  import('./zoovioMarket/AdminMarketPanel').then((m) => ({ default: m.AdminMarketPanel }))
);

export type AdminConsoleSectionId = 'clinics' | 'owners' | 'participants' | 'metrics' | 'legal' | 'market' | 'team';

interface AdminConsoleViewProps {
  adminUid: string;
  adminEmail: string;
  adminRole?: AdminTeamRole;
  adminPermissions?: AdminPermissions;
  activeSection?: AdminConsoleSectionId;
  onSelectSection?: (section: AdminConsoleSectionId) => void;
  getIdToken?: () => Promise<string | undefined | null>;
}

const ADMIN_TABS: ReadonlyArray<{
  key: 'clinics' | 'owners' | 'participants' | 'metrics' | 'legal' | 'market' | 'team';
  id: string;
  label: string;
  permission: AdminPermissionKey;
  Icon: React.ComponentType<{ size?: number; 'aria-hidden'?: boolean }>;
}> = [
  { key: 'clinics', id: 'adminTabClinicsBtn', label: 'Clínicas y tiendas', permission: 'approvals', Icon: ShieldCheck },
  { key: 'owners', id: 'adminTabOwnersBtn', label: 'Propietarios', permission: 'approvals', Icon: UserCheck },
  { key: 'participants', id: 'adminTabParticipantsBtn', label: 'Participantes', permission: 'participants', Icon: Users },
  { key: 'market', id: 'adminTabMarketBtn', label: 'Zoovio Market', permission: 'market', Icon: ShoppingBag },
  { key: 'metrics', id: 'adminTabMetricsBtn', label: 'Métricas y feedback', permission: 'metrics', Icon: BarChart3 },
  { key: 'legal', id: 'adminTabLegalBtn', label: 'Textos legales y consentimientos', permission: 'legal', Icon: FileCheck2 },
  { key: 'team', id: 'adminTabTeamBtn', label: 'Equipo Zoovio Pet y permisos', permission: 'team', Icon: UserCog },
];

type AdminTab = (typeof ADMIN_TABS)[number]['key'];

export const AdminConsoleView: React.FC<AdminConsoleViewProps> = ({
  adminUid,
  adminEmail,
  adminRole = 'super_admin',
  adminPermissions = FULL_ADMIN_PERMISSIONS,
  activeSection,
  onSelectSection,
  getIdToken,
}) => {
  const visibleTabs = useMemo(
    () => ADMIN_TABS.filter((tab) => hasAdminPermission(adminPermissions, tab.permission)),
    [adminPermissions]
  );

  const [activeTab, setActiveTab] = useState<AdminTab>(() =>
    activeSection && visibleTabs.some((tab) => tab.key === activeSection)
      ? activeSection
      : visibleTabs[0]?.key ?? 'clinics'
  );
  const [focusTab, setFocusTab] = useState<AdminTab>(() => visibleTabs[0]?.key ?? 'clinics');
  const tabButtonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const panelId = useId();

  useEffect(() => {
    if (activeSection && visibleTabs.some((tab) => tab.key === activeSection)) {
      if (activeTab !== activeSection) {
        setActiveTab(activeSection);
        setFocusTab(activeSection);
      }
      return;
    }
    if (visibleTabs.length > 0 && !visibleTabs.some((t) => t.key === activeTab)) {
      const fallback = visibleTabs[0].key;
      setActiveTab(fallback);
      setFocusTab(fallback);
      onSelectSection?.(fallback);
    }
  }, [activeSection, visibleTabs, activeTab, onSelectSection]);

  const activeTabId = visibleTabs.find(({ key }) => key === activeTab)?.id;
  const canManageTeam = hasAdminPermission(adminPermissions, 'team');

  const handleTabNavigation = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = visibleTabs.length - 1;
    if (last < 0) return;
    let nextIndex: number;
    switch (event.key) {
      case 'ArrowRight': nextIndex = index === last ? 0 : index + 1; break;
      case 'ArrowLeft': nextIndex = index === 0 ? last : index - 1; break;
      case 'Home': nextIndex = 0; break;
      case 'End': nextIndex = last; break;
      default: return;
    }
    event.preventDefault();
    setFocusTab(visibleTabs[nextIndex].key);
    tabButtonRefs.current[nextIndex]?.focus();
  };

  return (
    <div className="zoovio-admin-console">
      <section className="card zoovio-admin-hero" aria-labelledby="zoovioAdminTitle">
        <div className="zoovio-admin-intro">
          <div className="zoovio-admin-copy">
            <span className="active-pet-kicker zoovio-admin-kicker">
              Módulo Zoovio Admin · {ADMIN_ROLE_LABELS[adminRole]}
            </span>
            <h1 id="zoovioAdminTitle" className="zoovio-admin-heading">
              <ShieldCheck size={22} aria-hidden="true" />
              <span>Gobierno, validación clínica y gestión de la plataforma</span>
            </h1>
            <p className="muted zoovio-admin-description">
              Sesión administrativa verificada (<bdi className="zoovio-admin-email">{adminEmail}</bdi>).
              Cada aprobación de clínica, tienda o propietario, gestión de equipo y publicación legal queda auditada en Firestore Rules.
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
          {visibleTabs.map(({ key, id, label, Icon }, index) => (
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
                onSelectSection?.(key);
              }}
            >
              <Icon size={15} aria-hidden={true} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </section>

      {visibleTabs.length > 0 ? (
        <AdminGlobalOverview
          adminPermissions={adminPermissions}
          onNavigate={(section) => {
            if (!visibleTabs.some((tab) => tab.key === section)) return;
            setActiveTab(section);
            setFocusTab(section);
            onSelectSection?.(section);
          }}
        />
      ) : null}

      <div className="zoovio-admin-content" id={panelId} role="tabpanel" aria-labelledby={activeTabId} tabIndex={0}>
        {activeTab === 'clinics' && hasAdminPermission(adminPermissions, 'approvals') ? (
          <div className="zoovio-admin-approvals-stack">
            <AdminVetApprovalPanel adminUid={adminUid} />
            <AdminStoreApprovalPanel getIdToken={getIdToken} />
          </div>
        ) : activeTab === 'owners' && hasAdminPermission(adminPermissions, 'approvals') ? (
          <AdminOwnerApprovalPanel adminUid={adminUid} />
        ) : activeTab === 'market' && hasAdminPermission(adminPermissions, 'market') ? (
          <React.Suspense fallback={<p className="muted">Cargando administración de Zoovio Market…</p>}>
            <AdminMarketPanel getIdToken={getIdToken} />
          </React.Suspense>
        ) : activeTab === 'team' && canManageTeam ? (
          <AdminTeamPanel adminUid={adminUid} adminEmail={adminEmail} />
        ) : visibleTabs.length === 0 ? (
          <section className="card">
            <p className="muted">Tu cuenta administrativa no tiene módulos habilitados actualmente.</p>
          </section>
        ) : (activeTab === 'participants' || activeTab === 'metrics' || activeTab === 'legal') ? (
          <>
            <AdminPilotConsole
              adminUid={adminUid}
              adminEmail={adminEmail}
              section={activeTab}
            />
            {activeTab === 'metrics' ? (
              <>
                <AdminAiCoreSummaryCard />
                <AdminAuditHistoryPanel adminPermissions={adminPermissions} />
              </>
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  );
};
