import React from 'react';
import {
  BarChart3,
  Bell,
  BellRing,
  Building2,
  Calendar,
  ClipboardList,
  FileText,
  LogOut,
  MessageSquare,
  PawPrint,
  Plus,
  Share2,
  Stethoscope,
} from 'lucide-react';
import type { PortalMode } from '../types/zoovioPet';
import type { OwnerSection } from './OwnerPortal';
import type { VetSection } from './VetPortal';

interface WorkspaceShellProps {
  userName: string;
  portalMode: PortalMode;
  onChangePortalMode: (mode: PortalMode) => void;
  ownerSection: OwnerSection;
  onChangeOwnerSection: (section: OwnerSection) => void;
  vetSection: VetSection;
  onChangeVetSection: (section: VetSection) => void;
  onOpenNewPet: () => void;
  onSignOut: () => void;
  pushEnabled?: boolean;
  unreadAlertsCount?: number;
  onOpenPushModal?: () => void;
  children: React.ReactNode;
}

const OWNER_NAV: { id: OwnerSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'historial', label: 'Historial', icon: ClipboardList },
  { id: 'documentos', label: 'Documentos', icon: FileText },
  { id: 'compartir', label: 'Compartir ficha', icon: Share2 },
  { id: 'citas_chat', label: 'Citas y chat', icon: MessageSquare },
];

const VET_NAV: { id: VetSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'tablero', label: 'Tablero', icon: BarChart3 },
  { id: 'agenda', label: 'Agenda', icon: Calendar },
  { id: 'fichas', label: 'Fichas', icon: FileText },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
];

export function WorkspaceShell({
  userName,
  portalMode,
  onChangePortalMode,
  ownerSection,
  onChangeOwnerSection,
  vetSection,
  onChangeVetSection,
  onOpenNewPet,
  onSignOut,
  pushEnabled = false,
  unreadAlertsCount = 0,
  onOpenPushModal,
  children,
}: WorkspaceShellProps) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Sidebar (240px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
          <span className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Zoovio Pet
          </span>
        </div>

        <div className="p-4 space-y-5 flex-1 overflow-y-auto">
          {/* Workspace Mode Switcher inside sidebar (not header) */}
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-slate-500 px-1">Perfil de uso</p>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => onChangePortalMode('owner')}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  portalMode === 'owner'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <PawPrint className="w-3.5 h-3.5" />
                Dueño
              </button>
              <button
                type="button"
                onClick={() => onChangePortalMode('vet')}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  portalMode === 'vet'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Stethoscope className="w-3.5 h-3.5" />
                Veterinaria
              </button>
            </div>
          </div>

          <nav className="space-y-1" aria-label="Navegación principal">
            {portalMode === 'owner'
              ? OWNER_NAV.map((item) => {
                  const Icon = item.icon;
                  const active = ownerSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onChangeOwnerSection(item.id)}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-teal-50 text-teal-800 font-semibold'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {item.label}
                    </button>
                  );
                })
              : VET_NAV.map((item) => {
                  const Icon = item.icon;
                  const active = vetSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onChangeVetSection(item.id)}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-teal-50 text-teal-800 font-semibold'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {item.label}
                    </button>
                  );
                })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200 space-y-2">
          <div className="px-2">
            <p className="text-xs font-medium text-slate-900 truncate">{userName}</p>
            <p className="text-xs text-slate-500">Sesión Google activa</p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Compact Top Bar (52px) + Desktop Top Bar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 h-14 lg:h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden font-display text-lg font-bold text-slate-900 whitespace-nowrap">
              Zoovio Pet
            </span>
            <span className="hidden lg:inline text-sm text-slate-500 truncate">
              {portalMode === 'owner'
                ? 'Panel de familias · Historial, documentos y citas'
                : 'Panel veterinario · Tablero, agenda, fichas y chat'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Mobile quick portal toggle */}
            <button
              type="button"
              onClick={() => onChangePortalMode(portalMode === 'owner' ? 'vet' : 'owner')}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 whitespace-nowrap"
            >
              {portalMode === 'owner' ? (
                <>
                  <Building2 className="w-3.5 h-3.5 text-teal-700" />
                  Veterinaria
                </>
              ) : (
                <>
                  <PawPrint className="w-3.5 h-3.5 text-teal-700" />
                  Dueño
                </>
              )}
            </button>

            {portalMode === 'owner' && onOpenPushModal ? (
              <button
                type="button"
                onClick={onOpenPushModal}
                aria-label="Abrir notificaciones push y suscripción FCM"
                className={`relative inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                  pushEnabled
                    ? 'border-teal-700/30 bg-teal-50 text-teal-800 hover:bg-teal-100/70'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {pushEnabled ? (
                  <BellRing className="w-4 h-4 text-teal-700" />
                ) : (
                  <Bell className="w-4 h-4 text-slate-600" />
                )}
                <span className="hidden sm:inline">Alertas</span>
                {unreadAlertsCount > 0 ? (
                  <span className="ml-0.5 px-1.5 py-0.5 rounded-md bg-teal-700 text-white text-[11px] font-semibold tabular-nums leading-none">
                    {unreadAlertsCount}
                  </span>
                ) : null}
              </button>
            ) : null}

            {portalMode === 'owner' ? (
              <button
                type="button"
                onClick={onOpenNewPet}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-teal-700 text-white text-xs sm:text-sm font-medium hover:bg-teal-800 transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">Nueva mascota</span>
                <span className="sm:hidden">Mascota</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={onSignOut}
              aria-label="Cerrar sesión"
              className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Thumb-Zone Navigation Bar (<= 15% combined viewport height) */}
      <nav
        aria-label="Navegación móvil"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200"
      >
        <div className="grid grid-cols-4 h-16 items-center">
          {portalMode === 'owner'
            ? OWNER_NAV.map((item) => {
                const Icon = item.icon;
                const active = ownerSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeOwnerSection(item.id)}
                    className={`min-h-[48px] flex flex-col items-center justify-center gap-1 px-1 transition-colors ${
                      active ? 'text-teal-700 font-semibold' : 'text-slate-500'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="text-[11px] leading-none truncate max-w-full">
                      {item.label}
                    </span>
                  </button>
                );
              })
            : VET_NAV.map((item) => {
                const Icon = item.icon;
                const active = vetSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeVetSection(item.id)}
                    className={`min-h-[48px] flex flex-col items-center justify-center gap-1 px-1 transition-colors ${
                      active ? 'text-teal-700 font-semibold' : 'text-slate-500'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="text-[11px] leading-none truncate max-w-full">
                      {item.label}
                    </span>
                  </button>
                );
              })}
        </div>
      </nav>
    </div>
  );
}
