export interface AuthDiagnosticState {
  init: string;
  lastEvent: string;
  hasUser: boolean;
  currentUser: boolean;
  emailVerified: boolean;
  bootstrapAdmin: boolean;
  userDocLoaded: boolean;
  hasProfile: boolean;
  screen: string;
  errorCode: string;
}

export const EMPTY_AUTH_DIAGNOSTIC: AuthDiagnosticState = {
  init: 'unknown',
  lastEvent: 'none',
  hasUser: false,
  currentUser: false,
  emailVerified: false,
  bootstrapAdmin: false,
  userDocLoaded: false,
  hasProfile: false,
  screen: 'loading',
  errorCode: '',
};

const KEY = 'zoovio:auth-diagnostic:v1';

function clean(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.replace(/[^a-zA-Z0-9_./:-]/g, '').slice(0, 80) || fallback : fallback;
}

export function sanitizeAuthDiagnostic(input: Partial<AuthDiagnosticState> | null | undefined): AuthDiagnosticState {
  return {
    init: clean(input?.init, 'unknown'),
    lastEvent: clean(input?.lastEvent, 'none'),
    hasUser: input?.hasUser === true,
    currentUser: input?.currentUser === true,
    emailVerified: input?.emailVerified === true,
    bootstrapAdmin: input?.bootstrapAdmin === true,
    userDocLoaded: input?.userDocLoaded === true,
    hasProfile: input?.hasProfile === true,
    screen: clean(input?.screen, 'loading'),
    errorCode: clean(input?.errorCode),
  };
}

export function readAuthDiagnostic(): AuthDiagnosticState {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    return sanitizeAuthDiagnostic(raw ? JSON.parse(raw) : null);
  } catch {
    return { ...EMPTY_AUTH_DIAGNOSTIC };
  }
}

export function writeAuthDiagnostic(state: AuthDiagnosticState): AuthDiagnosticState {
  const safe = sanitizeAuthDiagnostic(state);
  try { window.sessionStorage.setItem(KEY, JSON.stringify(safe)); } catch { /* diagnostic only */ }
  return safe;
}

export function isAuthDiagnosticEnabled(search: string): boolean {
  try { return new URLSearchParams(search).get('diag') === 'auth'; } catch { return false; }
}
