/**
 * Experience Optimization & Product Maturity — capa de continuidad.
 * Solo guarda identificadores de contexto de navegación (mascota, paciente,
 * tienda, pedido, sección) en el navegador. Nunca datos clínicos, personales
 * ni comerciales: el contexto se revalida contra los datos autorizados al
 * restaurar y, si el id ya no existe o no pertenece al usuario, se descarta.
 */
export interface NavigationContext {
  petId?: string;
  patientId?: string;
  storeId?: string;
  orderId?: string;
  section?: string;
  updatedAt: number;
}

const STORAGE_KEY = 'zoovio.experience.context.v1';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const ID_FIELDS = ['petId', 'patientId', 'storeId', 'orderId', 'section'] as const;

function cleanId(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= 180 ? trimmed : undefined;
}

export function sanitizeNavigationContext(raw: unknown, now = Date.now()): NavigationContext | null {
  if (!raw || typeof raw !== 'object') return null;
  const source = raw as Record<string, unknown>;
  const updatedAt = typeof source.updatedAt === 'number' ? source.updatedAt : 0;
  if (!updatedAt || now - updatedAt > MAX_AGE_MS || updatedAt > now + 60_000) return null;
  const context: NavigationContext = { updatedAt };
  for (const field of ID_FIELDS) {
    const value = cleanId(source[field]);
    if (value) context[field] = value;
  }
  return ID_FIELDS.some((field) => context[field]) ? context : null;
}

export function readNavigationContext(): NavigationContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? sanitizeNavigationContext(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveNavigationContext(patch: Partial<Omit<NavigationContext, 'updatedAt'>>): void {
  if (typeof window === 'undefined') return;
  try {
    const next = sanitizeNavigationContext({ ...readNavigationContext(), ...patch, updatedAt: Date.now() });
    if (next) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Almacenamiento bloqueado o lleno: la continuidad es opcional, nunca bloquea.
  }
}

/** Devuelve el id restaurado solo si sigue entre los ids autorizados cargados. */
export function resolveRestoredId(restored: string | undefined, authorizedIds: readonly string[]): string {
  return restored && authorizedIds.includes(restored) ? restored : '';
}

/** Estados inteligentes de un proceso, en lenguaje claro para los cinco módulos. */
export type ProcessState = 'borrador' | 'guardando' | 'guardado' | 'confirmado' | 'error' | 'sin_conexion';

const PROCESS_LABELS: Record<ProcessState, string> = {
  borrador: 'Borrador sin guardar',
  guardando: 'Guardando…',
  guardado: 'Guardado',
  confirmado: 'Confirmado',
  error: 'No se pudo guardar. Puedes reintentar sin perder lo escrito.',
  sin_conexion: 'Sin conexión. Lo escrito se conserva en este dispositivo.',
};

export function processStateLabel(state: ProcessState): string {
  return PROCESS_LABELS[state];
}

/** Errores recuperables: qué pasó, si reintentar sirve y cuánto esperar. */
export interface RecoverableError {
  message: string;
  retryable: boolean;
  retryDelayMs: number;
}

export function describeRecoverableError(error: unknown, attempt = 0): RecoverableError {
  const code = (typeof error === 'object' && error !== null && 'code' in error)
    ? String((error as { code: unknown }).code).split('/').at(-1)
    : undefined;
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const backoff = Math.min(30_000, 1_000 * 2 ** Math.max(0, attempt));
  if (offline || code === 'unavailable' || code === 'network-request-failed' || code === 'deadline-exceeded') {
    return { message: 'Sin conexión o servicio no disponible. Tu trabajo se conserva; reintenta al reconectar.', retryable: true, retryDelayMs: backoff };
  }
  if (code === 'permission-denied' || code === 'unauthenticated') {
    return { message: 'Tu sesión o tus permisos no permiten esta acción. Inicia sesión de nuevo o pide acceso.', retryable: false, retryDelayMs: 0 };
  }
  if (code === 'resource-exhausted' || code === 'quota-exceeded') {
    return { message: 'Límite temporal del servicio alcanzado. Espera un momento y reintenta.', retryable: true, retryDelayMs: Math.max(backoff, 15_000) };
  }
  return { message: 'Algo salió mal. Puedes reintentar sin perder lo que llevas.', retryable: true, retryDelayMs: backoff };
}

/** Ventana segura para tablas y listados grandes: nunca renderiza todo de una vez. */
export function tableWindow<T>(rows: readonly T[], page: number, pageSize = 50) {
  const size = Math.max(1, Math.min(200, Math.floor(pageSize) || 50));
  const totalPages = Math.max(1, Math.ceil(rows.length / size));
  const safePage = Math.max(0, Math.min(totalPages - 1, Math.floor(page) || 0));
  return {
    rows: rows.slice(safePage * size, safePage * size + size),
    page: safePage,
    totalPages,
    total: rows.length,
    hasPrevious: safePage > 0,
    hasNext: safePage < totalPages - 1,
  };
}
