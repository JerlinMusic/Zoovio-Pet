import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';

const STORAGE_KEY = 'zoovio.navigation.compact';

/** Persist the user's desktop navigation density without making storage a dependency. */
export function useCompactNavigation(): [boolean, Dispatch<SetStateAction<boolean>>] {
  const [compact, setCompactState] = useState(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const compactRef = useRef(compact);

  useEffect(() => {
    compactRef.current = compact;
    try {
      window.localStorage.setItem(STORAGE_KEY, String(compact));
    } catch {
      // Navigation preference is optional when storage is unavailable.
    }
  }, [compact]);

  const setCompact = useCallback<Dispatch<SetStateAction<boolean>>>((next) => {
    const resolved = typeof next === 'function' ? next(compactRef.current) : next;
    // Persist synchronously before React commits so an immediate reload is safe.
    compactRef.current = resolved;
    try {
      window.localStorage.setItem(STORAGE_KEY, String(resolved));
    } catch {
      // Navigation preference is optional when storage is unavailable.
    }
    setCompactState(resolved);
  }, []);

  return [compact, setCompact];
}
