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

const resolvedOwner = {
  nativeShell: true,
  hasUser: true,
  profileResolved: true,
  isAdmin: false,
  accountType: 'owner' as const,
};

test('web nunca se trata como shell nativo y no altera el portal web', () => {
  assert.equal(isNativeMobileShell(undefined), false);
  assert.equal(isNativeMobileShell({}), false);
  assert.equal(nativeMobilePlatform(undefined), 'web');
  assert.deepEqual(
    resolveMobileOwnerDecision({
      nativeShell: false, hasUser: true, profileResolved: true,
      isAdmin: false, accountType: 'vet',
    }),
    { screen: 'web-unchanged' },
  );
});

test('app nativa sin sesión muestra acceso de propietario', () => {
  const bridge = { isNativePlatform: () => true, getPlatform: () => 'android' };
  assert.equal(isNativeMobileShell(bridge), true);
  assert.equal(nativeMobilePlatform(bridge), 'android');
  assert.deepEqual(
    resolveMobileOwnerDecision({
      nativeShell: true, hasUser: false, profileResolved: false,
      isAdmin: false, accountType: null,
    }),
    { screen: 'owner-login' },
  );
});

test('app espera a que el perfil y rol estén resueltos antes de abrir datos', () => {
  assert.deepEqual(
    resolveMobileOwnerDecision({
      nativeShell: true, hasUser: true, profileResolved: false,
      isAdmin: false, accountType: null,
    }),
    { screen: 'profile-loading' },
  );
});

test('solo un propietario autenticado y con perfil resuelto entra al espacio móvil', () => {
  assert.deepEqual(resolveMobileOwnerDecision(resolvedOwner), { screen: 'owner-workspace' });
});

test('administrador no puede entrar al espacio móvil de propietario', () => {
  assert.deepEqual(
    resolveMobileOwnerDecision({ ...resolvedOwner, isAdmin: true, accountType: 'owner' }),
    { screen: 'desktop-only-notice', accountType: 'admin' },
  );
});

test('clínica y tienda no tienen paneles en la app', () => {
  for (const accountType of ['vet', 'store'] as const) {
    assert.deepEqual(
      resolveMobileOwnerDecision({ ...resolvedOwner, accountType }),
      { screen: 'desktop-only-notice', accountType },
    );
  }
});

test('perfil ausente o rol desconocido se deniega de forma segura', () => {
  assert.deepEqual(
    resolveMobileOwnerDecision({ ...resolvedOwner, accountType: null }),
    { screen: 'desktop-only-notice', accountType: 'unknown' },
  );
});

test('navegación inferior: cinco destinos de propietario, sin clínica, tienda ni admin', () => {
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
