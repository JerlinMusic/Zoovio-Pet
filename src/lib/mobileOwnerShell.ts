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
  | { screen: 'owner-workspace' }
  | { screen: 'desktop-only-notice'; accountType: Exclude<MobileAccountType, 'owner' | null> };

/**
 * En web no cambia nada. En la app nativa: sin sesión, ventana única de
 * acceso de propietario; propietario autenticado, su espacio; cualquier
 * otro rol recibe aviso de usar la versión de escritorio (sin paneles).
 */
export function resolveMobileOwnerDecision(input: {
  nativeShell: boolean;
  hasUser: boolean;
  accountType: MobileAccountType;
}): MobileOwnerDecision {
  if (!input.nativeShell) return { screen: 'web-unchanged' };
  if (!input.hasUser) return { screen: 'owner-login' };
  if (input.accountType === 'owner' || input.accountType === 'admin' || input.accountType === null) {
    return { screen: 'owner-workspace' };
  }
  return { screen: 'desktop-only-notice', accountType: input.accountType };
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
