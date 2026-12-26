import type { AccountType } from '../types/zoovioPet';

const STORAGE_KEY = 'zoovio-public-registration-intent-v1';
type PublicRole = Extract<AccountType, 'owner' | 'vet' | 'store'>;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function safelyRemoveIntent(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage being unavailable in private browsing or restricted contexts.
  }
}

/**
 * Retains only a non-sensitive onboarding preference across the email-verification
 * return trip, including when the verification link opens a second tab.
 * This value is a UX hint only; Firestore Rules remain the source of authorization.
 */
export function rememberPublicRegistrationRole(email: string, role: PublicRole): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
      email: normalizeEmail(email),
      role,
    }));
  } catch {
    // Storage can be unavailable; the selected login profile remains the fallback.
  }
}

export function readPublicRegistrationRole(email: string, fallback: AccountType): AccountType {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const value = JSON.parse(raw) as { email?: unknown; role?: unknown };
    if (!['owner', 'vet', 'store'].includes(String(value.role))) {
      safelyRemoveIntent();
      return fallback;
    }
    const intendedEmail = typeof value.email === 'string' ? normalizeEmail(value.email) : '';
    if (intendedEmail && intendedEmail !== normalizeEmail(email)) {
      safelyRemoveIntent();
      return fallback;
    }
    return value.role as PublicRole;
  } catch {
    safelyRemoveIntent();
    return fallback;
  }
}

export function clearPublicRegistrationRole(): void {
  if (typeof window === 'undefined') return;
  safelyRemoveIntent();
}
