/**
 * Shell móvil de Zoovio Pet: SOLO propietarios/usuarios.
 *
 * Decisión de producto (Jerlin, 2026-12-27): la app Android/iOS es
 * exclusivamente para propietarios. Clínicas y tiendas siguen usando la
 * versión de escritorio actual; la app no incluye paneles de clínica,
 * tienda ni administración.
 *
 * Este módulo es lógica pura y testeable: detecta si corremos dentro del
 * contenedor nativo (Capacitor) y resuelve qué puede ver la sesión. La
 * seguridad real sigue en backend/Firebase (reglas y permisos por rol);
 * ocultar pantallas aquí nunca sustituye esa verificación.
 */

export type MobileAccountType = 'owner' | 'vet' | 'store' | 'admin' | null;

export interface CapacitorBridge {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
}

/** True solo dentro del contenedor nativo Android/iOS, nunca en navegador. */
export function isNativeMobileShell(
  bridge: CapacitorBridge | undefined | null,
): boolean {
  try {
    return bridge?.isNativePlatform?.() === true;
  } catch {
    return false;
  }
}

/**
 * Vista previa web del aspecto móvil (sin instalar): solo con ?vista=movil.
 * Es únicamente presentación; autenticación y permisos por rol no cambian.
 */
export function isMobileOwnerPreview(search: string | undefined | null): boolean {
  try {
    return new URLSearchParams(search ?? '').get('vista') === 'movil';
  } catch {
    return false;
  }
}

/** Shell propietario activo: nativo real o vista previa web explícita. */
export function isMobileOwnerShell(
  bridge: CapacitorBridge | undefined | null,
  search?: string | null,
): boolean {
  return isNativeMobileShell(bridge) || isMobileOwnerPreview(search);
}

export function nativeMobilePlatform(
  bridge: CapacitorBridge | undefined | null,
): 'android' | 'ios' | 'web' {
  try {
    const platform = bridge?.getPlatform?.();
    if (platform === 'android' || platform === 'ios') return platform;
  } catch {
    // Sin puente nativo se trata como web.
  }
  return 'web';
}

export type MobileOwnerDecision =
  | { screen: 'web-unchanged' }
  | { screen: 'owner-login' }
  | { screen: 'profile-loading' }
  | { screen: 'owner-workspace' }
  | { screen: 'desktop-only-notice'; accountType: 'vet' | 'store' | 'admin' | 'unknown' };

/**
 * En web no cambia nada. En la app nativa: sin sesión, ventana única de
 * acceso de propietario; propietario autenticado, su espacio; cualquier
 * otro rol recibe aviso de usar la versión de escritorio (sin paneles).
 */
export interface MobileOwnerDataAccessInput {
  nativeShell: boolean;
  hasUser: boolean;
  emailVerified: boolean;
  profileResolved: boolean;
  isAdmin: boolean;
  accountType: MobileAccountType;
}

/**
 * Decide whether owner-scoped data listeners may be created.
 * Desktop keeps its existing role router; native builds fail closed until
 * Firebase Auth, email verification, profile and admin status are resolved.
 */
export function canInitializeOwnerData(input: MobileOwnerDataAccessInput): boolean {
  if (!input.nativeShell) return true;
  return Boolean(
    input.hasUser &&
    input.emailVerified &&
    input.profileResolved &&
    !input.isAdmin &&
    input.accountType === 'owner'
  );
}

/** The native owner app must never initialize clinic, seller or admin listeners. */
export function canInitializeNonOwnerData(nativeShell: boolean): boolean {
  return !nativeShell;
}

export function resolveMobileOwnerDecision(input: {
  nativeShell: boolean;
  hasUser: boolean;
  profileResolved: boolean;
  isAdmin: boolean;
  accountType: MobileAccountType;
}): MobileOwnerDecision {
  if (!input.nativeShell) return { screen: 'web-unchanged' };
  if (!input.hasUser) return { screen: 'owner-login' };
  if (!input.profileResolved) return { screen: 'profile-loading' };
  if (input.isAdmin) return { screen: 'desktop-only-notice', accountType: 'admin' };
  if (input.accountType !== 'owner') {
    return { screen: 'desktop-only-notice', accountType: input.accountType ?? 'unknown' };
  }
  return { screen: 'owner-workspace' };
}

/** Navegación inferior limpia: cinco destinos, sin saturación. */
export const MOBILE_OWNER_TABS = [
  { id: 'inicio', label: 'Inicio' },
  { id: 'mascotas', label: 'Mascotas' },
  { id: 'citas', label: 'Citas' },
  { id: 'market', label: 'Market' },
  { id: 'petbot', label: 'PetBot' },
] as const;

export type MobileOwnerTabId = (typeof MOBILE_OWNER_TABS)[number]['id'];

export function isMobileOwnerTabId(value: string): value is MobileOwnerTabId {
  return MOBILE_OWNER_TABS.some((tab) => tab.id === value);
}
