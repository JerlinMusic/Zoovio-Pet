export type VisualDensity = 'comfortable' | 'compact';

export interface ZoovioVisualPreferences {
  density: VisualDensity;
  focusMode: boolean;
}

const STORAGE_KEY = 'zoovio.visual.prefs.v1';

export const DEFAULT_VISUAL_PREFERENCES: ZoovioVisualPreferences = {
  density: 'comfortable',
  focusMode: false,
};

export function normalizeVisualPreferences(raw: unknown): ZoovioVisualPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_VISUAL_PREFERENCES };
  }
  const obj = raw as Partial<ZoovioVisualPreferences>;
  return {
    density: obj.density === 'compact' ? 'compact' : 'comfortable',
    focusMode: obj.focusMode === true,
  };
}

export function readVisualPreferences(): ZoovioVisualPreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_VISUAL_PREFERENCES };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_VISUAL_PREFERENCES };
    return normalizeVisualPreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_VISUAL_PREFERENCES };
  }
}

export function writeVisualPreferences(prefs: ZoovioVisualPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeVisualPreferences(prefs)));
  } catch {
    // Device-only preference; ignore storage errors gracefully.
  }
}

export function applyVisualPreferencesToDocument(prefs: ZoovioVisualPreferences): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.zvDensity = prefs.density === 'compact' ? 'compact' : 'comfortable';
  root.dataset.zvFocus = prefs.focusMode ? 'on' : 'off';
}

export function formatContextualGreeting(
  displayName: string,
  hour: number,
  portalMode: 'owner' | 'vet' | 'store'
): string {
  const safeHour = Number.isFinite(hour) ? ((Math.floor(hour) % 24) + 24) % 24 : 12;
  const salut =
    safeHour < 12 ? 'Buenos días' : safeHour < 19 ? 'Buenas tardes' : 'Buenas noches';
  const firstToken = (displayName || '').trim().split(/\s+/)[0] || '';
  const hasUsableName = firstToken.length > 0 && !firstToken.includes('@') && firstToken.toLowerCase() !== 'mi';
  const prefix = hasUsableName ? `${salut}, ${firstToken}` : salut;
  if (portalMode === 'vet') return `${prefix} · Jornada clínica`;
  if (portalMode === 'store') return `${prefix} · Gestión comercial`;
  return `${prefix} · Cuidado de tus mascotas`;
}
