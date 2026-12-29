import { useEffect, useState } from 'react';

const STORAGE_KEY = 'zoovio.navigation.compact';

/** Persist the user's desktop navigation density without making storage a dependency. */
export function useCompactNavigation(): [boolean, React.Dispatch<React.SetStateAction<boolean>>] {
  const [compact, setCompact] = useState(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(compact));
    } catch {
      // Navigation preference is optional when storage is unavailable.
    }
  }, [compact]);

  return [compact, setCompact];
}
