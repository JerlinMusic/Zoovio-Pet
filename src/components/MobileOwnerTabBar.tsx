import { CalendarDays, Home, PawPrint, ShoppingBag, Sparkles } from 'lucide-react';
import { MOBILE_OWNER_TABS, type MobileOwnerTabId } from '../lib/mobileOwnerShell';

const TAB_ICONS: Record<MobileOwnerTabId, typeof Home> = {
  inicio: Home,
  mascotas: PawPrint,
  citas: CalendarDays,
  market: ShoppingBag,
  petbot: Sparkles,
};

/**
 * Navegación inferior de la app móvil solo-propietarios.
 * Cinco destinos, sin saturación, estética Apple minimalista.
 * Solo se monta dentro del shell nativo (Capacitor); en web no aparece.
 */
export function MobileOwnerTabBar({
  activeTab,
  onSelect,
}: {
  activeTab: MobileOwnerTabId;
  onSelect: (tab: MobileOwnerTabId) => void;
}) {
  return (
    <nav className="zoovio-mobile-tabbar" aria-label="Navegación principal de Zoovio Pet">
      {MOBILE_OWNER_TABS.map((tab) => {
        const Icon = TAB_ICONS[tab.id];
        return (
          <button
            key={tab.id}
            type="button"
            aria-current={activeTab === tab.id ? 'page' : undefined}
            onClick={() => onSelect(tab.id)}
          >
            <Icon size={22} aria-hidden="true" />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
