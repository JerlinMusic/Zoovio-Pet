import { useEffect, useState, useSyncExternalStore, type SetStateAction } from 'react';

const DOCKED_MEDIA = '(min-width: 1100px)';
const DESKTOP_DRAWER_STORAGE_KEY = 'zoovio.navigation.docked-open';
const isDocked = () => window.matchMedia(DOCKED_MEDIA).matches;

function subscribe(callback: () => void) {
  const media = window.matchMedia(DOCKED_MEDIA);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}

function readDesktopDrawerOpen(): boolean {
  try {
    const stored = window.localStorage.getItem(DESKTOP_DRAWER_STORAGE_KEY);
    return stored === null ? true : stored === 'true';
  } catch {
    return true;
  }
}

/**
 * The single header hamburger controls both presentations:
 * - desktop: show/hide the docked left navigation;
 * - mobile: open/close the navigation as an accessible modal drawer.
 */
export function useModuleDrawerOpen() {
  const docked = useSyncExternalStore(subscribe, isDocked, () => false);
  const [desktopOpen, setDesktopOpen] = useState(readDesktopDrawerOpen);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (docked) setMobileOpen(false);
  }, [docked]);

  useEffect(() => {
    if (!docked) return;
    try {
      window.localStorage.setItem(DESKTOP_DRAWER_STORAGE_KEY, String(desktopOpen));
    } catch {
      // Persisting this visual preference is optional.
    }
  }, [docked, desktopOpen]);

  const open = docked ? desktopOpen : mobileOpen;
  const setOpen = (next: SetStateAction<boolean>) => {
    if (docked) {
      setDesktopOpen(current => typeof next === 'function' ? next(current) : next);
    } else {
      setMobileOpen(current => typeof next === 'function' ? next(current) : next);
    }
  };

  return { open, setOpen, expanded: open };
}
