import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { presentWorkspaceError } from '../lib/excellenceExperience';
import { isAuthDiagnosticEnabled } from '../lib/authDiagnostic';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
  diagnostic: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      isQuotaError: false,
      diagnostic: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, diagnostic: `${error.name}: ${error.message}`.slice(0, 2_000), ...presentWorkspaceError(error) };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    if (import.meta.env.DEV || isAuthDiagnosticEnabled(window.location.search)) console.error('Zoovio Pet ErrorBoundary:', error, info);
    else console.error('Zoovio Pet: workspace recovery screen');
    if (isAuthDiagnosticEnabled(window.location.search)) {
      this.setState({ diagnostic: `${error.name}: ${error.message}\n${info.componentStack || ''}`.slice(0, 6_000) });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="zex-recovery-shell min-h-screen flex items-center justify-center p-6">
          <div className="zex-recovery-card max-w-md w-full rounded-2xl p-6 space-y-4" role="alert">
            <div className="zex-recovery-icon w-11 h-11 rounded-xl flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-semibold">
                {this.state.isQuotaError ? 'Límite diario alcanzado' : 'Algo salió mal'}
              </h2>
              <p className="text-sm zex-recovery-copy leading-relaxed">{this.state.message}</p>
              <p className="text-sm zex-recovery-copy">Si estabas registrando información clínica, verifica primero si se guardó antes de repetir la operación.</p>
            </div>
            {isAuthDiagnosticEnabled(window.location.search) ? <pre aria-label="Diagnóstico de error" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 11, maxHeight: 240, overflow: 'auto' }}>{this.state.diagnostic || 'Esperando diagnóstico…'}</pre> : null}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '', isQuotaError: false, diagnostic: '' })}
                className="pp-btn inline-flex items-center justify-center gap-2 min-h-[44px]"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                Reintentar sin recargar
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="pp-btn inline-flex items-center justify-center gap-2 min-h-[44px]"
              >
                Recargar aplicación
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
