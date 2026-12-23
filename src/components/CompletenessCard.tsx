import React, { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, FileCheck2, Info } from 'lucide-react';
import type {
  CompletenessActionTarget,
  CompletenessPendingField,
  CompletenessReport,
} from '../lib/completeness';

interface CompletenessCardProps {
  petName: string;
  report: CompletenessReport;
  embedded?: boolean;
  onCompleteAction: (target: CompletenessActionTarget) => void;
}

export function CompletenessCard({
  petName,
  report,
  embedded = false,
  onCompleteAction,
}: CompletenessCardProps) {
  const [showBreakdown, setShowBreakdown] = useState(false);

  const visiblePending: CompletenessPendingField[] = report.pendingFields.slice(0, 5);
  const extraPendingCount = Math.max(0, report.pendingFields.length - visiblePending.length);

  const innerContent = (
    <>
      <div className="bar">
        <div>
          {embedded ? (
            <h3 id="completenessTitle" className="completeness-embedded-title">
              Completitud documental de {petName}
            </h3>
          ) : (
            <h2 id="completenessTitle">Completitud documental de {petName}</h2>
          )}
          <p className="muted completeness-meta">
            <span className="tabular-nums">
              {report.completedCount} de {report.totalCount} puntos registrados
            </span>{' '}
            · Última actualización: {report.lastUpdatedLabel}
          </p>
        </div>
        <div className="completeness-score" aria-label={`Expediente completo al ${report.percentage} por ciento`}>
          <FileCheck2 size={18} aria-hidden="true" />
          <span className="tabular-nums">{report.percentage}%</span>
        </div>
      </div>

      <div
        className="completeness-track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={report.percentage}
        aria-label={`Nivel de completitud documental de ${petName}`}
      >
        <div
          className="completeness-fill"
          style={{ width: `${report.percentage}%` }}
        />
      </div>

      {report.pendingFields.length === 0 ? (
        <div className="completeness-complete-msg" role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
          <span>
            Expediente documental completo. Todos los apartados recomendados cuentan con información.
          </span>
        </div>
      ) : (
        <div className="completeness-pending-wrap">
          <p className="completeness-section-label">
            Campos pendientes por completar ({report.pendingFields.length}):
          </p>
          <ul className="completeness-pending-list">
            {visiblePending.map((field) => (
              <li key={field.id} className="completeness-pending-item">
                <span>{field.label}</span>
                {field.readOnly ? (
                  <span className="muted completeness-readonly-note">
                    {field.actionLabel}
                  </span>
                ) : (
                  <button
                    type="button"
                    className="pp-btn alt completeness-action-btn"
                    onClick={() => onCompleteAction(field.actionTarget)}
                  >
                    {field.actionLabel}
                  </button>
                )}
              </li>
            ))}
          </ul>
          {extraPendingCount > 0 ? (
            <p className="muted completeness-extra-hint">
              Y {extraPendingCount} {extraPendingCount === 1 ? 'campo adicional' : 'campos adicionales'} al editar el expediente o pasaporte.
            </p>
          ) : null}
        </div>
      )}

      <div className="completeness-footer">
        <button
          type="button"
          className="pp-btn alt completeness-toggle-btn"
          aria-expanded={showBreakdown}
          onClick={() => setShowBreakdown((prev) => !prev)}
        >
          {showBreakdown ? (
            <>
              <ChevronUp size={16} aria-hidden="true" />
              Ocultar detalle por categoría
            </>
          ) : (
            <>
              <ChevronDown size={16} aria-hidden="true" />
              Ver detalle por categoría (7)
            </>
          )}
        </button>
      </div>

      {showBreakdown ? (
        <div className="completeness-categories-grid">
          {report.categories.map((cat) => (
            <div key={cat.key} className="completeness-cat-item">
              <div className="completeness-cat-head">
                <strong>{cat.label}</strong>
                <span className="tabular-nums muted">
                  {cat.completed}/{cat.total} ({cat.percentage}%)
                </span>
              </div>
              <div className="completeness-mini-track" aria-hidden="true">
                <div
                  className="completeness-mini-fill"
                  style={{ width: `${cat.percentage}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <p className="completeness-disclaimer">
        <Info size={15} aria-hidden="true" />
        <span>{report.disclaimer}</span>
      </p>
    </>
  );

  if (embedded) {
    return (
      <div className="completeness-embedded" aria-labelledby="completenessTitle">
        {innerContent}
      </div>
    );
  }

  return (
    <section
      className="card completeness-card"
      aria-labelledby="completenessTitle"
    >
      {innerContent}
    </section>
  );
}
