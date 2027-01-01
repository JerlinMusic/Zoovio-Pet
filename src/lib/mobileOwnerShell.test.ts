import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  canInitializeNonOwnerData,
  canInitializeOwnerData,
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

const ownerListenerContext = {
  nativeShell: true,
  hasUser: true,
  emailVerified: true,
  profileResolved: true,
  isAdmin: false,
  accountType: 'owner' as const,
};

test('solo propietario verificado con perfil resuelto inicializa listeners de propietario en móvil', () => {
  assert.equal(canInitializeOwnerData(ownerListenerContext), true);
});

test('móvil no inicializa datos para administrador, clínica, tienda o rol desconocido', () => {
  assert.equal(canInitializeOwnerData({ ...ownerListenerContext, isAdmin: true }), false);
  for (const accountType of ['vet', 'store', null] as const) {
    assert.equal(canInitializeOwnerData({ ...ownerListenerContext, accountType }), false);
  }
});

test('móvil no inicializa datos sin sesión, correo verificado o perfil resuelto', () => {
  assert.equal(canInitializeOwnerData({ ...ownerListenerContext, hasUser: false }), false);
  assert.equal(canInitializeOwnerData({ ...ownerListenerContext, emailVerified: false }), false);
  assert.equal(canInitializeOwnerData({ ...ownerListenerContext, profileResolved: false }), false);
});

test('móvil nunca inicializa listeners de clínica/veterinario/administración/tienda, ni para owner', () => {
  assert.equal(canInitializeNonOwnerData(true), false);
});

test('la política no altera inicialización web para ningún rol; el router web conserva sus permisos', () => {
  for (const accountType of ['owner', 'vet', 'store', 'admin', null] as const) {
    assert.equal(
      canInitializeOwnerData({ ...ownerListenerContext, nativeShell: false, accountType, isAdmin: accountType === 'admin' }),
      true,
    );
  }
  assert.equal(canInitializeNonOwnerData(false), true);
});

const appSource = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
const firebaseSource = readFileSync(new URL('./firebase.ts', import.meta.url), 'utf8');
const authLandingSource = readFileSync(new URL('../components/AuthLanding.tsx', import.meta.url), 'utf8');
const authModalSource = readFileSync(new URL('../components/AuthRegistrationModal.tsx', import.meta.url), 'utf8');

test('los hooks de navegación móvil se declaran antes de los retornos de admisión', () => {
  const navRef = appSource.indexOf('const mobileOwnerActiveTabRef = useRef');
  const navCallback = appSource.indexOf('const handleMobileOwnerTabSelect = useCallback');
  const historyEffect = appSource.indexOf('}, [mobileOwnerShellActive, mobileOwnerDecision.screen, user?.uid, handleMobileOwnerTabSelect]);');
  const historyPushEffect = appSource.indexOf('}, [mobileOwnerActiveTab, mobileOwnerShellActive, mobileOwnerDecision.screen]);');
  const firstAdmissionReturn = appSource.indexOf("if (mobileOwnerShellActive && user && isEmailVerified && !mobileOwnerAdmissionPending && mobileOwnerDecision.screen === 'profile-loading')");
  assert.ok(navRef >= 0 && navCallback > navRef && historyEffect > navCallback && historyPushEffect > historyEffect);
  assert.ok(firstAdmissionReturn > historyPushEffect, 'all navigation hooks must run before any owner gate return');
});

test('App calcula el permiso móvil antes de crear el primer listener de mascotas', () => {
  const policyIndex = appSource.indexOf('const mobileOwnerDataAccessAllowed = canInitializeOwnerData');
  const firstOwnerListenerIndex = appSource.indexOf('const unsubPets = onSnapshot');
  assert.notEqual(policyIndex, -1);
  assert.notEqual(firstOwnerListenerIndex, -1);
  assert.ok(policyIndex < firstOwnerListenerIndex);
  assert.match(appSource, /!cloudUserProfile \|\| !mobileOwnerDataAccessAllowed/);
});

test('la suscripción a vetRegistrations queda fuera del shell móvil', () => {
  const mobileBootstrapGuard = appSource.indexOf('if (!isEmailVerified || mobileOwnerShellActive)');
  const vetRegistrationListener = appSource.indexOf("const unsubVetReg = onSnapshot");
  assert.notEqual(mobileBootstrapGuard, -1);
  assert.notEqual(vetRegistrationListener, -1);
  assert.ok(mobileBootstrapGuard < vetRegistrationListener);
});

test('listeners de clínica, roster y vet solo pueden arrancar fuera del shell móvil', () => {
  assert.match(appSource, /if \(mobileOwnerShellActive \|\| !authReady \|\| !user \|\| !isEmailVerified \|\| !cloudUserProfile\)/);
  assert.match(appSource, /if \(mobileOwnerShellActive \|\| !authReady \|\| !user \|\| !isEmailVerified \|\| !activeUserStaffMembership\)/);
  assert.match(appSource, /const hasVetAccessListeners = Boolean\(\s*mobileNonOwnerDataAccessAllowed/);
  assert.match(appSource, /if \(!hasVetAccessListeners \|\| !user \|\| !activeVetClinic\?\.id\)/);
});

test('deep links públicos y Market no saltan la admisión del propietario en móvil', () => {
  assert.match(appSource, /mobileOwnerDecision\.screen === 'owner-workspace'\) && publicPassportTokenId/);
  assert.match(appSource, /mobileOwnerDecision\.screen === 'owner-workspace'\) && publicLostReportId/);
  assert.match(appSource, /mobileOwnerDecision\.screen === 'owner-workspace'\) && \(window\.location\.pathname === '\/market'/);
});

test('Capacitor persiste Auth en Keychain/Keystore y mantiene Firestore sin caché clínica persistente', () => {
  assert.match(firebaseSource, /createFirebaseAuthPersistence\(\)/);
  assert.match(firebaseSource, /isNativeSecureStorageReady\(\)/);
  assert.match(firebaseSource, /initializeAuth-native-keychain-keystore/);
  assert.match(firebaseSource, /localCache: isNativeShell\s*\? memoryLocalCache\(\)/);
  assert.match(firebaseSource, /localCache: isNativeShell\s*\? memoryLocalCache\(\)\s*:\s*persistentLocalCache\(/);
});

const mainSource = readFileSync(new URL('../main.tsx', import.meta.url), 'utf8');

test('App Check nativo se inicializa antes de montar React y activar listeners de la aplicación', () => {
  const storageImport = mainSource.indexOf("import('./lib/nativeAuthPersistence')");
  const storageReady = mainSource.indexOf('await initializeNativeSecureStorage()', storageImport);
  const nativeCheckImport = mainSource.indexOf("import('@capacitor-firebase/app-check')", storageReady);
  const nativeCheckReady = mainSource.indexOf('await FirebaseAppCheck.initialize(', nativeCheckImport);
  const firebaseImport = mainSource.indexOf("return import('./lib/firebase')", nativeCheckReady);
  const securityReady = mainSource.indexOf('await initializeFirebaseAppCheck()', firebaseImport);
  const appImport = mainSource.indexOf("return import('./App.tsx')", securityReady);
  assert.ok(storageImport >= 0 && storageReady > storageImport && nativeCheckImport > storageReady && nativeCheckReady > nativeCheckImport && firebaseImport > nativeCheckReady && securityReady > firebaseImport && appImport > securityReady);
  assert.match(mainSource, /FirebaseAppCheck\.initialize\(\{\s*isTokenAutoRefreshEnabled:\s*true\s*\}\)/);
  assert.match(firebaseSource, /new CustomProvider\(/);
  assert.match(firebaseSource, /initializeAppCheck\(app, \{ provider, isTokenAutoRefreshEnabled: true \}\)/);
});

test('el shell móvil no hidrata datos de invitado desde localStorage', () => {
  assert.match(appSource, /function loadLocalPets\(\): LocalPet\[\] \{\s*if \(MOBILE_OWNER_SHELL_ENABLED\) return \[\];/);
  assert.match(appSource, /function loadStoredJsonArray<T>\(key: string\): T\[\] \{\s*if \(MOBILE_OWNER_SHELL_ENABLED\) return \[\];/);
  assert.match(appSource, /MOBILE_OWNER_SHELL_ENABLED \? \[\] : loadLocalAppointments\(\)/);
});

test('si Auth nativo no puede garantizar memoria, no cae a persistencia web insegura', () => {
  assert.match(firebaseSource, /if \(Capacitor\.isNativePlatform\(\)\) \{[\s\S]*?throw err;/);
});

test('la pantalla móvil conserva el rol propietario y expone Google, Microsoft y Facebook', () => {
  assert.match(authLandingSource, /mobileOwnerOnly\?: boolean/);
  assert.match(authLandingSource, /mobileOwnerOnly \? 'owner' : initialProfile/);
  assert.match(authLandingSource, /const hasExternalProviders = \(/);
  assert.match(authLandingSource, /ENABLED_AUTH_PROVIDERS\.facebook/);
  assert.match(authLandingSource, /gateGoogleSignInBtn/);
  assert.match(authLandingSource, /gateMicrosoftSignInBtn/);
  assert.match(authLandingSource, /gateFacebookSignInBtn/);
  assert.match(firebaseSource, /FirebaseAuthentication\.signInWithGoogle/);
  assert.match(firebaseSource, /FirebaseAuthentication\.signInWithMicrosoft/);
  assert.match(firebaseSource, /FirebaseAuthentication\.signInWithFacebook/);
});

test('el registro móvil fuerza accountType owner y oculta roles de clínica/tienda', () => {
  assert.match(authModalSource, /mobileOwnerOnly \? 'owner' : initialAccountType/);
  assert.match(authModalSource, /!mobileOwnerOnly \?/);
  assert.match(authModalSource, /!mobileOwnerOnly && ENABLED_AUTH_PROVIDERS\.google/);
  assert.match(authModalSource, /!mobileOwnerOnly && ENABLED_AUTH_PROVIDERS\.microsoft/);
});


test('ningún efecto de membresía, invitación o vinculación de clínica arranca en shell móvil', () => {
  assert.match(appSource, /if \(mobileOwnerShellActive \|\| !authReady \|\| !user \|\| !isEmailVerified \|\| !cloudUserProfile\)/);
  assert.match(appSource, /if \(mobileOwnerShellActive \|\| !authReady \|\| !user \|\| !isEmailVerified \|\| !activeUserStaffMembership\)/);
  assert.match(appSource, /if \(mobileOwnerShellActive \|\| !authReady \|\| !user \|\| !isEmailVerified \|\| !isOnline\) return;/);
  assert.match(appSource, /const hasVetAccessListeners = Boolean\(\s*mobileNonOwnerDataAccessAllowed/);
  assert.match(appSource, /if \(!hasVetAccessListeners \|\| !user \|\| !activeVetClinic\?\.id\)/);
  assert.match(appSource, /if \(!hasVetAccessListeners \|\| !user \|\| !effectiveClinicOwnerUid\)/);
  assert.match(appSource, /if \(!hasVetAccessListeners \|\| !user \|\| !activeVetThreadIdForSync\)/);
});

test('clínicas propias se consultan solo en web; propietario móvil conserva el directorio público', () => {
  const ownerClinicGate = appSource.indexOf('if (mobileNonOwnerDataAccessAllowed) {');
  const ownerClinicQuery = appSource.indexOf("query(collection(db, 'clinics'), where('ownerId', '==', user.uid))");
  const ownerClinicGateEnd = appSource.indexOf('} else {', ownerClinicGate);
  assert.notEqual(ownerClinicGate, -1);
  assert.notEqual(ownerClinicQuery, -1);
  assert.ok(ownerClinicGate < ownerClinicQuery && ownerClinicQuery < ownerClinicGateEnd);
  assert.match(appSource, /query\(collection\(db, 'clinics'\), where\('isActive', '==', true\)\)/);
  assert.match(appSource, /query\(collection\(db, 'clinicServices'\), where\('isActive', '==', true\)\)/);
});

test('la app nativa no procesa intenciones OAuth de navegador', () => {
  const oauthStart = appSource.indexOf('// Complete any OAuth redirect sign-in fallback');
  const authStart = appSource.indexOf('// Auth listener & user profile bootstrap');
  const oauthEffect = appSource.slice(oauthStart, authStart);
  assert.match(oauthEffect, /if \(MOBILE_OWNER_SHELL_ENABLED\) return;/);
});


const vercelSource = readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8');
const viteConfigSource = readFileSync(new URL('../../vite.config.ts', import.meta.url), 'utf8');

test('Vercel previews never proxy APIs to Render production and keep Firebase OAuth enabled', () => {
  assert.ok(!vercelSource.includes('petpass-uj54.onrender.com'));
  assert.match(viteConfigSource, /'import\.meta\.env\.VITE_ZOOVIO_PREVIEW_SAFE':\s*JSON\.stringify\('0'\)/);
  assert.match(firebaseSource, /VITE_ZOOVIO_PREVIEW_SAFE/);
  assert.match(firebaseSource, /emulatorProject = 'demo-zoovio-mobile'/);
});

test('mobile owner auth bootstrap gates private writes, SQL sync and admission before profile authorization', () => {
  const privateRefIndex = appSource.indexOf("const privateRef = doc(db, 'users', firebaseUser.uid, 'private', 'info')");
  const gateIndex = appSource.indexOf('if (mobileOwnerShellActive) {', privateRefIndex);
  const writeIndex = appSource.indexOf('await setDoc(privateRef', privateRefIndex);
  const syncIndex = appSource.indexOf("fetch('/api/sql/sync-user'", privateRefIndex);
  assert.ok(privateRefIndex >= 0 && gateIndex > privateRefIndex && writeIndex > gateIndex && syncIndex > writeIndex);
  assert.match(appSource, /profileSnap\.data\(\)\?\.accountType === 'owner'/);
  assert.match(appSource, /getDocFromServer\(doc\(db, 'admins', firebaseUser\.uid\)\)/);
  assert.match(appSource, /if \(!admittedForPrivateInfo\) return;/);
  assert.match(appSource, /mobileOwnerAdmissionPending/);
  assert.match(appSource, /!mobileOwnerAdmissionPending && mobileOwnerDecision\.screen === 'profile-loading'/);
  assert.match(authModalSource, /const registerRole: AccountType = mobileOwnerOnly \? 'owner' : accountType === 'store' \? 'store' : 'owner';/);
  const admissionSource = readFileSync(new URL('../components/pilot/PilotAdmissionGate.tsx', import.meta.url), 'utf8');
  assert.match(admissionSource, /mobileOwnerOnly \? 'owner' : readPendingSignupRole/);
  assert.match(admissionSource, /if \(mobileOwnerOnly && institutional\) return;/);
  assert.match(admissionSource, /const admissionRole: AccountType = mobileOwnerOnly \? 'owner' : role;/);
});

test('mobile-owner.css incluye estilos de modo oscuro aislados para la app móvil', () => {
  const mobileCss = readFileSync(new URL('../mobile-owner.css', import.meta.url), 'utf8');
  assert.match(mobileCss, /html\.dark \.zoovio-mobile-tabbar/);
  assert.match(mobileCss, /html\.dark \.zoovio-mobile-desktop-notice/);
  assert.match(mobileCss, /html\.dark \.owner-profile-summary/);
});

test('Info.plist declara permisos mínimos de cámara, fototeca y micrófono para iOS', () => {
  const plist = readFileSync(new URL('../../ios/App/App/Info.plist', import.meta.url), 'utf8');
  assert.match(plist, /<key>NSCameraUsageDescription<\/key>/);
  assert.match(plist, /<key>NSPhotoLibraryUsageDescription<\/key>/);
  assert.match(plist, /<key>NSMicrophoneUsageDescription<\/key>/);
});

test('popstate móvil evita empujar una entrada duplicada al restaurar una pestaña', () => {
  assert.match(
    appSource,
    /if \(candidate !== mobileOwnerActiveTabRef\.current\) \{\s*suppressMobileOwnerHistoryPushRef\.current = true;\s*handleMobileOwnerTabSelect\(candidate\);\s*\}/
  );
});
