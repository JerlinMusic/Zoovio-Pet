import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isMobileOwnerPreview,
  isMobileOwnerShell,
  isMobileOwnerTabId,
  isNativeMobileShell,
  MOBILE_OWNER_TABS,
  nativeMobilePlatform,
  resolveMobileOwnerDecision,
} from './mobileOwnerShell.ts';

test('web nunca se trata como shell nativo', () => {
  assert.equal(isNativeMobileShell(undefined), false);
  assert.equal(isNativeMobileShell({}), false);
  assert.equal(nativeMobilePlatform(undefined), 'web');
  assert.deepEqual(
    resolveMobileOwnerDecision({ nativeShell: false, hasUser: true, accountType: 'vet' }),
    { screen: 'web-unchanged' },
  );
});

test('app nativa sin sesión muestra acceso de propietario', () => {
  const bridge = { isNativePlatform: () => true, getPlatform: () => 'android' };
  assert.equal(isNativeMobileShell(bridge), true);
  assert.equal(nativeMobilePlatform(bridge), 'android');
  assert.deepEqual(
    resolveMobileOwnerDecision({ nativeShell: true, hasUser: false, accountType: null }),
    { screen: 'owner-login' },
  );
});

test('propietario autenticado entra a su espacio móvil', () => {
  assert.deepEqual(
    resolveMobileOwnerDecision({ nativeShell: true, hasUser: true, accountType: 'owner' }),
    { screen: 'owner-workspace' },
  );
});

test('administrador entra por propietario/móvil sin rechazo', () => {
  assert.deepEqual(
    resolveMobileOwnerDecision({ nativeShell: true, hasUser: true, accountType: 'admin' }),
    { screen: 'owner-workspace' },
  );
});

test('clínica y tienda no tienen panel en la app: aviso de escritorio', () => {
  for (const accountType of ['vet', 'store'] as const) {
    assert.deepEqual(
      resolveMobileOwnerDecision({ nativeShell: true, hasUser: true, accountType }),
      { screen: 'desktop-only-notice', accountType },
    );
  }
});

test('navegación inferior: cinco destinos de propietario, sin clínica ni tienda', () => {
  assert.equal(MOBILE_OWNER_TABS.length, 5);
  assert.equal(isMobileOwnerTabId('mascotas'), true);
  assert.equal(isMobileOwnerTabId('clinica'), false);
  assert.equal(isMobileOwnerTabId('tienda'), false);
  assert.equal(isMobileOwnerTabId('admin'), false);
});

test('vista previa web solo con ?vista=movil explícito', () => {
  assert.equal(isMobileOwnerPreview('?vista=movil'), true);
  assert.equal(isMobileOwnerPreview('?vista=web'), false);
  assert.equal(isMobileOwnerPreview(''), false);
  assert.equal(isMobileOwnerShell(undefined, '?vista=movil'), true);
  assert.equal(isMobileOwnerShell(undefined, ''), false);
});
