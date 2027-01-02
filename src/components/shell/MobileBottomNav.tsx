import React, { useEffect } from 'react';
import {
  CalendarClock,
  FileText,
  Home,
  LayoutGrid,
  Menu,
  MessageSquare,
  Package,
  ShoppingBag,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import type { PortalMode } from '../../types/zoovioPet';

export interface MobileBottomNavItem {
  id: string;
  label: string;
  ariaLabel?: string;
  active?: boolean;
  expanded?: boolean;
  badgeCount?: number;
  icon: 'home' | 'records' | 'agenda' | 'chat' | 'petbot' | 'market' | 'catalog' | 'orders' | 'vet' | 'more';
  onClick: () => void;
}

interface MobileBottomNavProps {
  items: MobileBottomNavItem[];
  ariaLabel?: string;
}

const ICONS = {
  home: Home,
  records: FileText,
  agenda: CalendarClock,
  chat: MessageSquare,
  petbot: Sparkles,
  market: ShoppingBag,
  catalog: Package,
  orders: LayoutGrid,
  vet: Stethoscope,
  more: Menu,
};

/**
 * Barra de navegación inferior móvil (web <= 960px).
 * Agrupa accesos principales + Chat directo + PetBot IA + Más (menú lateral)
 * para liberar la pantalla de botones flotantes superpuestos.
 */
export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  items,
  ariaLabel = 'Navegación rápida móvil',
}) => {
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.zvBottomNav = 'true';
    return () => {
      delete root.dataset.zvBottomNav;
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <nav className="zv-mobile-bottom-nav" aria-label={ariaLabel}>
      {items.map((item) => {
        const Icon = ICONS[item.icon];
        const count = item.badgeCount && item.badgeCount > 0 ? item.badgeCount : 0;
        const computedAria =
          item.ariaLabel ||
          (count > 0
            ? `${item.label}, ${count} ${count === 1 ? 'mensaje sin leer' : 'mensajes sin leer'}`
            : item.label);
        return (
          <button
            key={item.id}
            type="button"
            className={`zv-mobile-bottom-nav-btn${item.active ? ' is-active' : ''}${
              item.icon === 'petbot' ? ' is-petbot' : ''
            }`}
            aria-label={computedAria}
            aria-current={item.active && item.expanded === undefined ? 'page' : undefined}
            aria-expanded={item.expanded}
            onClick={item.onClick}
          >
            <span className="zv-mobile-bottom-nav-icon" aria-hidden="true">
              <Icon size={21} strokeWidth={item.active ? 2.25 : 1.85} />
              {count > 0 ? (
                <span className="zv-mobile-bottom-nav-badge tabular-nums">
                  {count > 99 ? '99+' : count}
                </span>
              ) : null}
            </span>
            <span className="zv-mobile-bottom-nav-label">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
};

export function buildMobileBottomNavItems(params: {
  portalMode: PortalMode;
  tiendasOpen: boolean;
  adminConsoleOpen: boolean;
  activeOwnerSection?: string;
  activeVetSection?: string;
  drawerOpen: boolean;
  chatOpen?: boolean;
  petBotOpen?: boolean;
  showPetBot?: boolean;
  showDirectChat?: boolean;
  unreadChatCount?: number;
  onSelectOwnerSection: (section: 'resumen' | 'expediente' | 'reservas_chat' | 'adopciones') => void;
  onSelectVetSection: (section: 'dashboard' | 'agenda' | 'mensajes') => void;
  onOpenMarket: () => void;
  onToggleChat?: () => void;
  onTogglePetBot?: () => void;
  onToggleDrawer: () => void;
}): MobileBottomNavItem[] {
  const {
    portalMode,
    tiendasOpen,
    adminConsoleOpen,
    activeOwnerSection,
    activeVetSection,
    drawerOpen,
    chatOpen = false,
    petBotOpen = false,
    showPetBot = false,
    showDirectChat = false,
    unreadChatCount = 0,
    onSelectOwnerSection,
    onSelectVetSection,
    onOpenMarket,
    onToggleChat,
    onTogglePetBot,
    onToggleDrawer,
  } = params;

  const moreItem: MobileBottomNavItem = {
    id: 'more',
    label: 'Más',
    ariaLabel: drawerOpen ? 'Cerrar menú lateral' : 'Abrir menú lateral con todas las secciones',
    expanded: drawerOpen,
    active: drawerOpen,
    icon: 'more',
    onClick: onToggleDrawer,
  };

  const petBotItem: MobileBottomNavItem | null =
    showPetBot && onTogglePetBot
      ? {
          id: 'petbot',
          label: 'PetBot',
          ariaLabel: petBotOpen ? 'Minimizar PetBot IA' : 'Abrir PetBot IA',
          expanded: petBotOpen,
          active: petBotOpen,
          icon: 'petbot',
          onClick: onTogglePetBot,
        }
      : null;

  if (adminConsoleOpen) {
    return [
      {
        id: 'admin-home',
        label: 'Panel',
        active: !drawerOpen && !petBotOpen,
        icon: 'vet',
        onClick: onToggleDrawer,
      },
      ...(petBotItem ? [petBotItem] : []),
      moreItem,
    ];
  }

  if (tiendasOpen || portalMode === 'store') {
    return [
      {
        id: 'market',
        label: 'Market',
        active: !drawerOpen && !petBotOpen && !chatOpen,
        icon: 'market',
        onClick: onOpenMarket,
      },
      ...(showDirectChat && onToggleChat
        ? [
            {
              id: 'chat',
              label: 'Chat',
              ariaLabel: chatOpen ? 'Minimizar chat directo' : 'Abrir chat directo',
              expanded: chatOpen,
              active: chatOpen,
              badgeCount: unreadChatCount,
              icon: 'chat' as const,
              onClick: onToggleChat,
            },
          ]
        : [
            {
              id: 'inicio',
              label: 'Inicio',
              active: false,
              icon: 'home' as const,
              onClick: () => onSelectOwnerSection('resumen'),
            },
          ]),
      ...(petBotItem ? [petBotItem] : []),
      moreItem,
    ];
  }

  if (portalMode === 'vet') {
    return [
      {
        id: 'vet-dashboard',
        label: 'Resumen',
        active: !petBotOpen && !chatOpen && activeVetSection === 'dashboard',
        icon: 'home',
        onClick: () => onSelectVetSection('dashboard'),
      },
      {
        id: 'vet-agenda',
        label: 'Agenda',
        active: !petBotOpen && !chatOpen && activeVetSection === 'agenda',
        icon: 'agenda',
        onClick: () => onSelectVetSection('agenda'),
      },
      {
        id: 'vet-mensajes',
        label: 'Mensajes',
        active: chatOpen || (!petBotOpen && activeVetSection === 'mensajes'),
        badgeCount: unreadChatCount,
        icon: 'chat',
        onClick: () => {
          if (onToggleChat && showDirectChat) {
            onToggleChat();
          } else {
            onSelectVetSection('mensajes');
          }
        },
      },
      ...(petBotItem ? [petBotItem] : []),
      moreItem,
    ];
  }

  // Default: owner portal
  const items: MobileBottomNavItem[] = [
    {
      id: 'owner-inicio',
      label: 'Inicio',
      active: !petBotOpen && !chatOpen && activeOwnerSection === 'resumen',
      icon: 'home',
      onClick: () => onSelectOwnerSection('resumen'),
    },
    {
      id: 'owner-expediente',
      label: 'Expediente',
      active: !petBotOpen && !chatOpen && activeOwnerSection === 'expediente',
      icon: 'records',
      onClick: () => onSelectOwnerSection('expediente'),
    },
    {
      id: 'owner-chat',
      label: 'Chat',
      ariaLabel: chatOpen ? 'Minimizar chat con veterinaria' : 'Abrir chat con veterinaria',
      expanded: showDirectChat && onToggleChat ? chatOpen : undefined,
      active: chatOpen || (!petBotOpen && activeOwnerSection === 'reservas_chat'),
      badgeCount: unreadChatCount,
      icon: 'chat',
      onClick: () => {
        if (showDirectChat && onToggleChat) {
          onToggleChat();
        } else {
          onSelectOwnerSection('reservas_chat');
        }
      },
    },
  ];

  if (petBotItem) {
    items.push(petBotItem);
  } else {
    items.push({
      id: 'owner-market',
      label: 'Market',
      active: !petBotOpen && !chatOpen && tiendasOpen,
      icon: 'market',
      onClick: onOpenMarket,
    });
  }

  items.push(moreItem);
  return items;
}
