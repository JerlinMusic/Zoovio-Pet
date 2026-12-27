/**
 * Cliente de correo de autenticación con respaldo nativo.
 *
 * Primero intenta el correo transaccional propio (backend). Si el backend
 * responde mode:"native" (bandera apagada, sin proveedor, sin credenciales
 * Admin o error del proveedor), si no responde o si la red falla, se usa el
 * flujo nativo de Firebase Auth. Así la autenticación nunca se interrumpe.
 */

export interface AuthEmailClientDeps {
  fetchImpl: typeof fetch;
  nativeVerification: () => Promise<void>;
  nativePasswordReset: () => Promise<void>;
}

async function backendSent(
  fetchImpl: typeof fetch,
  path: string,
  init: { token?: string; body?: Record<string, string> },
): Promise<boolean> {
  try {
    const response = await fetchImpl(path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      },
      body: JSON.stringify(init.body ?? {}),
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) return false;
    const data = (await response.json()) as { mode?: unknown };
    return data?.mode === 'sent';
  } catch {
    return false;
  }
}

export async function sendVerificationWithFallback(
  deps: AuthEmailClientDeps,
  getIdToken: () => Promise<string>,
): Promise<'transactional' | 'native'> {
  let token: string | null = null;
  try {
    token = await getIdToken();
  } catch {
    token = null;
  }
  if (token && (await backendSent(deps.fetchImpl, '/api/auth-email/verification', { token }))) {
    return 'transactional';
  }
  await deps.nativeVerification();
  return 'native';
}

export async function sendPasswordResetWithFallback(
  deps: AuthEmailClientDeps,
  email: string,
): Promise<'transactional' | 'native'> {
  if (await backendSent(deps.fetchImpl, '/api/auth-email/password-reset', { body: { email } })) {
    return 'transactional';
  }
  await deps.nativePasswordReset();
  return 'native';
}
