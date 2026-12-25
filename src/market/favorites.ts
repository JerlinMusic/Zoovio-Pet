const FAVORITES_PREFIX = 'zoovio:market-live-favorites:v1:';

export function marketFavoritesKey(uid: string | undefined): string {
  return `${FAVORITES_PREFIX}${uid || 'anon'}`;
}

export function readMarketFavorites(uid: string | undefined): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(marketFavoritesKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string' && item.length > 0 && item.length <= 128).slice(0, 200);
  } catch {
    return [];
  }
}

export function writeMarketFavorites(uid: string | undefined, productIds: readonly string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(marketFavoritesKey(uid), JSON.stringify([...new Set(productIds)].slice(0, 200)));
  } catch {
    // Ignore quota or private-mode storage failures.
  }
}

export function toggleMarketFavorite(uid: string | undefined, productId: string): string[] {
  const current = readMarketFavorites(uid);
  const next = current.includes(productId) ? current.filter((id) => id !== productId) : [...current, productId];
  writeMarketFavorites(uid, next);
  return next;
}
