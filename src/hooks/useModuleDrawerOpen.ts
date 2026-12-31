import { useEffect, useState, useSyncExternalStore } from 'react';

const DOCKED_MEDIA = '(min-width: 1100px)';
const isDocked = () => window.matchMedia(DOCKED_MEDIA).matches;
function subscribe(callback: () => void) {
  const media = window.matchMedia(DOCKED_MEDIA);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}

/** The visible desktop dock does not count as intent to open a modal menu on mobile. */
export function useModuleDrawerOpen() {
  const docked = useSyncExternalStore(subscribe, isDocked, () => false);
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => { if (docked) setMobileOpen(false); }, [docked]);
  return { mobileOpen, setMobileOpen, docked, expanded: docked || mobileOpen };
}
