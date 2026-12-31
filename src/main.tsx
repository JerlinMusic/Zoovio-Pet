import { Component, type ReactNode } from 'react';
import {createRoot} from 'react-dom/client';
import './index.css';
import './premium-ui.css';
import './zoovio-visual-refinement.css';
import './visual-polish-2026.css';
import './mobile-experience-polish.css';
import './mobile-owner.css';
import { Capacitor } from '@capacitor/core';
import { isMobileOwnerPreview, isMobileOwnerShell } from './lib/mobileOwnerShell';

// App móvil solo propietarios: marca el shell nativo para activar la
// navegación inferior limpia; en web no cambia nada.
if (isMobileOwnerShell(Capacitor, window.location.search)) {
  document.documentElement.dataset.zoovioShell = 'native-owner';
  if (isMobileOwnerPreview(window.location.search)) {
    document.documentElement.dataset.zoovioPreview = 'movil';
  }
}
import { boundedSample, percentile95 } from './lib/signatureExperience';

// Local, bounded diagnostics only: no identifiers, payloads or transmission.
function startInteractionDiagnostics() {
  if (typeof PerformanceObserver === 'undefined' || !PerformanceObserver.supportedEntryTypes?.includes('event')) return;
  let samples: number[] = [];
  let observer: PerformanceObserver | undefined;
  try {
    observer = new PerformanceObserver(list => {
      for (const entry of list.getEntries()) samples = boundedSample(samples, entry.duration);
      performance.clearMarks('zoovio:interaction-p95');
      performance.mark('zoovio:interaction-p95', { detail: { ms: percentile95(samples), samples: samples.length } });
    });
    observer.observe({type:'event', durationThreshold: 40} as PerformanceObserverInit);
    window.addEventListener('pagehide', () => observer?.disconnect(), {once:true});
  } catch { observer?.disconnect(); }
}
const startupBegin = performance.now();

const originalConsoleError = console.error.bind(console);
try {
  (window as unknown as {gm_authFailure?: () => void}).gm_authFailure = () => {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  };
  console.error = (...args: unknown[]) => {
    originalConsoleError(...args);
    const msg = args.map((a) => String(a)).join(' ');
    if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
  };
} catch {
  // Optional Maps diagnostics must not prevent the application from mounting.
}

const startupRecovery = (window as Window & {
  __zoovioStartupRecovery?: {retry: () => boolean; finish: () => void};
}).__zoovioStartupRecovery;

// Browser-specific module transport failures only; never retry arbitrary
// application/render errors or reload an already mounted clinical session.
function isTransientModuleFailure(error: unknown): boolean {
  return error instanceof Error && /failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module|failed to load module script|unable to preload css/i.test(error.message);
}

function StartupStatus({failed, slow = false, retrying = false}: {failed: boolean; slow?: boolean; retrying?: boolean}) {
  return (
    <main id="zoovio-startup-status" role={failed ? 'alert' : 'status'}
      className="zsignature-startup" aria-busy={!failed}>
      <h1>{failed ? 'Zoovio Pet no pudo iniciar' : 'Cargando Zoovio Pet…'}</h1>
      <p>{failed ?
        'Comprueba tu conexión y vuelve a cargar. Si estabas trabajando, verifica el estado de tu registro antes de repetir una operación.' :
        retrying ? 'Recuperando la conexión de inicio automáticamente…' : slow ? 'La carga está tardando más de lo habitual. Seguimos intentando conectar.' : 'Preparando tu espacio seguro…'}</p>
      {(failed || slow) && <button type="button" className="pp-btn" onClick={() => window.location.reload()}>Volver a cargar</button>}
    </main>
  );
}

function reportStartupFailure(error: unknown) {
  if (import.meta.env.DEV) originalConsoleError('Zoovio startup failed', error);
  else originalConsoleError('Zoovio startup failed');
}

class ExperienceBoundary extends Component<{children: ReactNode}, {failed: boolean}> {
  state = {failed: false};
  static getDerivedStateFromError() { return {failed: true}; }
  componentDidCatch(error: Error) { reportStartupFailure(error); }
  render() {
    return this.state.failed ? <StartupStatus failed={true} /> : this.props.children;
  }
}

const container = document.getElementById('root');
if (container) {
  const root = createRoot(container);
  root.render(<StartupStatus failed={false} />);
  const slowTimer = window.setTimeout(() => root.render(<StartupStatus failed={false} slow />), 4000);
  const deadlineTimer = window.setTimeout(() => {
    originalConsoleError('Zoovio startup module timed out');
    root.render(<StartupStatus failed={true} />);
  }, 25000);
  const clearTimers = () => {
    window.clearTimeout(slowTimer);
    window.clearTimeout(deadlineTimer);
  };
  void import('./lib/nativeAuthPersistence').then(async ({initializeNativeSecureStorage}) => {
    // Validate Keychain/Keystore before Firebase Auth is initialized.
    if (Capacitor.isNativePlatform()) {
      await initializeNativeSecureStorage();
      // Native App Check must be initialized before importing the Firebase JS SDK.
      const {FirebaseAppCheck} = await import('@capacitor-firebase/app-check');
      await FirebaseAppCheck.initialize({isTokenAutoRefreshEnabled: true});
    }
    return import('./lib/firebase');
  }).then(async ({initializeFirebaseAppCheck}) => {
    // Bridge the native attestation token (or initialize web reCAPTCHA) before React mounts.
    await initializeFirebaseAppCheck();
    return import('./App.tsx');
  }).then(({default: App}) => {
    clearTimers();
    // Disable any retry before mounting a session or permitting interactions.
    startupRecovery?.finish();
    root.render(<ExperienceBoundary><App /></ExperienceBoundary>);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      try { performance.measure('zoovio:startup-render', {start:startupBegin, end:performance.now()}); } catch { /* optional */ }
      startInteractionDiagnostics();
    }));
  }).catch((error: unknown) => {
    clearTimers();
    reportStartupFailure(error);
    if (isTransientModuleFailure(error) && startupRecovery?.retry()) {
      root.render(<StartupStatus failed={false} retrying />);
    } else {
      root.render(<StartupStatus failed={true} />);
    }
  });
}
