import { CheckCircle2 } from 'lucide-react';
import type { ReactNode } from 'react';
import './workspace-feedback.css';

export type WorkspaceLoadingVariant = 'default' | 'agenda' | 'history' | 'documents';

/** Static placeholders keep the section anchored without adding animated loading bars. */
export function WorkspaceLoading({
  label = 'Cargando sección…',
  variant = 'default',
}: { label?: string; variant?: WorkspaceLoadingVariant }) {
  return (
    <div className="z-motion-loading zv-workspace-placeholder" data-layout={variant} role="status" aria-live="polite">
      <span className="zv-workspace-placeholder-label">{label}</span>
      <div className="zv-workspace-placeholder-layout" aria-hidden="true">
        <div className="zv-workspace-placeholder-toolbar"><b /><b /></div>
        {variant === 'agenda' && (
          <>
            <div className="zv-workspace-placeholder-filters"><i /><i /><i /></div>
            <b className="zv-workspace-placeholder-marker" />
          </>
        )}
        {[0, 1, 2].map((row) => (
          <div className="zv-workspace-placeholder-row" key={row}>
            {variant === 'history' && <b className="zv-workspace-placeholder-dot" />}
            <b /><b />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Mount for a confirmed save, inside the caller's existing live region. */
export function WorkspaceSuccess({ children }: { children: ReactNode }) {
  return <span className="zv-workspace-success"><CheckCircle2 size={15} aria-hidden="true" /><span>{children}</span></span>;
}
