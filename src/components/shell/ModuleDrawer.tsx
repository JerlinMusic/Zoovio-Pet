import React, { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AvatarInitial } from '../AvatarInitial';
import {
  Activity,
  Apple, Bell, ChevronRight, PanelLeftClose, PanelLeftOpen, PawPrint, HeartPulse, Syringe, FolderOpen, Users, FlaskConical, BedDouble, Scissors, ClipboardCheck, ChartNoAxesColumn,
  BookOpen,
  CalendarClock,
  Compass,
  FileText,
  Headphones,
  IdCard,
  LayoutDashboard,
  ListChecks,
  MessageSquare,
  MessageSquareWarning,
  Package,
  Pill,
  Receipt,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Stethoscope,
  Store,
  Truck,
  X,
} from 'lucide-react';
import type { ZoovioModuleDefinition, ZoovioModuleId } from '../../modules/registry';
import {
  ZOOVIO_PET_NAV_GROUPS,
  ZOOVIO_STORE_NAV_GROUPS,
  ZOOVIO_VET_NAV_GROUPS,
  type ExpedienteViewMode,
  type OwnerWorkspaceTab,
  type ZoovioPetSectionId,
  type ZoovioStoreSectionId,
  type ZoovioVetSectionId,
} from '../../lib/workspaceNavigation';
import type { PortalMode } from '../../types/zoovioPet';

const sectionIcons = {
  resumen: LayoutDashboard, mascotas: PawPrint, expediente: FileText, prevencion: Syringe,
  tratamientos: Pill, nutricion: Apple, peso_bienestar: HeartPulse, calendario: CalendarClock,
  reservas_chat: MessageSquare, extraviada: Bell, pasaporte: IdCard, documentos_seguros: FolderOpen,
  dashboard: LayoutDashboard, pacientes: PawPrint, agenda: CalendarClock, triaje: Activity,
  consultas: Stethoscope, historia: FileText, diagnosticos: HeartPulse, vacunacion: Syringe,
  prescripciones: Pill, laboratorio: FlaskConical, imagenologia: FileText, hospitalizacion: BedDouble,
  cirugias: Scissors, odontograma: ClipboardCheck, consentimientos: ShieldCheck, seguimientos: ListChecks, mensajes: MessageSquare,
  equipo_sedes: Users, reportes_auditoria: ChartNoAxesColumn,
  tienda: Store, catalogo: Package, servicios: Scissors, pedidos: ClipboardCheck,
  logistica: Truck, ventas: ChartNoAxesColumn, market: ShoppingBag, facturas: Receipt,
} satisfies Record<ZoovioPetSectionId | ZoovioVetSectionId | ZoovioStoreSectionId, typeof Activity>;

// Fallback if a browser skips transitionend; normal exit uses the actual CSS transition.
const DRAWER_EXIT_FALLBACK_MS = 450;

const normalizeDrawerQuery = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim();

function readDrawerPreference() {
  try { return window.localStorage.getItem('zoovio.navigation.compact') === 'true'; }
  catch { return false; }
}

interface ModuleDrawerProps {
  open: boolean;
  petBotOpen?: boolean;
  onClose: () => void;
  authorizedModules: ZoovioModuleDefinition[];
  activeModuleId: ZoovioModuleId;
  portalMode: PortalMode;
  ownerTab: OwnerWorkspaceTab;
  ownerConnectView?: "reservas" | "catalogo";
  expedienteViewMode: ExpedienteViewMode;
  activeZoovioPetSection?: ZoovioPetSectionId;
  onSelectZoovioPetSection?: (section: ZoovioPetSectionId) => void;
  activeZoovioVetSection?: ZoovioVetSectionId;
  onSelectZoovioVetSection?: (section: ZoovioVetSectionId) => void;
  activeZoovioStoreSection?: ZoovioStoreSectionId;
  onSelectZoovioStoreSection?: (section: ZoovioStoreSectionId) => void;
  unreadChatCount: number;
  onNavigateOwnerView: (target: OwnerWorkspaceTab | 'timeline' | 'records' | 'catalogo') => void;
  onSelectModule: (moduleId: ZoovioModuleId) => void;
  onOpenHelpCenter?: () => void;
  onOpenFeedbackModal?: () => void;
  onOpenSetupWizard?: () => void;
  onStartGuidedTour?: () => void;
  userDisplayName?: string;
  userRoleLabel?: string;
}

export const ModuleDrawer: React.FC<ModuleDrawerProps> = ({
  open,
  petBotOpen = false,
  onClose,
  authorizedModules,
  activeModuleId,
  portalMode,
  ownerTab,
  ownerConnectView = "reservas",
  expedienteViewMode,
  activeZoovioPetSection,
  onSelectZoovioPetSection,
  activeZoovioVetSection,
  onSelectZoovioVetSection,
  activeZoovioStoreSection,
  onSelectZoovioStoreSection,
  unreadChatCount,
  onNavigateOwnerView,
  onSelectModule,
  onOpenHelpCenter,
  onOpenFeedbackModal,
  onOpenSetupWizard,
  onStartGuidedTour,
  userDisplayName,
  userRoleLabel,
}) => {
  const [drawerQuery, setDrawerQuery] = useState('');
  const [compactPreference, setCompactPreference] = useState(readDrawerPreference);
  const [animateDock, setAnimateDock] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const toggleGroup = (key: string, expanded: boolean) => setCollapsedGroups(prev => ({...prev, [key]: expanded}));
  useEffect(() => { setCollapsedGroups({}); }, [activeModuleId, activeZoovioPetSection, activeZoovioVetSection, activeZoovioStoreSection]);
  useEffect(() => {
    try { window.localStorage.setItem('zoovio.navigation.compact', String(compactPreference)); } catch { /* optional preference */ }
  }, [compactPreference]);
  const [desktop, setDesktop] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 1100px)').matches);
  useEffect(() => {
    const media = window.matchMedia('(min-width: 1100px)');
    const update = () => setDesktop(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const compact = desktop && compactPreference;
  const mobileOpen = open && !desktop;
  const [mobilePresent, setMobilePresent] = useState(mobileOpen);
  const [mobileVisible, setMobileVisible] = useState(false);
  const mobileOpenRef = useRef(mobileOpen);
  const deferredQuery = useDeferredValue(normalizeDrawerQuery(drawerQuery));
  const drawerRef = useRef<HTMLElement | null>(null);
  const filterInputRef = useRef<HTMLInputElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);

  const finishMobileExit = () => {
    setMobilePresent(false);
    setDrawerQuery('');
  };

  useLayoutEffect(() => {
    mobileOpenRef.current = mobileOpen;
    if (desktop) {
      setMobileVisible(false);
      setMobilePresent(false);
      return;
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!mobileOpen) {
      setMobileVisible(false);
      if (reduced) {
        finishMobileExit();
        return;
      }
      const timer = window.setTimeout(finishMobileExit, DRAWER_EXIT_FALLBACK_MS);
      return () => window.clearTimeout(timer);
    }
    setMobilePresent(true);
    if (reduced) {
      setMobileVisible(true);
      return;
    }
    // Paint the off-canvas position before starting the opening transition.
    let entered = 0;
    const frame = window.requestAnimationFrame(() => {
      entered = window.requestAnimationFrame(() => setMobileVisible(true));
    });
    return () => {
      window.cancelAnimationFrame(frame);
      window.cancelAnimationFrame(entered);
    };
  }, [desktop, mobileOpen]);

  useEffect(() => {
    if (!mobileOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.requestAnimationFrame(() => {
      filterInputRef.current?.focus({ preventScroll: true });
    });

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeRef.current();
        return;
      }
      if (e.key === 'Tab' && drawerRef.current) {
        const focusable = Array.from(
          drawerRef.current.querySelectorAll<HTMLElement>(
            'button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])'
          )
        ).filter(element => element.getClientRects().length > 0 && !element.closest('[hidden], [inert]'));
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && (document.activeElement === first || !drawerRef.current.contains(document.activeElement))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (document.activeElement === last || !drawerRef.current.contains(document.activeElement))) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKey);
    return () => {
      window.cancelAnimationFrame(focusTimer);
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = prevOverflow;
      const previousFocus = previousFocusRef.current;
      window.requestAnimationFrame(() => {
        if (mobileOpenRef.current) return;
        const active = document.activeElement;
        if (active && active !== document.body && active !== document.documentElement &&
          !drawerRef.current?.contains(active)) return;
        if (previousFocus && document.contains(previousFocus) && !drawerRef.current?.contains(previousFocus)) {
          previousFocus.focus({ preventScroll: true });
        } else {
          document.getElementById('toggleModuleDrawerBtn')?.focus({ preventScroll: true });
        }
      });
    };
  }, [mobileOpen]);

  const matchesFilter = useMemo(
    () => (text: string) => {
      if (!deferredQuery) return true;
      const normalized = normalizeDrawerQuery(text);
      return deferredQuery.split(/\s+/).every(token => normalized.includes(token));
    },
    [deferredQuery]
  );

  if (!desktop && !mobileOpen && !mobilePresent) return null;

  const hasModule = (id: ZoovioModuleId) => authorizedModules.some((m) => m.id === id);

  const showConnectLinksTogether = compact || !!deferredQuery || activeModuleId === 'zoovio_connect';
  const filteredPetGroups = ZOOVIO_PET_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) =>
      matchesFilter(`${group.label} ${item.label} ${item.shortLabel} ${item.description}`) &&
      !(portalMode === 'owner' && hasModule('zoovio_connect') && showConnectLinksTogether &&
        ((item.id === 'reservas_chat' && matchesFilter('Zoovio Connect Atención Reservas mapa chat veterinaria')) ||
         (item.id === 'tratamientos' && matchesFilter('Zoovio Connect Atención Tratamientos dosis'))))
    ),
  })).filter((g) => g.items.length > 0);

  const filteredVetGroups = ZOOVIO_VET_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) =>
      matchesFilter(`${group.label} ${item.shortLabel} ${item.description}`) &&
      !((compact || !!deferredQuery) && ((item.id === 'historia' && hasModule('zoovio_health') && matchesFilter('Zoovio Health Salud HCE historia clínica y signos vitales')) || (item.id === 'seguimientos' && hasModule('zoovio_connect') && matchesFilter('Zoovio Connect Atención Seguimiento y chat fichas directa tutores'))))
    ),
  })).filter((g) => g.items.length > 0);

  const filteredStoreGroups = ZOOVIO_STORE_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) =>
      matchesFilter(`${group.label} ${item.label} ${item.shortLabel} ${item.description}`)
    ),
  })).filter((g) => g.items.length > 0);

  // Keep every authorized route searchable, but reveal only the current workspace by default.
  const showOwnerSections = portalMode === 'owner' && (compact || !!deferredQuery || activeModuleId === 'zoovio_pet');
  const showVetSections = portalMode === 'vet' && (compact || !!deferredQuery || activeModuleId === 'zoovio_vet');
  const showStoreSections = portalMode === 'store' && Boolean(onSelectZoovioStoreSection) && (compact || !!deferredQuery || activeModuleId === 'zoovio_tiendas');
  const groupExpanded = (key: string, current: boolean) => compact || !!deferredQuery || (collapsedGroups[key] === undefined ? current : !collapsedGroups[key]);

  const showHealthGroup =
    hasModule('zoovio_health') &&
    (portalMode === 'vet' ? matchesFilter('Zoovio Health Salud HCE historia clínica y signos vitales') :
      (matchesFilter('Zoovio Health Salud Expediente documentos') || matchesFilter('Zoovio Health Salud Historial salud peso')));

  const showConnectReservas = portalMode === 'owner' && matchesFilter('Zoovio Connect Atención Reservas mapa chat veterinaria');
  const showConnectCatalog = portalMode === 'owner' && matchesFilter('Zoovio Connect Atención Catálogo de servicios clínica veterinaria');
  const showConnectTratamientos = portalMode === 'owner' && matchesFilter('Zoovio Connect Atención Tratamientos dosis');
  const showVetConnect = portalMode === 'vet' && matchesFilter('Zoovio Connect Atención Seguimiento y chat fichas directa tutores');
  const showConnectGroup =
    hasModule('zoovio_connect') && (showConnectReservas || showConnectCatalog || showConnectTratamientos || showVetConnect);

  const showTiendasGroup =
    hasModule('zoovio_tiendas') && matchesFilter('Zoovio Market Tiendas Comida Ropa Juguetes Accesorios Peluquería Guardería Paseos');

  const showPetBotGroup =
    hasModule('petbot_ia') && matchesFilter('PetBot IA Asistente Abrir PetBot');

  const showAdminGroup =
    hasModule('zoovio_admin') && matchesFilter('Zoovio Admin Gobierno Validación veterinarias');

  const matchingModules = authorizedModules.filter(mod => matchesFilter(`${mod.name} ${mod.shortLabel} ${mod.tagline}`));
  const hasAnyMatches = matchingModules.length > 0 ||
    (portalMode === 'owner' && hasModule('zoovio_pet') && (!onSelectZoovioPetSection || filteredPetGroups.length > 0)) ||
    (portalMode === 'store' && showStoreSections && filteredStoreGroups.length > 0) ||
    showHealthGroup ||
    showConnectGroup ||
    showTiendasGroup ||
    showPetBotGroup ||
    (portalMode === 'vet' && hasModule('zoovio_vet') && (!onSelectZoovioVetSection || filteredVetGroups.length > 0)) ||
    showAdminGroup;

  return (
    <div className={desktop ? `module-drawer-docked${compact ? ' is-compact' : ''}` : `module-drawer-backdrop${mobileOpen && mobileVisible ? ' is-open' : ''}`}
      data-drawer-motion={desktop && animateDock ? "true" : undefined} role="presentation" inert={!desktop && !mobileOpen} onClick={mobileOpen ? onClose : undefined}>
      <aside
        ref={drawerRef}
        id="zoovioModuleDrawer"
        className="module-drawer"
        role={desktop ? "navigation" : "dialog"}
        aria-modal={desktop ? undefined : true}
        aria-label="Navegación modular de Zoovio Pet"
        onTransitionEnd={event => {
          if (!desktop && !mobileOpen && event.target === event.currentTarget && event.propertyName === 'transform') {
            finishMobileExit();
          }
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="module-drawer-head">
          <div className="zoovio-brand-lockup">
            <img
              src="/assets/zoovio-isotipo-transparent.png"
              alt="Isotipo oficial de Zoovio Pet"
              className="zoovio-brand-logo module-drawer-logo"
              referrerPolicy="no-referrer"
            />
            <span className="zoovio-brand module-drawer-brand">
              <span className="zoovio-brand-pet">Zoovio </span>
              <span className="zoovio-brand-pass">Pet</span>
            </span>
          </div>
          <button
            type="button"
            className="header-icon-btn module-drawer-close" hidden={desktop}
            aria-label="Cerrar menú lateral"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {desktop ? (
          <div className="module-drawer-mode">
            <button type="button" className="module-drawer-mode-btn" aria-label={compact ? 'Expandir menú lateral' : 'Compactar menú lateral'} title={compact ? 'Expandir menú lateral' : 'Compactar menú lateral'} aria-pressed={compact} onClick={() => { setAnimateDock(true); setDrawerQuery(''); setCompactPreference(v => !v); }}>
              {compact ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
              {!compact && <span>Compactar menú</span>}
            </button>
          </div>
        ) : null}
        <div className="module-drawer-search-wrap" hidden={compact}>
          <div className="module-drawer-search-box">
            <Search size={15} className="module-drawer-search-icon" aria-hidden="true" />
            <input
              ref={filterInputRef}
              id="moduleDrawerSearchInput"
              type="search"
              className="module-drawer-search-input"
              placeholder="Ir a módulo o sección…"
              aria-label="Filtrar secciones en el menú lateral"
              value={drawerQuery}
              onChange={(e) => setDrawerQuery(e.target.value)}
            />
            {drawerQuery ? (
              <button
                type="button"
                className="module-drawer-search-clear"
                aria-label="Limpiar filtro del menú"
                onClick={() => {
                  setDrawerQuery('');
                  filterInputRef.current?.focus();
                }}
              >
                <X size={14} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        <div className="module-drawer-body">
          {!compact && (!deferredQuery || matchingModules.length > 0) && (
            <section className="module-drawer-group zds-module-overview" aria-label="Tus módulos disponibles">
              <p className="module-drawer-group-title">Tus módulos</p>
              <div className="zds-module-grid">
                {(deferredQuery ? matchingModules : authorizedModules).map(mod => {
                  const Icon = {
                    zoovio_pet: PawPrint,
                    zoovio_health: HeartPulse,
                    zoovio_connect: MessageSquare,
                    zoovio_tiendas: ShoppingBag,
                    petbot_ia: Sparkles,
                    zoovio_vet: Stethoscope,
                    zoovio_admin: ShieldCheck,
                  }[mod.id];
                  const active = mod.id === 'petbot_ia' ? petBotOpen : mod.id === activeModuleId;
                  return (
                    <button key={mod.id} type="button" className={`module-drawer-link zds-module-tile${active ? ' is-active' : ''}`}
                      aria-current={active ? 'true' : undefined} aria-label={mod.name}
                      title={mod.tagline} onClick={() => { onSelectModule(mod.id); if (!desktop) onClose(); }}>
                      <Icon size={18} strokeWidth={active ? 2.2 : 1.8} aria-hidden="true" />
                      <span><strong>{mod.id === 'zoovio_tiendas' ? 'Zoovio Market' : mod.shortLabel}</strong><small>{({
                        zoovio_pet: 'Mis mascotas',
                        zoovio_health: 'Historial de salud',
                        zoovio_connect: portalMode === 'owner' ? 'Citas y reservas' : 'Seguimiento y chat',
                        zoovio_tiendas: 'Comida, ropa y servicios',
                        petbot_ia: 'Asistente',
                        zoovio_vet: 'Atención clínica',
                        zoovio_admin: 'Gestión de plataforma',
                      })[mod.id]}</small></span>
                      {mod.id === 'zoovio_connect' && activeModuleId !== 'zoovio_connect' && unreadChatCount > 0 && <span className="module-drawer-badge tabular-nums" aria-label={`${unreadChatCount} mensajes sin leer`}>{unreadChatCount}</span>}
                    </button>
                  );
                })}
              </div>
            </section>
          )}
          {!hasAnyMatches ? (
            <div className="module-drawer-empty">
              <p className="muted">Sin secciones que coincidan con “{drawerQuery.trim()}”.</p>
              <button
                type="button"
                className="pp-btn alt"
                onClick={() => {
                  setDrawerQuery('');
                  filterInputRef.current?.focus();
                }}
              >
                Mostrar todo el menú
              </button>
            </div>
          ) : null}

          {showOwnerSections && hasModule('zoovio_pet') && (!onSelectZoovioPetSection || filteredPetGroups.length > 0) ? (
            <div className="module-drawer-group">
              <p className="module-drawer-group-title">Zoovio Pet · Propietario</p>
              {onSelectZoovioPetSection ? (
                filteredPetGroups.map((group) => {
                  const expanded = groupExpanded('owner:' + group.id, group.items.some(item => item.id === activeZoovioPetSection));
                  const panelId = `drawer-owner-${group.id}`;
                  return (
                  <div key={group.id} className="module-drawer-subgroup">
                    <button type="button" className="module-drawer-subgroup-toggle" aria-expanded={expanded} aria-controls={panelId} disabled={!!deferredQuery} onClick={() => toggleGroup('owner:' + group.id, expanded)}>
                      {group.label} <ChevronRight className="zvi-drawer-chevron" size={14} aria-hidden="true" />
                    </button>
                    <div className="zvi-drawer-panel" id={panelId} data-expanded={expanded} inert={!expanded} aria-hidden={!expanded}>
                    <div className="zvi-drawer-panel-inner">
                    {group.items.map((item) => {
                      const SectionIcon = sectionIcons[item.id];
                      const isActive = portalMode === 'owner' && activeZoovioPetSection === item.id;
                      return (
                        <button
                          key={item.id}
                          title={item.label}
                          aria-label={item.label}
                          type="button"
                          aria-current={isActive ? 'page' : undefined}
                          className={`module-drawer-link ${isActive ? 'is-active' : ''}`}
                          onClick={() => {
                            onSelectZoovioPetSection(item.id);
                            if (!desktop) onClose();
                          }}
                        >
                          <SectionIcon size={17} aria-hidden="true" /><span>{item.label}</span>
                        </button>
                      );
                    })}
                    </div></div>
                  </div>
                  );
                })
              ) : (
                <>
                  <button
                    type="button"
                    aria-current={
                      activeModuleId === 'zoovio_pet' && ownerTab === 'inicio' && portalMode === 'owner'
                        ? 'page'
                        : undefined
                    }
                    className={`module-drawer-link ${
                      activeModuleId === 'zoovio_pet' && ownerTab === 'inicio' && portalMode === 'owner'
                        ? 'is-active'
                        : ''
                    }`}
                    onClick={() => {
                      onNavigateOwnerView('inicio');
                      if (!desktop) onClose();
                    }}
                  >
                    <LayoutDashboard size={16} aria-hidden="true" />
                    <span>Perfil activo y mascotas</span>
                  </button>
                  <button
                    type="button"
                    aria-current={
                      ownerTab === 'pasaporte' && portalMode === 'owner' ? 'page' : undefined
                    }
                    className={`module-drawer-link ${
                      ownerTab === 'pasaporte' && portalMode === 'owner' ? 'is-active' : ''
                    }`}
                    onClick={() => {
                      onNavigateOwnerView('pasaporte');
                      if (!desktop) onClose();
                    }}
                  >
                    <IdCard size={16} aria-hidden="true" />
                    <span>Identificación QR</span>
                  </button>
                </>
              )}
            </div>
          ) : null}

          {showHealthGroup && (compact || !!deferredQuery || activeModuleId === 'zoovio_health') ? (
            <div className="module-drawer-group">
              <p className="module-drawer-group-title">Zoovio Health · Salud</p>
              {portalMode === 'vet' ? (
                <button type="button" className={`module-drawer-link${activeModuleId === 'zoovio_health' ? ' is-active' : ''}`} aria-current={activeModuleId === 'zoovio_health' ? 'page' : undefined} onClick={() => {
                  onSelectModule('zoovio_health'); if (!desktop) onClose();
                }}><FileText size={16} aria-hidden="true" /><span>Historia clínica y signos vitales</span></button>
              ) : <>
              <button
                type="button"
                aria-current={
                  activeModuleId === 'zoovio_health' && expedienteViewMode === 'records'
                    ? 'page'
                    : undefined
                }
                className={`module-drawer-link ${
                  activeModuleId === 'zoovio_health' && expedienteViewMode === 'records'
                    ? 'is-active'
                    : ''
                }`}
                onClick={() => {
                  onNavigateOwnerView('records');
                  if (!desktop) onClose();
                }}
              >
                <FileText size={16} aria-hidden="true" />
                <span>Expediente y documentos</span>
              </button>
              <button
                type="button"
                aria-current={
                  activeModuleId === 'zoovio_health' && expedienteViewMode === 'timeline'
                    ? 'page'
                    : undefined
                }
                className={`module-drawer-link ${
                  activeModuleId === 'zoovio_health' && expedienteViewMode === 'timeline'
                    ? 'is-active'
                    : ''
                }`}
                onClick={() => {
                  onNavigateOwnerView('timeline');
                  if (!desktop) onClose();
                }}
              >
                <Activity size={16} aria-hidden="true" />
                <span>Historial de salud y peso</span>
              </button>
              </>}
            </div>
          ) : null}

          {showConnectGroup && (compact || !!deferredQuery || activeModuleId === 'zoovio_connect') ? (
            <div className="module-drawer-group">
              <p className="module-drawer-group-title">Zoovio Connect · Atención</p>
              {showVetConnect ? (
                <button type="button" className={`module-drawer-link${activeModuleId === 'zoovio_connect' ? ' is-active' : ''}`} aria-current={activeModuleId === 'zoovio_connect' ? 'page' : undefined} onClick={() => {
                  onSelectModule('zoovio_connect'); if (!desktop) onClose();
                }}><MessageSquare size={16} aria-hidden="true" /><span>Seguimiento y chat</span></button>
              ) : null}
              {showConnectReservas ? (
                <button
                  type="button"
                  aria-current={(ownerTab === 'reservas' || ownerTab === 'chat') && portalMode === 'owner' && ownerConnectView === "reservas" ? 'page' : undefined}
                  className={`module-drawer-link ${
                    (ownerTab === 'reservas' || ownerTab === 'chat') && portalMode === 'owner' && ownerConnectView === "reservas" ? 'is-active' : ''
                  }`}
                  onClick={() => {
                    onNavigateOwnerView('reservas');
                    if (!desktop) onClose();
                  }}
                >
                  <CalendarClock size={16} aria-hidden="true" />
                  <span>Reservas y chat</span>
                  {unreadChatCount > 0 ? (
                    <span className="module-drawer-badge tabular-nums">{unreadChatCount}</span>
                  ) : null}
                </button>
              ) : null}
              {showConnectCatalog ? (
                <button
                  type="button"
                  aria-current={portalMode === 'owner' && ownerTab === 'reservas' && ownerConnectView === 'catalogo' ? 'page' : undefined}
                  className={`module-drawer-link ${portalMode === 'owner' && ownerTab === 'reservas' && ownerConnectView === 'catalogo' ? 'is-active' : ''}`}
                  onClick={() => {
                    onNavigateOwnerView('catalogo');
                    if (!desktop) onClose();
                  }}
                >
                  <BookOpen size={16} aria-hidden="true" />
                  <span>Catálogo de servicios</span>
                </button>
              ) : null}
              {showConnectTratamientos ? (
                <button
                  type="button"
                  aria-current={
                    ownerTab === 'tratamientos' && portalMode === 'owner' ? 'page' : undefined
                  }
                  className={`module-drawer-link ${
                    ownerTab === 'tratamientos' && portalMode === 'owner' ? 'is-active' : ''
                  }`}
                  onClick={() => {
                    onNavigateOwnerView('tratamientos');
                    if (!desktop) onClose();
                  }}
                >
                  <Pill size={16} aria-hidden="true" />
                  <span>Tratamientos y dosis</span>
                </button>
              ) : null}
            </div>
          ) : null}

          {showStoreSections && onSelectZoovioStoreSection && filteredStoreGroups.length > 0 ? (
            <div className="module-drawer-group">
              <p className="module-drawer-group-title">Zoovio Market · Tienda</p>
              {filteredStoreGroups.map((group) => {
                const expanded = groupExpanded('store:' + group.id, group.items.some(item => item.id === activeZoovioStoreSection));
                const panelId = `drawer-store-${group.id}`;
                return (
                  <div key={group.id} className="module-drawer-subgroup">
                    <button
                      type="button"
                      className="module-drawer-subgroup-toggle"
                      aria-expanded={expanded}
                      aria-controls={panelId}
                      disabled={!!deferredQuery}
                      onClick={() => toggleGroup('store:' + group.id, expanded)}
                    >
                      {group.label} <ChevronRight className="zvi-drawer-chevron" size={14} aria-hidden="true" />
                    </button>
                    <div className="zvi-drawer-panel" id={panelId} data-expanded={expanded} inert={!expanded} aria-hidden={!expanded}>
                      <div className="zvi-drawer-panel-inner">
                        {group.items.map((item) => {
                          const SectionIcon = sectionIcons[item.id];
                          const isActive = portalMode === 'store' && activeZoovioStoreSection === item.id;
                          return (
                            <button
                              key={item.id}
                              title={item.label}
                              aria-label={item.label}
                              type="button"
                              aria-current={isActive ? 'page' : undefined}
                              className={`module-drawer-link ${isActive ? 'is-active' : ''}`}
                              onClick={() => {
                                onSelectZoovioStoreSection(item.id);
                                if (!desktop) onClose();
                              }}
                            >
                              <SectionIcon size={17} aria-hidden="true" /><span>{item.shortLabel}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : showTiendasGroup && (compact || !!deferredQuery) ? (
            <div className="module-drawer-group">
              <p className="module-drawer-group-title">Zoovio Market · Productos</p>
              <button
                type="button"
                className={`module-drawer-link${activeModuleId === 'zoovio_tiendas' ? ' is-active' : ''}`}
                aria-current={activeModuleId === 'zoovio_tiendas' ? 'page' : undefined}
                onClick={() => {
                  onSelectModule('zoovio_tiendas');
                  if (!desktop) onClose();
                }}
              >
                <ShoppingBag size={17} aria-hidden="true" />
                <span>Zoovio Market</span>
              </button>
            </div>
          ) : null}

          {showPetBotGroup && (compact || !!deferredQuery) ? (
            <div className="module-drawer-group">
              <p className="module-drawer-group-title">PetBot IA · Asistente</p>
              <button
                type="button"
                className={`module-drawer-link${petBotOpen ? ' is-active' : ''}`}
                aria-current={petBotOpen ? 'true' : undefined}
                onClick={() => {
                  onSelectModule('petbot_ia');
                  if (!desktop) onClose();
                }}
              >
                <Sparkles size={16} aria-hidden="true" />
                <span>Abrir PetBot IA</span>
              </button>
            </div>
          ) : null}

          {showVetSections && hasModule('zoovio_vet') && (!onSelectZoovioVetSection || filteredVetGroups.length > 0) ? (
            <div className="module-drawer-group">
              <p className="module-drawer-group-title">Zoovio Vet · Clínica</p>
              {onSelectZoovioVetSection ? (
                filteredVetGroups.map((group) => {
                  const expanded = groupExpanded('vet:' + group.id, group.items.some(item => item.id === activeZoovioVetSection));
                  const panelId = `drawer-vet-${group.id}`;
                  return (
                  <div key={group.id} className="module-drawer-subgroup">
                    <button type="button" className="module-drawer-subgroup-toggle" aria-expanded={expanded} aria-controls={panelId} disabled={!!deferredQuery} onClick={() => toggleGroup('vet:' + group.id, expanded)}>
                      {group.label} <ChevronRight className="zvi-drawer-chevron" size={14} aria-hidden="true" />
                    </button>
                    <div className="zvi-drawer-panel" id={panelId} data-expanded={expanded} inert={!expanded} aria-hidden={!expanded}>
                    <div className="zvi-drawer-panel-inner">
                    {group.items.map((item) => {
                      const SectionIcon = sectionIcons[item.id];
                      const isActive = portalMode === 'vet' && activeZoovioVetSection === item.id;
                      return (
                        <button
                          key={item.id}
                          title={item.shortLabel}
                          aria-label={item.shortLabel}
                          type="button"
                          aria-current={isActive ? 'page' : undefined}
                          className={`module-drawer-link ${isActive ? 'is-active' : ''}`}
                          onClick={() => {
                            onSelectZoovioVetSection(item.id);
                            if (!desktop) onClose();
                          }}
                        >
                          <SectionIcon size={17} aria-hidden="true" /><span>{item.shortLabel}</span>
                        </button>
                      );
                    })}
                    </div></div>
                  </div>
                  );
                })
              ) : (
                <button
                  type="button"
                  aria-current={activeModuleId === 'zoovio_vet' ? 'page' : undefined}
                  className={`module-drawer-link ${activeModuleId === 'zoovio_vet' ? 'is-active' : ''}`}
                  onClick={() => {
                    onSelectModule('zoovio_vet');
                    if (!desktop) onClose();
                  }}
                >
                  <Stethoscope size={16} aria-hidden="true" />
                  <span>Panel clínico y agenda</span>
                </button>
              )}
            </div>
          ) : null}

          {showAdminGroup && (compact || !!deferredQuery) ? (
            <div className="module-drawer-group">
              <p className="module-drawer-group-title">Zoovio Admin · Gobierno</p>
              <button
                type="button"
                aria-current={activeModuleId === 'zoovio_admin' ? 'page' : undefined}
                className={`module-drawer-link ${activeModuleId === 'zoovio_admin' ? 'is-active' : ''}`}
                onClick={() => {
                  onSelectModule('zoovio_admin');
                  if (!desktop) onClose();
                }}
              >
                <ShieldCheck size={16} aria-hidden="true" />
                <span>Validación de veterinarias</span>
              </button>
            </div>
          ) : null}

          {(onStartGuidedTour || onOpenFeedbackModal) ? (
            <div className="module-drawer-group">
              <p className="module-drawer-group-title">Piloto y Soporte</p>
              {onStartGuidedTour ? (
                <button
                  type="button"
                  className="module-drawer-link"
                  onClick={() => {
                    if (!desktop) onClose();
                    onStartGuidedTour();
                  }}
                >
                  <Compass size={16} aria-hidden="true" />
                  <span>Recorrido guiado</span>
                </button>
              ) : null}
              {onOpenFeedbackModal ? (
                <button
                  type="button"
                  className="module-drawer-link"
                  onClick={() => {
                    if (!desktop) onClose();
                    onOpenFeedbackModal();
                  }}
                >
                  <MessageSquareWarning size={16} aria-hidden="true" />
                  <span>Reportar error o feedback</span>
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
        {!compact && (userDisplayName || userRoleLabel || onOpenSetupWizard || onOpenHelpCenter) ? (
          <div className="module-drawer-profile-card" aria-label="Perfil y soporte rápido">
            {(userDisplayName || userRoleLabel) ? (
              <div className="module-drawer-profile-top">
                <span className="module-drawer-profile-avatar" aria-hidden="true">
                  <AvatarInitial name={userDisplayName || 'Zoovio'} />
                </span>
                <div className="module-drawer-profile-copy">
                  <strong>{userDisplayName || 'Mi cuenta'}</strong>
                  <small>{userRoleLabel || (portalMode === 'vet' ? 'Veterinaria' : portalMode === 'store' ? 'Tienda · Zoovio Market' : 'Propietario')}</small>
                </div>
              </div>
            ) : null}
            {(onOpenSetupWizard || onOpenHelpCenter) ? (
              <div className="module-drawer-profile-actions">
                {onOpenSetupWizard ? (
                  <button
                    type="button"
                    className="module-drawer-profile-btn"
                    onClick={() => {
                      if (!desktop) onClose();
                      onOpenSetupWizard();
                    }}
                  >
                    <Settings size={16} aria-hidden="true" />
                    <span>Configuración</span>
                  </button>
                ) : null}
                {onOpenHelpCenter ? (
                  <button
                    type="button"
                    className="module-drawer-profile-btn"
                    onClick={() => {
                      if (!desktop) onClose();
                      onOpenHelpCenter();
                    }}
                  >
                    <Headphones size={16} aria-hidden="true" />
                    <span>Ayuda y soporte</span>
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </aside>
    </div>
  );
};

