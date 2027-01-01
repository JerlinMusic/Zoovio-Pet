export type AppCheckMode = 'off' | 'monitor' | 'enforce';

export interface AppCheckDiagnostic {
  event: 'app_check_warning' | 'app_check_rejected';
  mode: AppCheckMode;
  reason: 'missing' | 'invalid' | 'unavailable';
  route: string;
}

export interface AppCheckEvaluation {
  allowed: boolean;
  action: 'skip' | 'allow' | 'warn' | 'reject';
  reason?: 'missing' | 'invalid' | 'unavailable';
  diagnostic?: AppCheckDiagnostic;
}

export function resolveAppCheckMode(raw: string | undefined): AppCheckMode {
  const normalized = (raw || '').trim().toLowerCase();
  if (normalized === 'enforce') return 'enforce';
  if (normalized === 'monitor') return 'monitor';
  return 'off';
}

export function isValidRecaptchaV3SiteKey(raw: string | undefined): boolean {
  const clean = typeof raw === 'string' ? raw.trim() : '';
  return /^6L[0-9A-Za-z_-]{30,}$/.test(clean);
}

export function isAppCheckExemptPath(pathname: string): boolean {
  const clean = pathname.split('?')[0] || '';
  if (clean === '/api/health' || clean === '/api/ready') return true;
  // Payment gateway webhooks authenticate via HMAC signatures, not browser App Check.
  if (clean.startsWith('/api/market/webhooks/')) return true;
  // Public limited QR passport reads are intentionally open to anonymous browsers.
  if (clean.startsWith('/api/pet/qr-passport/')) return true;
  return false;
}

function safeRouteLabel(pathname: string): string {
  const clean = (pathname.split('?')[0] || '/api').slice(0, 80);
  return clean
    .replace(/\/[a-zA-Z0-9_-]{18,}/g, '/:id')
    .replace(/\/[0-9]+/g, '/:n');
}

export async function evaluateAppCheckRequest(params: {
  mode: AppCheckMode;
  pathname: string;
  token: string | undefined;
  verifyToken: (token: string) => Promise<void>;
}): Promise<AppCheckEvaluation> {
  if (params.mode === 'off' || isAppCheckExemptPath(params.pathname)) {
    return { allowed: true, action: 'skip' };
  }

  const route = safeRouteLabel(params.pathname);
  const cleanToken = typeof params.token === 'string' ? params.token.trim() : '';
  if (!cleanToken) {
    const allowed = params.mode === 'monitor';
    return {
      allowed,
      action: allowed ? 'warn' : 'reject',
      reason: 'missing',
      diagnostic: {
        event: allowed ? 'app_check_warning' : 'app_check_rejected',
        mode: params.mode,
        reason: 'missing',
        route,
      },
    };
  }

  try {
    await params.verifyToken(cleanToken);
    return { allowed: true, action: 'allow' };
  } catch (err) {
    const code = (err as { code?: unknown } | null)?.code;
    const reason: 'invalid' | 'unavailable' =
      code === 'APP_CHECK_UNAVAILABLE' ? 'unavailable' : 'invalid';
    const allowed = params.mode === 'monitor';
    return {
      allowed,
      action: allowed ? 'warn' : 'reject',
      reason,
      diagnostic: {
        event: allowed ? 'app_check_warning' : 'app_check_rejected',
        mode: params.mode,
        reason,
        route,
      },
    };
  }
}
