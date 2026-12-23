import React, { useState } from 'react';
import { presentWorkspaceError } from '../lib/excellenceExperience';
import { WorkspaceLoading } from './shell/WorkspaceLoading';

type FeatureModule<P extends object> = { default: React.ComponentType<P> };

class OwnerFeatureBoundary extends React.Component<
  { children: React.ReactNode; title: string; onRetry: () => void },
  { error: { message: string } | null }
> {
  state: { error: { message: string } | null } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    const failedModule =
      error instanceof Error &&
      /failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module|failed to load module script|unable to preload css/i.test(error.message);
    return {
      error: {
        message: failedModule
          ? 'El módulo no terminó de cargar. Comprueba tu conexión y reintenta.'
          : presentWorkspaceError(error).message,
      },
    };
  }

  componentDidCatch(): void {
    // Do not log error payloads or any clinic, patient or conversation details.
    console.error('Zoovio Pet: owner feature recovery');
  }

  render() {
    const { children, title, onRetry } = this.props;
    const { error } = this.state;
    if (!error) return children;

    return (
      <section className="pp-card p-4 space-y-3" aria-label={title}>
        <h2 className="text-lg font-semibold">{title}</h2>
        <p role="alert">{error.message}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="pp-btn" onClick={onRetry}>Reintentar apertura</button>
          <button type="button" className="pp-btn" onClick={() => window.location.reload()}>Recargar aplicación</button>
        </div>
        <p className="text-sm">Antes de recargar, guarda tus cambios en otras secciones.</p>
      </section>
    );
  }
}

/** Isolate late-loading owner modules, preserving the mounted workspace above them. */
export function deferRecoverableOwnerFeature<P extends object>(
  title: string,
  loader: () => Promise<FeatureModule<P>>,
) {
  let pending: Promise<FeatureModule<P>> | undefined;
  const load = () =>
    pending ??= Promise.resolve().then(loader).catch(error => {
      pending = undefined;
      throw error;
    });
  const FirstAttempt = React.lazy(load);

  function OwnerFeature(props: P) {
    const [{ attempt, View }, setRetry] = useState({ attempt: 0, View: FirstAttempt });
    const retry = () => {
      // React.lazy caches rejection; a new instance can try the import again on demand.
      const NextAttempt = React.lazy(load);
      setRetry(previous => ({ attempt: previous.attempt + 1, View: NextAttempt }));
    };
    return (
      <OwnerFeatureBoundary key={attempt} title={title} onRetry={retry}>
        <React.Suspense fallback={<WorkspaceLoading label={`Cargando: ${title}…`} />}>
          {React.createElement(View as React.ComponentType<P>, props)}
        </React.Suspense>
      </OwnerFeatureBoundary>
    );
  }

  return Object.assign(OwnerFeature, { preload: () => { void load().catch(() => {}); } });
}
