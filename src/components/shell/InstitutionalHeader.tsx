import { AvatarInitial } from '../AvatarInitial';
import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  ChevronDown,
  CloudOff,
  Focus,
  LogOut,
  Menu,
  Moon,
  PawPrint,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Stethoscope,
  Store,
  Sun,
  UserCheck,
} from 'lucide-react';
import {
  applyVisualPreferencesToDocument,
  formatContextualGreeting,
  readVisualPreferences,
  writeVisualPreferences,
  type ZoovioVisualPreferences,
} from '../../lib/visualPreferences';
import type { ZoovioModuleDefinition, ZoovioModuleId } from '../../modules/registry';
import type { PortalMode } from '../../types/zoovioPet';

interface InstitutionalHeaderProps {
  authorizedModules: ZoovioModuleDefinition[];
  activeModuleId: ZoovioModuleId;
  onSelectModule: (moduleId: ZoovioModuleId) => void;
  onToggleDrawer: () => void;
  drawerOpen: boolean;
  onOpenContextualSearch?: () => void;
  contextualSearchLabel?: string;
  isOnline: boolean;
  syncOutboxCount: number;
  showAlerts: boolean;
  unreadAlertsCount: number;
  activeConditionAlertsCount: number;
  onOpenAlerts: () => void;
  canSwitchPortals: boolean;
  canAccessOwnerWorkspace: boolean;
  canAccessVetWorkspace?: boolean;
  canAccessStoreWorkspace?: boolean;
  portalMode: PortalMode;
  onSwitchPortal: (mode: PortalMode) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  userDisplayName: string;
  userSecondaryLabel: string;
  userRoleLabel: string;
  isAdminUser: boolean;
  activePetName?: string;
  activePetSpeciesLabel?: string;
  onOpenActivePet?: () => void;
  onSignOut: () => void;
  signOutLabel?: string;
  onOpenHelpCenter?: () => void;
  onOpenFeedbackModal?: () => void;
  onOpenSetupWizard?: () => void;
  onStartGuidedTour?: () => void;
}

const InstitutionalHeaderBase: React.FC<InstitutionalHeaderProps> = ({
  onToggleDrawer,
  drawerOpen,
  onOpenContextualSearch,
  contextualSearchLabel = 'Buscar en el módulo',
  isOnline,
  syncOutboxCount,
  showAlerts,
  unreadAlertsCount,
  activeConditionAlertsCount,
  onOpenAlerts,
  canSwitchPortals,
  canAccessOwnerWorkspace,
  canAccessVetWorkspace = false,
  canAccessStoreWorkspace = false,
  portalMode,
  onSwitchPortal,
  theme,
  onToggleTheme,
  userDisplayName,
  userSecondaryLabel,
  userRoleLabel,
  isAdminUser,
  activePetName,
  activePetSpeciesLabel,
  onOpenActivePet,
  onSignOut,
  signOutLabel = 'Cerrar sesión',
  onOpenHelpCenter,
  onOpenFeedbackModal,
  onOpenSetupWizard,
  onStartGuidedTour,
}) => {
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [visualPrefs, setVisualPrefs] = useState<ZoovioVisualPreferences>(() => readVisualPreferences());
  const menuWrapRef = useRef<HTMLDivElement | null>(null);
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    applyVisualPreferencesToDocument(visualPrefs);
    writeVisualPreferences(visualPrefs);
  }, [visualPrefs]);

  const toggleDensity = () => {
    setVisualPrefs((prev) => ({
      ...prev,
      density: prev.density === 'compact' ? 'comfortable' : 'compact',
    }));
  };

  const toggleFocusMode = () => {
    setVisualPrefs((prev) => ({
      ...prev,
      focusMode: !prev.focusMode,
    }));
  };

  useEffect(() => {
    if (!onOpenContextualSearch) return;
    const handleGlobalShortcut = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k' || e.shiftKey || e.altKey) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      const blockingModal = Array.from(document.querySelectorAll<HTMLElement>(
        'dialog[open], [role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]'
      )).some(el => !el.closest('[hidden], [inert], [aria-hidden="true"]') &&
        el.getClientRects().length > 0 && getComputedStyle(el).visibility === 'visible');
      if (blockingModal) {
        return;
      }
      e.preventDefault();
      onOpenContextualSearch();
    };
    document.addEventListener('keydown', handleGlobalShortcut);
    return () => document.removeEventListener('keydown', handleGlobalShortcut);
  }, [onOpenContextualSearch]);

  useEffect(() => {
    if (!userMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setUserMenuOpen(false);
        window.requestAnimationFrame(() => menuTriggerRef.current?.focus());
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
        const items = Array.from(
          dropdownRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') || []
        );
        if (items.length === 0) return;
        e.preventDefault();
        const activeIdx = items.indexOf(document.activeElement as HTMLButtonElement);
        if (e.key === 'Home') {
          items[0].focus();
        } else if (e.key === 'End') {
          items[items.length - 1].focus();
        } else if (e.key === 'ArrowDown') {
          items[(activeIdx + 1) % items.length].focus();
        } else {
          items[activeIdx <= 0 ? items.length - 1 : activeIdx - 1].focus();
        }
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [userMenuOpen]);

  const alertBadgeCount = unreadAlertsCount > 0 ? unreadAlertsCount : activeConditionAlertsCount;

  // Persistent context indicator: current role in plain language plus the
  // active pet when there is one. Vet/store portals without a pet show only
  // the role; the owner portal states explicitly that no pet is active.
  const trimmedActivePetName = activePetName?.trim() || undefined;
  const trimmedActivePetSpecies = activePetSpeciesLabel?.trim() || undefined;
  const contextRoleLabel = isAdminUser
    ? 'Administrador'
    : portalMode === 'vet'
      ? 'Clínica veterinaria'
      : portalMode === 'store'
        ? 'Tienda · Market'
        : 'Propietario';
  const contextPetLabel = trimmedActivePetName
    ? trimmedActivePetSpecies
      ? `${trimmedActivePetName} · ${trimmedActivePetSpecies}`
      : trimmedActivePetName
    : portalMode === 'owner'
      ? 'Sin mascota activa'
      : undefined;
  const contextIndicatorTitle = contextPetLabel
    ? `${contextRoleLabel} · ${contextPetLabel}`
    : contextRoleLabel;
  const ContextIcon = trimmedActivePetName || portalMode === 'owner'
    ? PawPrint
    : isAdminUser
      ? ShieldCheck
      : portalMode === 'vet'
        ? Stethoscope
        : Store;
  const contextIndicatorContent = (
    <>
      <ContextIcon size={14} strokeWidth={2} aria-hidden="true" />
      <span className="header-active-context-role" aria-hidden="true">
        {contextRoleLabel}
      </span>
      {contextPetLabel ? (
        <>
          <span className="header-active-context-sep" aria-hidden="true">·</span>
          <span
            className={`header-active-context-pet${trimmedActivePetName ? '' : ' is-empty'}`}
            aria-hidden="true"
          >
            {trimmedActivePetName || contextPetLabel}
          </span>
          {trimmedActivePetName && trimmedActivePetSpecies ? (
            <span className="header-active-context-species" aria-hidden="true">
              · {trimmedActivePetSpecies}
            </span>
          ) : null}
        </>
      ) : null}
    </>
  );
  const contextIndicatorClassName = `header-active-context${trimmedActivePetName ? ' has-pet' : ''}`;

  return (
    <header className="zoovio-header institutional-header">
      <div className="institutional-header-inner">
        {/* Left: Drawer trigger + Official Brand Lockup */}
        <div className="institutional-header-left">
          <button
            type="button"
            id="toggleModuleDrawerBtn"
            className="header-icon-btn header-square-btn"
            aria-label={drawerOpen ? 'Cerrar menú de módulos' : 'Abrir menú de módulos'}
            aria-expanded={drawerOpen}
            aria-controls="zoovioModuleDrawer"
            onClick={onToggleDrawer}
          >
            <Menu size={17} strokeWidth={1.9} aria-hidden="true" />
          </button>

          <div className="zoovio-brand-lockup">
            <img
              src="/assets/zoovio-isotipo-transparent.png"
              alt="Isotipo oficial de Zoovio Pet"
              className="zoovio-brand-logo"
              referrerPolicy="no-referrer"
            />
            <span className="zoovio-brand">
              <span className="zoovio-brand-pet">Zoovio </span>
              <span className="zoovio-brand-pass">Pet</span>
            </span>
          </div>
        </div>

        {/* Persistent role + active-pet context, next to the brand */}
        {onOpenActivePet && trimmedActivePetName ? (
          <button
            type="button"
            id="activeContextIndicator"
            className={contextIndicatorClassName}
            title={contextIndicatorTitle}
            aria-label={`Abrir mascota activa: ${contextPetLabel}. Rol actual: ${contextRoleLabel}`}
            onClick={onOpenActivePet}
          >
            {contextIndicatorContent}
          </button>
        ) : (
          <span
            id="activeContextIndicator"
            className={contextIndicatorClassName}
            role="status"
            title={contextIndicatorTitle}
            aria-label={`Rol actual: ${contextIndicatorTitle}`}
          >
            {contextIndicatorContent}
          </span>
        )}

        {/* Right: Contextual Search, Offline Status, Notification Center, User Menu */}
        <div className="header-actions institutional-header-right">
          {!isOnline ? (
            <span
              className="header-offline-pill"
              role="status"
              title="Trabajando sin conexión con caché local"
            >
              <CloudOff size={14} aria-hidden="true" />
              <span>Sin conexión{syncOutboxCount > 0 ? ` (${syncOutboxCount})` : ''}</span>
            </span>
          ) : null}

          {onOpenContextualSearch ? (
            <button
              type="button"
              id="headerContextualSearchBtn"
              className="header-icon-btn header-square-btn header-search-trigger"
              title={`${contextualSearchLabel} (Ctrl+K)`}
              aria-label={contextualSearchLabel}
              onClick={onOpenContextualSearch}
            >
              <Search size={17} strokeWidth={1.9} aria-hidden="true" />
            </button>
          ) : null}

          {showAlerts ? (
            <button
              type="button"
              id="openPushAlertsBtn"
              className="header-alerts-btn header-square-btn"
              title={
                alertBadgeCount > 0
                  ? `Centro de notificaciones (${alertBadgeCount} sin leer)`
                  : 'Centro de notificaciones'
              }
              aria-label={
                alertBadgeCount > 0
                  ? `Centro de notificaciones (${alertBadgeCount} sin leer)`
                  : 'Centro de notificaciones'
              }
              onClick={onOpenAlerts}
            >
              <Bell size={17} strokeWidth={1.9} aria-hidden="true" />
              {alertBadgeCount > 0 ? (
                <span className="header-alerts-badge tabular-nums" aria-hidden="true">
                  {alertBadgeCount > 99 ? '99+' : alertBadgeCount}
                </span>
              ) : null}
            </button>
          ) : null}

          <button
            type="button"
            id="themeToggleBtn"
            className="header-icon-btn header-square-btn"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            aria-pressed={theme === 'dark'}
            title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
          >
            {theme === 'dark' ? (
              <Sun size={17} strokeWidth={1.9} aria-hidden="true" />
            ) : (
              <Moon size={17} strokeWidth={1.9} aria-hidden="true" />
            )}
          </button>

          {/* User Menu */}
          <div ref={menuWrapRef} className="header-user-menu-wrap">
            <button
              ref={menuTriggerRef}
              type="button"
              id="headerUserMenuBtn"
              aria-label="Menú de cuenta"
              className="header-user-menu-btn"
              aria-haspopup="menu"
              aria-expanded={userMenuOpen}
              onClick={() => setUserMenuOpen((prev) => !prev)}
            >
              <span className="header-user-avatar" aria-hidden="true">
                <AvatarInitial name={userDisplayName || userSecondaryLabel} />
              </span>
              <span className="header-user-name">{userDisplayName || 'Mi cuenta'}</span>
              <ChevronDown size={14} aria-hidden="true" />
            </button>

            {userMenuOpen ? (
              <div
                ref={dropdownRef}
                className="header-user-dropdown"
                role="menu"
                aria-label="Menú de cuenta"
              >
                <div className="header-user-dropdown-meta">
                  <small className="zv-menu-greeting">
                    {formatContextualGreeting(userDisplayName || userSecondaryLabel, new Date().getHours(), portalMode)}
                  </small>
                  <strong>{userDisplayName || 'Usuario Zoovio Pet'}</strong>
                  {userSecondaryLabel ? <small>{userSecondaryLabel}</small> : null}
                  <span className="header-user-role-tag">
                    {isAdminUser ? <ShieldCheck size={12} aria-hidden="true" /> : <UserCheck size={12} aria-hidden="true" />}
                    {userRoleLabel}
                  </span>
                </div>

                <div className="header-user-dropdown-section">
                  <span className="header-user-dropdown-label">Portal activo</span>
                  <div className="header-user-portal-row">
                    <button
                      type="button"
                      role="menuitemradio"
                      id="portalSwitchOwnerBtn"
                      aria-checked={portalMode === 'owner'}
                      disabled={!canAccessOwnerWorkspace}
                      title={
                        canAccessOwnerWorkspace
                          ? 'Cambiar al portal de propietarios'
                          : 'No habilitado para este perfil'
                      }
                      className={`pp-btn ${portalMode === 'owner' ? '' : 'alt'}`}
                      onClick={() => {
                        onSwitchPortal('owner');
                        setUserMenuOpen(false);
                      }}
                    >
                      Propietarios
                    </button>
                    <button
                      type="button"
                      role="menuitemradio"
                      id="portalSwitchVetBtn"
                      aria-checked={portalMode === 'vet'}
                      disabled={!canAccessVetWorkspace && !canSwitchPortals}
                      title={
                        canAccessVetWorkspace
                          ? 'Cambiar al portal veterinario'
                          : canSwitchPortals
                          ? 'Ver estado de habilitación veterinaria'
                          : 'Requiere perfil de clínica veterinaria'
                      }
                      className={`pp-btn ${portalMode === 'vet' ? '' : 'alt'}`}
                      onClick={() => {
                        onSwitchPortal('vet');
                        setUserMenuOpen(false);
                      }}
                    >
                      Veterinaria
                    </button>
                    <button
                      type="button"
                      role="menuitemradio"
                      id="portalSwitchStoreBtn"
                      aria-checked={portalMode === 'store'}
                      disabled={!canAccessStoreWorkspace}
                      title={
                        canAccessStoreWorkspace
                          ? 'Cambiar al portal de tiendas (Zoovio Market)'
                          : 'Requiere cuenta registrada como tienda'
                      }
                      className={`pp-btn ${portalMode === 'store' ? '' : 'alt'}`}
                      onClick={() => {
                        onSwitchPortal('store');
                        setUserMenuOpen(false);
                      }}
                    >
                      Tiendas
                    </button>
                  </div>
                </div>

                <div className="header-user-dropdown-actions">
                  {onStartGuidedTour ? (
                    <button
                      type="button"
                      role="menuitem"
                      id="headerStartTourBtn"
                      className="pp-btn alt header-user-dropdown-item"
                      onClick={() => {
                        setUserMenuOpen(false);
                        onStartGuidedTour();
                      }}
                    >
                      <span>Recorrido guiado</span>
                    </button>
                  ) : null}
                  {onOpenSetupWizard ? (
                    <button
                      type="button"
                      role="menuitem"
                      id="headerSetupWizardBtn"
                      className="pp-btn alt header-user-dropdown-item"
                      onClick={() => {
                        setUserMenuOpen(false);
                        onOpenSetupWizard();
                      }}
                    >
                      <span>Asistente inicial</span>
                    </button>
                  ) : null}
                  {onOpenHelpCenter ? (
                    <button
                      type="button"
                      role="menuitem"
                      id="headerHelpCenterBtn"
                      className="pp-btn alt header-user-dropdown-item"
                      onClick={() => {
                        setUserMenuOpen(false);
                        onOpenHelpCenter();
                      }}
                    >
                      <span>Centro de ayuda y FAQ</span>
                    </button>
                  ) : null}
                  {onOpenFeedbackModal ? (
                    <button
                      type="button"
                      role="menuitem"
                      id="headerFeedbackBtn"
                      className="pp-btn alt header-user-dropdown-item"
                      onClick={() => {
                        setUserMenuOpen(false);
                        onOpenFeedbackModal();
                      }}
                    >
                      <span>Reportar error o feedback</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    id="headerToggleDensityBtn"
                    aria-checked={visualPrefs.density === 'compact'}
                    className={`pp-btn alt header-user-dropdown-item${visualPrefs.density === 'compact' ? ' is-pref-active' : ''}`}
                    onClick={toggleDensity}
                  >
                    <SlidersHorizontal size={15} aria-hidden="true" />
                    <span>Vista compacta: {visualPrefs.density === 'compact' ? 'Activa' : 'Cómoda'}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    id="headerToggleFocusBtn"
                    aria-checked={visualPrefs.focusMode}
                    className={`pp-btn alt header-user-dropdown-item${visualPrefs.focusMode ? ' is-pref-active' : ''}`}
                    onClick={toggleFocusMode}
                  >
                    <Focus size={15} aria-hidden="true" />
                    <span>Modo concentración: {visualPrefs.focusMode ? 'Activo' : 'Desactivado'}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="pp-btn alt header-user-dropdown-item"
                    onClick={() => {
                      onToggleTheme();
                      setUserMenuOpen(false);
                    }}
                  >
                    {theme === 'dark' ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}
                    <span>{theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    id="headerSignOutBtn"
                    className="pp-btn alt header-user-dropdown-item is-danger"
                    onClick={() => {
                      setUserMenuOpen(false);
                      onSignOut();
                    }}
                  >
                    <LogOut size={15} aria-hidden="true" />
                    <span>{signOutLabel}</span>
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
};

export const InstitutionalHeader = React.memo(InstitutionalHeaderBase);
