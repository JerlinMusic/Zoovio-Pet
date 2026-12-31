import { Capacitor } from '@capacitor/core';
import { createFirebaseAuthPersistence, isNativeSecureStorageReady } from './nativeAuthPersistence';
import { initializeApp } from 'firebase/app';
import { CustomProvider, initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  FacebookAuthProvider,
  getAuth,
  initializeAuth,
  getRedirectResult,
  GoogleAuthProvider,
  OAuthProvider,
  RecaptchaVerifier,
  sendEmailVerification as sendEmailVerificationNative,
  sendPasswordResetEmail as sendPasswordResetEmailNative,
  signInWithEmailAndPassword,
  signInWithCredential,
  signInWithPhoneNumber,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type ConfirmationResult,
  type User,
  type UserCredential,
} from 'firebase/auth';
import {
  connectFirestoreEmulator,
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
  type FirestoreSettings,
} from 'firebase/firestore';
import { connectStorageEmulator, getStorage } from 'firebase/storage';
import deployedFirebaseConfig from '../../firebase-applet-config.json';
import {
  isBootstrapAdminSessionUser,
  isVerifiedSessionUser,
} from './accessControl';
import { evaluatePasswordSecurity } from './authValidation';
import {
  sendPasswordResetWithFallback,
  sendVerificationWithFallback,
} from './authEmailClient';
import { firestoreErrorDiagnostic, safeFirestoreOperationError, type OperationType } from './firestoreDiagnostics';
export { OperationType, type FirestoreErrorInfo } from './firestoreDiagnostics';

const useLocalEmulators = Boolean(
  (import.meta.env?.DEV && import.meta.env.VITE_ZOOVIO_EMULATORS === '1') ||
  import.meta.env?.VITE_ZOOVIO_PREVIEW_SAFE === '1'
);
const emulatorProject = 'demo-zoovio-mobile';
const firebaseConfig = useLocalEmulators
  ? {
      apiKey: 'local-emulator-key',
      projectId: emulatorProject,
      storageBucket: `${emulatorProject}.appspot.com`,
      firestoreDatabaseId: deployedFirebaseConfig.firestoreDatabaseId,
    }
  : deployedFirebaseConfig;

type ResilientFirestoreSettings = FirestoreSettings & {
  useFetchStreams?: boolean;
};

function createFirestoreInstance(): Firestore {
  const isBrowser = typeof window !== 'undefined';
  const isNativeShell = Capacitor.isNativePlatform();
  const transportSettings: ResilientFirestoreSettings = {
    ...(isBrowser ? { experimentalForceLongPolling: true } : {}),
    useFetchStreams: false,
  };

  try {
    return initializeFirestore(
      app,
      {
        ...transportSettings,
        localCache: isNativeShell
          ? memoryLocalCache()
          : persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
      } as FirestoreSettings,
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    try {
      return initializeFirestore(
        app,
        {
          ...transportSettings,
          localCache: memoryLocalCache(),
        } as FirestoreSettings,
        firebaseConfig.firestoreDatabaseId
      );
    } catch {
      return getFirestore(app, firebaseConfig.firestoreDatabaseId);
    }
  }
}

export const app = initializeApp(firebaseConfig);
// Auth primero: Firestore/AppCheck pueden inicializar el componente Auth con
// la persistencia por defecto; si eso ocurre, initializeAuth() lanza
// auth/already-initialized y la persistencia local/sesión nunca se aplica.
let authInitMode = 'getAuth';
function createAuthInstance() {
  if (typeof window === 'undefined') return getAuth(app);
  try {
    const isNativeShell = Capacitor.isNativePlatform();
    if (isNativeShell && !isNativeSecureStorageReady()) {
      throw new Error('Native secure storage must be verified before Firebase Auth initialization.');
    }
    const instance = initializeAuth(app, isNativeShell
      ? { persistence: createFirebaseAuthPersistence() }
      : {
          persistence: [browserLocalPersistence, browserSessionPersistence],
          popupRedirectResolver: browserPopupRedirectResolver,
        });
    authInitMode = isNativeShell ? 'initializeAuth-native-keychain-keystore' : 'initializeAuth-local-session';
    return instance;
  } catch (err) {
    if (Capacitor.isNativePlatform()) {
      // Never fall back to browser-persistent Auth inside the native WebView.
      authInitMode = `native-auth-init-failed:${(err as { code?: string })?.code || 'error'}`;
      throw err;
    }
    authInitMode = `getAuth-fallback:${(err as { code?: string })?.code || 'error'}`;
    return getAuth(app);
  }
}
export const auth = createAuthInstance();
export const AUTH_INIT_MODE = authInitMode;
const appCheckSiteKey = import.meta.env?.VITE_FIREBASE_APPCHECK_SITE_KEY?.trim();
let appCheckInitialization: Promise<void> | null = null;

/**
 * App Check must be ready before the React application mounts and starts
 * Firestore/Storage requests. Native uses Play Integrity (Android) or
 * App Attest (iOS), then bridges the attestation token into the Firebase JS SDK.
 * Emulator runs intentionally bypass App Check.
 */
export function initializeFirebaseAppCheck(): Promise<void> {
  if (useLocalEmulators || typeof window === 'undefined') return Promise.resolve();
  if (!appCheckInitialization) {
    appCheckInitialization = (async () => {
      if (Capacitor.isNativePlatform()) {
        const { FirebaseAppCheck } = await import('@capacitor-firebase/app-check');
        // Native App Check was initialized in main.tsx before Firebase JS imports.
        const provider = new CustomProvider({
          getToken: async () => {
            const result = await FirebaseAppCheck.getToken({ forceRefresh: false });
            if (typeof result.expireTimeMillis !== 'number' || !Number.isFinite(result.expireTimeMillis)) {
              throw new Error('Native App Check did not return a valid token expiration.');
            }
            return { token: result.token, expireTimeMillis: result.expireTimeMillis };
          },
        });
        initializeAppCheck(app, { provider, isTokenAutoRefreshEnabled: true });
        return;
      }
      if (appCheckSiteKey) {
        initializeAppCheck(app, {
          provider: new ReCaptchaV3Provider(appCheckSiteKey),
          isTokenAutoRefreshEnabled: true,
        });
      }
    })();
  }
  return appCheckInitialization;
}
export const db: Firestore = createFirestoreInstance();
if (useLocalEmulators) {
  auth.settings.appVerificationDisabledForTesting = true;
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectStorageEmulator(getStorage(app), '127.0.0.1', 9199);
}
auth.languageCode = 'es';

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const facebookProvider = new FacebookAuthProvider();
facebookProvider.addScope('email');

export const AZURE_AD_CLIENT_ID =
  typeof import.meta !== 'undefined' && import.meta.env
    ? import.meta.env.VITE_AZURE_AD_CLIENT_ID?.trim() || ''
    : '';
export const AZURE_AD_TENANT_ID =
  typeof import.meta !== 'undefined' && import.meta.env
    ? import.meta.env.VITE_AZURE_AD_TENANT_ID?.trim() || 'common'
    : 'common';

export const MICROSOFT_OAUTH_SCOPES = [
  'openid',
  'profile',
  'email',
  'User.Read',
] as const;

export const microsoftProvider = new OAuthProvider('microsoft.com');
for (const scope of MICROSOFT_OAUTH_SCOPES) {
  microsoftProvider.addScope(scope);
}
microsoftProvider.setCustomParameters({
  prompt: 'select_account',
  tenant: AZURE_AD_TENANT_ID,
  ...(AZURE_AD_CLIENT_ID ? { client_id: AZURE_AD_CLIENT_ID } : {}),
});

export const BOOTSTRAP_ADMIN_EMAIL = 'jerlinmurillomoreno@gmail.com';
export const PRIVACY_POLICY_VERSION = 'pendiente_publicacion_v0';

/**
 * Auth providers exposed in Zoovio Pet login and registration flows.
 * Microsoft OAuth and Phone (SMS) must also be toggled ON inside Firebase Console -> Authentication.
 */
export const ENABLED_AUTH_PROVIDERS = {
  emailPassword: true,
  google: true,
  facebook: true, // Habilitado en Firebase Console según Jerlin (2026-12-27).
  microsoft: true,
  phoneSms: false, // Phone Auth exige Blaze; en Spark no mostrar un acceso que no puede completarse (PR #16/#18).
} as const;

export const PUBLIC_REGISTRATION_STAGING = {
  publicLaunchEnabled: true,
  pendingItems: [] as readonly string[],
} as const;

const INVALIDATED_SESSION_CODES = new Set([
  'auth/user-token-expired',
  'auth/invalid-user-token',
  'auth/user-disabled',
  'auth/user-not-found',
]);

/**
 * Refreshes the current Firebase session. A revoked/invalid refresh token
 * must close the local session; transient network failures must not.
 */
export async function getCurrentAuthIdToken(forceRefresh = false): Promise<string | undefined> {
  const activeUser = auth.currentUser;
  if (!activeUser) return undefined;
  try {
    return await activeUser.getIdToken(forceRefresh);
  } catch (error) {
    const code = typeof error === 'object' && error !== null
      ? (error as { code?: string }).code || ''
      : '';
    if (INVALIDATED_SESSION_CODES.has(code) && auth.currentUser?.uid === activeUser.uid) {
      await signOut(auth).catch(() => {});
    }
    return undefined;
  }
}

export function isVerifiedAuthUser(user: User | null): boolean {
  return isVerifiedSessionUser(user);
}

export function isBootstrapAdminUser(user: User | null): boolean {
  return isBootstrapAdminSessionUser(user, BOOTSTRAP_ADMIN_EMAIL);
}

function firebaseAuthErrorMessage(error: unknown): string {
  const code = typeof error === 'object' && error !== null ? (error as { code?: string }).code || '' : '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'Este correo electrónico ya está registrado. Intenta iniciar sesión o recuperar tu contraseña.';
    case 'auth/invalid-email':
      return 'El formato del correo electrónico no es válido.';
    case 'auth/weak-password':
      return 'La contraseña es demasiado débil. Usa al menos 8 caracteres combinando letras y números.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Correo o contraseña incorrectos. Verifica tus datos o usa «¿Olvidaste tu contraseña?».';
    case 'auth/too-many-requests':
      return 'Demasiados intentos en poco tiempo. Espera unos minutos antes de volver a intentarlo.';
    case 'SIGN_IN_CANCELED':
    case 'auth/popup-closed-by-user':
      return 'Cerraste la ventana de autenticación antes de completar el proceso.';
    case 'auth/popup-blocked':
    case 'auth/operation-not-supported-in-this-environment':
      if (isEmbeddedFrame()) {
        return 'Esta vista previa integrada bloquea la ventana emergente de Google. Abre Zoovio Pet en una pestaña nueva (o copia el enlace en Safari/Chrome) para entrar con Google, o inicia sesión con correo electrónico y contraseña aquí.';
      }
      return isCrossSiteWebKitRedirectBlocked()
        ? 'Tu navegador bloqueó la ventana emergente de Google (en iPhone/Safari: Ajustes → Safari → desactiva «Bloquear ventanas emergentes»). También puedes iniciar sesión con correo electrónico y contraseña.'
        : 'Tu navegador bloqueó la ventana emergente de acceso. Usa «Continuar sin ventana emergente» o permite las ventanas emergentes para este sitio e inténtalo de nuevo.';
    case 'auth/cancelled-popup-request':
      return 'Se canceló la solicitud anterior porque se abrió una nueva ventana.';
    case 'auth/account-exists-with-different-credential':
      return 'Ya existe una cuenta registrada con este correo usando otro método de acceso.';
    case 'CREDENTIAL_NOT_AVAILABLE':
      return 'No hay una cuenta o credencial disponible en este dispositivo. Prueba otro método de acceso.';
    case 'auth/native-provider-credential-missing':
      return 'El proveedor no devolvió una credencial válida. Revisa su configuración en Firebase y vuelve a intentarlo.';
    case 'auth/operation-not-allowed':
      return 'Este proveedor o método de acceso aún está pendiente de habilitación en Firebase Console.';
    case 'auth/unauthorized-domain':
      return 'Este dominio aún no está autorizado en Firebase Console para este proveedor.';
    case 'auth/invalid-phone-number':
    case 'auth/missing-phone-number':
      return 'El número celular debe incluir indicativo de país en formato internacional (ej. +573001234567).';
    case 'auth/invalid-verification-code':
      return 'El código SMS ingresado es incorrecto. Verifica los 6 dígitos.';
    case 'auth/code-expired':
      return 'El código SMS expiró. Solicita uno nuevo.';
    case 'auth/quota-exceeded':
      return 'Se alcanzó temporalmente el límite de envíos SMS de Firebase. Intenta nuevamente más tarde.';
    case 'auth/credential-already-in-use':
      return 'Este número o método de acceso ya está vinculado a otra cuenta.';
    case 'auth/user-disabled':
      return 'Esta cuenta se encuentra deshabilitada.';
    case 'auth/session-not-persisted':
      return 'Google confirmó tu cuenta, pero el navegador no mantuvo la sesión activa. Permite cookies/almacenamiento para este sitio y vuelve a intentarlo.';
    case 'auth/redirect-storage-blocked':
      return 'Google no pudo mantener la sesión al volver al sitio porque el navegador bloqueó el almacenamiento entre dominios. Permite las ventanas emergentes para usar Google o inicia sesión con correo electrónico y contraseña.';
    case 'auth/captcha-check-failed':
      return 'No se pudo validar el reCAPTCHA de seguridad. Recarga e intenta de nuevo.';
    case 'auth/network-request-failed':
      return 'Sin conexión de red estable. Verifica tu internet e intenta nuevamente.';
    case 'auth/requires-recent-login':
      return 'Por seguridad, vuelve a iniciar sesión antes de realizar este cambio.';
    default:
      return error instanceof Error && error.message
        ? 'No se pudo completar la autenticación. Verifica la configuración o intenta nuevamente.'
        : 'Ocurrió un error inesperado de autenticación.';
  }
}

export function mapFirebaseAuthError(error: unknown): string {
  const message = firebaseAuthErrorMessage(error);
  const code = typeof error === 'object' && error !== null ? (error as { code?: string }).code || '' : '';
  const detail = error instanceof Error ? error.message.trim() : '';
  if (!code && !detail) return message;
  const diagnostic = [code, detail].filter(Boolean).join(': ');
  return `${message} (${diagnostic})`;
}

export function validatePasswordStrength(password: string): string | null {
  return evaluatePasswordSecurity(password).firstError;
}

const OAUTH_REDIRECT_INTENT_KEY = 'zoovio:oauth-redirect-intent:v1';
const OAUTH_REDIRECT_TTL_MS = 10 * 60_000;

export type OAuthProviderKey = 'google' | 'microsoft' | 'facebook';

export interface OAuthRedirectIntent {
  providerName: OAuthProviderKey;
  role: 'owner' | 'vet' | 'store';
  ts: number;
}

export function isEmbeddedFrame(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

const CANONICAL_STANDALONE_AUTH_URL = 'https://zooviopetcolombia-jerlinmurillomoreno-7594.vercel.app/';

export function getSafeStandaloneAppUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    // The AI Studio/in-app preview is cross-origin and cannot complete Firebase
    // popup auth. Send users to the canonical first-party Vercel origin, whose
    // /__/auth endpoint is reverse-proxied to this Firebase project.
    if (isEmbeddedFrame()) return CANONICAL_STANDALONE_AUTH_URL;
    const parsed = new URL(window.location.href);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return null;
  }
}

export function isCrossSiteAuthDomain(): boolean {
  if (typeof window === 'undefined') return false;
  const authDomain = (auth.config?.authDomain || '').trim().toLowerCase();
  const host = (window.location.hostname || '').trim().toLowerCase();
  if (!authDomain || !host) return false;
  return host !== authDomain && !host.endsWith('.firebaseapp.com') && !host.endsWith('.web.app');
}

export function isWebKitBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
  const isSafari =
    /Safari/i.test(ua) && !/Chrome|CriOS|Chromium|Edg|OPR|FxiOS|Firefox/i.test(ua);
  // All browsers on iOS/iPadOS use WebKit and block third-party storage during cross-site redirects.
  return isIos || isSafari;
}

export function isCrossSiteWebKitRedirectBlocked(): boolean {
  return isCrossSiteAuthDomain() && isWebKitBrowser();
}

export function isPopupBlockedMessage(message: string): boolean {
  return /bloque[oó] la ventana emergente|bloquea la ventana emergente/i.test(message);
}

function saveOAuthRedirectIntent(providerName: OAuthProviderKey, role: 'owner' | 'vet' | 'store'): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: OAuthRedirectIntent = { providerName, role, ts: Date.now() };
    window.sessionStorage.setItem(OAUTH_REDIRECT_INTENT_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage unavailability in strict privacy contexts
  }
}

export function consumeOAuthRedirectIntent(): OAuthRedirectIntent | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(OAUTH_REDIRECT_INTENT_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(OAUTH_REDIRECT_INTENT_KEY);
    const parsed = JSON.parse(raw) as Partial<OAuthRedirectIntent> | null;
    if (
      !parsed ||
      typeof parsed.ts !== 'number' ||
      Date.now() - parsed.ts > OAUTH_REDIRECT_TTL_MS ||
      (parsed.role !== 'owner' && parsed.role !== 'vet' && parsed.role !== 'store') ||
      (parsed.providerName !== 'google' && parsed.providerName !== 'microsoft' && parsed.providerName !== 'facebook')
    ) {
      return null;
    }
    return {
      providerName: parsed.providerName,
      role: parsed.role,
      ts: parsed.ts,
    };
  } catch {
    return null;
  }
}

function clearOAuthRedirectIntent(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(OAUTH_REDIRECT_INTENT_KEY);
  } catch {
    // Ignore storage unavailability in strict privacy contexts
  }
}

export function isNativeShell(): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  try {
    return bridge?.isNativePlatform?.() === true;
  } catch {
    return false;
  }
}

export async function signInWithProviderRedirect(
  provider: GoogleAuthProvider | OAuthProvider | FacebookAuthProvider,
  options: { providerName: OAuthProviderKey; role: 'owner' | 'vet' | 'store' }
): Promise<{ credential: UserCredential | null; redirected: boolean }> {
  saveOAuthRedirectIntent(options.providerName, options.role);
  await signInWithRedirect(auth, provider, browserPopupRedirectResolver);
  return { credential: null, redirected: true };
}

export async function signInWithProviderSafe(
  provider: GoogleAuthProvider | OAuthProvider | FacebookAuthProvider,
  options: { providerName: OAuthProviderKey; role: 'owner' | 'vet' | 'store' }
): Promise<{ credential: UserCredential | null; redirected: boolean }> {
  if (isNativeShell()) {
    const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
    let nativeCredential: { accessToken?: string | null; idToken?: string | null } | null | undefined;
    let clearNativeSession = false;
    try {
      if (options.providerName === 'google') {
        const result = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true });
        nativeCredential = result.credential;
      } else if (options.providerName === 'facebook') {
        const result = await FirebaseAuthentication.signInWithFacebook({ skipNativeAuth: true });
        nativeCredential = result.credential;
      } else {
        const result = await FirebaseAuthentication.signInWithMicrosoft({ scopes: [...MICROSOFT_OAUTH_SCOPES] });
        nativeCredential = result.credential;
        clearNativeSession = true;
      }

      let webCredential;
      if (options.providerName === 'google') {
        if (!nativeCredential?.idToken) throw Object.assign(new Error('Google no devolvió un ID token.'), { code: 'auth/native-provider-credential-missing' });
        webCredential = GoogleAuthProvider.credential(nativeCredential.idToken);
      } else if (options.providerName === 'facebook') {
        if (!nativeCredential?.accessToken) throw Object.assign(new Error('Facebook no devolvió un token de acceso.'), { code: 'auth/native-provider-credential-missing' });
        webCredential = FacebookAuthProvider.credential(nativeCredential.accessToken);
      } else {
        if (!nativeCredential?.accessToken && !nativeCredential?.idToken) throw Object.assign(new Error('Microsoft no devolvió una credencial OAuth utilizable.'), { code: 'auth/native-provider-credential-missing' });
        webCredential = microsoftProvider.credential({ accessToken: nativeCredential.accessToken || undefined, idToken: nativeCredential.idToken || undefined });
      }

      if (clearNativeSession) {
        await FirebaseAuthentication.signOut();
        clearNativeSession = false;
      }
      const credential = await signInWithCredential(auth, webCredential);
      if (!credential.user || auth.currentUser?.uid !== credential.user.uid) {
        throw Object.assign(new Error('La sesión de Firebase no quedó activa en la aplicación.'), { code: 'auth/session-not-persisted' });
      }
      await credential.user.getIdToken(true);
      return { credential, redirected: false };
    } finally {
      if (clearNativeSession) await FirebaseAuthentication.signOut().catch(() => {});
    }
  }

  try {
    const credential = await signInWithPopup(auth, provider, browserPopupRedirectResolver);
    clearOAuthRedirectIntent();
    if (!credential.user) throw Object.assign(new Error('La sesión no quedó activa tras el acceso con el proveedor.'), { code: 'auth/session-not-persisted' });
    for (let attempt = 0; attempt < 20 && auth.currentUser?.uid !== credential.user.uid; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    if (auth.currentUser?.uid !== credential.user.uid) throw Object.assign(new Error('La sesión no quedó activa tras el acceso con el proveedor.'), { code: 'auth/session-not-persisted' });
    await credential.user.getIdToken(true);
    return { credential, redirected: false };
  } catch (err) {
    const code = typeof err === 'object' && err !== null ? (err as { code?: string }).code || '' : '';
    const shouldFallbackToRedirect = code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment';
    if (shouldFallbackToRedirect && !isEmbeddedFrame()) {
      // On WebKit/iOS Safari with a cross-origin authDomain, signInWithRedirect
      // silently drops the auth state in the hidden /__/auth/iframe after returning.
      if (isCrossSiteWebKitRedirectBlocked()) {
        throw err;
      }
      return signInWithProviderRedirect(provider, options);
    }
    throw err;
  }
}

export async function signOutNativeOAuthSession(): Promise<void> {
  if (!isNativeShell()) return;
  try {
    const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
    await FirebaseAuthentication.signOut();
  } catch {
    // Native provider state is cleared during sign-in; JS Firebase Auth remains authoritative.
  }
}
/**
 * Correo de autenticación con respaldo nativo: primero el correo
 * transaccional propio; si está apagado o falla, Firebase Auth nativo.
 * Misma firma que las funciones de Firebase para no tocar los llamadores.
 */
export async function sendEmailVerification(user: User): Promise<void> {
  await sendVerificationWithFallback(
    {
      fetchImpl: fetch,
      nativeVerification: () => sendEmailVerificationNative(user),
      nativePasswordReset: async () => {},
    },
    () => user.getIdToken(),
  );
}

export async function sendPasswordResetEmail(
  authInstance: typeof auth,
  email: string,
): Promise<void> {
  await sendPasswordResetWithFallback(
    {
      fetchImpl: fetch,
      nativeVerification: async () => {},
      nativePasswordReset: () => sendPasswordResetEmailNative(authInstance, email),
    },
    email,
  );
}

export {
  createUserWithEmailAndPassword,
  getRedirectResult,
  RecaptchaVerifier,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signInWithRedirect,
  updateProfile,
  type ConfirmationResult,
};

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  _path?: string | null
): never {
  // The optional legacy argument is deliberately ignored. Neither the console
  // nor the error passed to callers should expose document paths or identity.
  const diagnostic = firestoreErrorDiagnostic(error, operationType);
  console.error('Firestore Error:', JSON.stringify(diagnostic));
  throw safeFirestoreOperationError(diagnostic);
}

function probeFirestoreRestReachability(): Promise<'ok' | 'bad_config' | 'unreachable'> {
  if (typeof XMLHttpRequest === 'undefined') {
    return Promise.resolve('unreachable');
  }
  const projectId = firebaseConfig.projectId;
  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  const apiKey = firebaseConfig.apiKey;
  if (!projectId || !apiKey) {
    return Promise.resolve('bad_config');
  }
  const firestoreOrigin = useLocalEmulators ? 'http://127.0.0.1:8080' : 'https://firestore.googleapis.com';
  const url =
    `${firestoreOrigin}/v1/projects/${encodeURIComponent(projectId)}` +
    `/databases/${encodeURIComponent(databaseId)}/documents/test/connection?key=${encodeURIComponent(apiKey)}`;

  return new Promise((resolve) => {
    try {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', url, true);
      xhr.timeout = 5000;
      xhr.onload = () => {
        if (xhr.status === 200 || xhr.status === 403) {
          resolve('ok');
        } else if (xhr.status === 400 || xhr.status === 404) {
          resolve('bad_config');
        } else {
          resolve('unreachable');
        }
      };
      xhr.onerror = () => resolve('unreachable');
      xhr.ontimeout = () => resolve('unreachable');
      xhr.send();
    } catch {
      resolve('unreachable');
    }
  });
}

async function testConnection() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      await new Promise((resolve) => setTimeout(resolve, 2500));
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return;
      }
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (retryError) {
        if (
          retryError instanceof Error &&
          retryError.message.includes('the client is offline')
        ) {
          const probe = await probeFirestoreRestReachability();
          if (probe === 'bad_config') {
            console.error('Please check your Firebase configuration.');
          } else if (probe === 'unreachable') {
            console.warn(
              'No se pudo contactar a Firestore por red o bloqueo del navegador/extensión; operando con caché local.'
            );
          }
        }
      }
    }
  }
}

void testConnection();
