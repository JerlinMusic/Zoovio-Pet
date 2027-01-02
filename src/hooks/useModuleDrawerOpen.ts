import { useEffect, useState, useSyncExternalStore } from 'react';

const DOCKED_MEDIA = '(min-width: 1100px)';
const COMPACT_STORAGE_KEY = 'zoovio.navigation.compact';
const isDocked = () => typeof window !== 'undefined' && window.matchMedia(DOCKED_MEDIA).matches;
const readCompactPreference = () => {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(COMPACT_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
};
function subscribe(callback: () => void) {
  const media = window.matchMedia(DOCKED_MEDIA);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}

/** The visible desktop dock does not count as intent to open a modal menu on mobile. */
export function useModuleDrawerOpen() {
  const docked = useSyncExternalStore(subscribe, isDocked, () => false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [compact, setCompact] = useState(readCompactPreference);
  useEffect(() => {
    if (docked) setMobileOpen(false);
  }, [docked]);
  useEffect(() => {
    try {
      window.localStorage.setItem(COMPACT_STORAGE_KEY, String(compact));
    } catch {
      /* optional navigation preference */
    }
  }, [compact]);
  const toggleDrawer = () => {
    if (docked) {
      setCompact((prev) => {
        const next = !prev;
        try {
          window.localStorage.setItem(COMPACT_STORAGE_KEY, String(next));
        } catch {
          /* optional navigation preference */
        }
        return next;
      });
    } else {
      setMobileOpen((prev) => !prev);
    }
  };
  return { mobileOpen, setMobileOpen, docked, expanded: docked || mobileOpen, compact, setCompact, toggleDrawer };
}
