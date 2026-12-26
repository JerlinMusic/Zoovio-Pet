export type WorkspaceMemoryScope = 'owner' | 'vet' | 'store' | 'admin';

export interface WorkspaceMemorySnapshot {
  favorites: string[];
  recents: string[];
}

const MAX_FAVORITES = 12;
const MAX_RECENTS = 6;
const STORAGE_PREFIX = 'zoovio.workspace.memory.v1.';

function getStorageKey(scope: WorkspaceMemoryScope): string {
  return `${STORAGE_PREFIX}${scope}`;
}

function sanitizeIds(raw: unknown, limit: number): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || trimmed.length > 180 || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= limit) break;
  }
  return out;
}

export function readWorkspaceMemory(scope: WorkspaceMemoryScope): WorkspaceMemorySnapshot {
  if (typeof window === 'undefined') return { favorites: [], recents: [] };
  try {
    const raw = window.localStorage.getItem(getStorageKey(scope));
    if (!raw) return { favorites: [], recents: [] };
    const parsed = JSON.parse(raw) as Partial<WorkspaceMemorySnapshot>;
    return {
      favorites: sanitizeIds(parsed.favorites, MAX_FAVORITES),
      recents: sanitizeIds(parsed.recents, MAX_RECENTS),
    };
  } catch {
    return { favorites: [], recents: [] };
  }
}

function writeWorkspaceMemory(scope: WorkspaceMemoryScope, snapshot: WorkspaceMemorySnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getStorageKey(scope), JSON.stringify(snapshot));
  } catch {
    // Privacy-first local preference: ignore quota/blocked storage errors gracefully.
  }
}

export function toggleFavoriteId(
  snapshot: WorkspaceMemorySnapshot,
  id: string
): WorkspaceMemorySnapshot {
  const clean = id.trim();
  if (!clean) return snapshot;
  const exists = snapshot.favorites.includes(clean);
  const favorites = exists
    ? snapshot.favorites.filter((item) => item !== clean)
    : [clean, ...snapshot.favorites].slice(0, MAX_FAVORITES);
  return { ...snapshot, favorites };
}

export function pushRecentId(
  snapshot: WorkspaceMemorySnapshot,
  id: string
): WorkspaceMemorySnapshot {
  const clean = id.trim();
  if (!clean) return snapshot;
  const recents = [clean, ...snapshot.recents.filter((item) => item !== clean)].slice(0, MAX_RECENTS);
  return { ...snapshot, recents };
}

export function saveToggleFavorite(
  scope: WorkspaceMemoryScope,
  id: string
): WorkspaceMemorySnapshot {
  const next = toggleFavoriteId(readWorkspaceMemory(scope), id);
  writeWorkspaceMemory(scope, next);
  return next;
}

export function savePushRecent(
  scope: WorkspaceMemoryScope,
  id: string
): WorkspaceMemorySnapshot {
  const next = pushRecentId(readWorkspaceMemory(scope), id);
  writeWorkspaceMemory(scope, next);
  return next;
}
