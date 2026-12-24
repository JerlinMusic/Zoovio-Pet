import './zoovio-ecosystem.css';
import React, { useMemo } from 'react';
import { AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import {
  buildEcosystemPillars,
  type BuildEcosystemPillarsInput,
  type EcosystemActionTarget,
} from '../lib/ecosystemPillars';

interface EcosystemPillarsPanelProps extends BuildEcosystemPillarsInput {
  portalMode: 'owner' | 'vet';
  onAction: (target: EcosystemActionTarget) => void;
}

export const EcosystemPillarsPanel: React.FC<EcosystemPillarsPanelProps> = ({
  portalMode,
  onAction,
  ...input
}) => {
  const pillars = useMemo(
    () => buildEcosystemPillars(input),
    [
      input.petId,
      input.petName,
      input.todayIso,
      input.sanitarySummary,
      input.historyEvents,
      input.activeMedPlans,
      input.clinicalFollowUps,
      input.appointments,
      input.clinicalWeightKg,
      input.latestHomeWeightKg,
      input.pendingOwnerReviewsCount,
      input.openLabsCount,
      input.authorizedClinicsCount,
      input.allergiesConfirmed,
    ]
  );

  return (
    <section
      className="card zeco-section"
      aria-labelledby={`zecoHeading-${input.petId}`}
    >
      <div className="zeco-head">
        <div className="zeco-head-copy">
          <span className="zeco-eyebrow">Ecosistema de salud animal</span>
          <h3 id={`zecoHeading-${input.petId}`}>
            Continuidad, prevención y colaboración · {input.petName}
          </h3>
          <p>
            {portalMode === 'vet'
              ? 'Vista unificada de la historia autorizada, seguimientos oportunos y coherencia con los registros del responsable.'
              : 'Toda la información, alertas oportunas y coordinación veterinaria de tu mascota sobre una misma historia verificable.'}
          </p>
        </div>
      </div>

      <div className="zeco-grid">
        {pillars.map((pillar, idx) => (
          <article key={pillar.id} className="zeco-column">
            <div className="zeco-col-top">
              <div className="zeco-col-meta">
                <span className="tabular-nums">0{idx + 1}.</span>
                <span aria-hidden="true">·</span>
                <span className={`zeco-state-text is-${pillar.state}`}>
                  {pillar.state === 'al_dia' ? (
                    <CheckCircle2 size={13} aria-hidden="true" />
                  ) : pillar.state === 'atencion' ? (
                    <AlertTriangle size={13} aria-hidden="true" />
                  ) : (
                    <Clock size={13} aria-hidden="true" />
                  )}
                  {pillar.stateLabel}
                </span>
              </div>
              <h4>{pillar.title}</h4>
              <p className="zeco-col-summary">{pillar.summary}</p>
            </div>

            <dl className="zeco-metrics">
              {pillar.metrics.map((metric) => (
                <div key={metric.label} className="zeco-metric">
                  <dt>{metric.label}</dt>
                  <dd className="tabular-nums">{metric.value}</dd>
                </div>
              ))}
            </dl>

            <div className="zeco-actions">
              <button
                type="button"
                className="pp-btn alt"
                onClick={() => onAction(pillar.actionTarget)}
              >
                {pillar.actionLabel}
              </button>
              {pillar.secondaryActionLabel && pillar.secondaryActionTarget ? (
                <button
                  type="button"
                  className="zeco-text-link"
                  onClick={() => onAction(pillar.secondaryActionTarget!)}
                >
                  {pillar.secondaryActionLabel}
                </button>
              ) : null}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
};
