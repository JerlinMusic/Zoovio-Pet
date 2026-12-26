import type { AccountType } from '../types/zoovioPet';

const STORAGE_KEY = 'zoovio-public-registration-intent-v1';
type PublicRole = Extract<AccountType, 'owner' | 'vet' | 'store'>;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function rememberPublicRegistrationRole(email: string, role: PublicRole): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
      email: normalizeEmail(email),
      role,
    }));
  } catch {
    // Storage can be unavailable in private browsing; the login profile remains the fallback.
  }
}

export function readPublicRegistrationRole(email: string, fallback: AccountType): AccountType {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const value = JSON.parse(raw) as { email?: unknown; role?: unknown };
    if (!['owner', 'vet', 'store'].includes(String(value.role))) {
      window.sessionStorage.removeItem(STORAGE_KEY);
      return fallback;
    }
    const intendedEmail = typeof value.email === 'string' ? normalizeEmail(value.email) : '';
    if (intendedEmail && intendedEmail !== normalizeEmail(email)) {
      window.sessionStorage.removeItem(STORAGE_KEY);
      return fallback;
    }
    return value.role as PublicRole;
  } catch {
    window.sessionStorage.removeItem(STORAGE_KEY);
    return fallback;
  }
}

export function clearPublicRegistrationRole(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore inaccessible session storage.
  }
}
