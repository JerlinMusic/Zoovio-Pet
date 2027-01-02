import React, { useEffect, useRef } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Compass, X } from 'lucide-react';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';
import { workspaceScrollBehavior } from '../../lib/workspaceViewport';
import type { PilotTourStep } from '../../lib/pilotResources';

interface PilotGuidedTourProps {
  open: boolean;
  steps: PilotTourStep[];
  currentStepIndex: number;
  onChangeStep: (nextIndex: number) => void;
  onComplete: () => void;
  onClose: () => void;
}

export const PilotGuidedTour: React.FC<PilotGuidedTourProps> = ({
  open,
  steps,
  currentStepIndex,
  onChangeStep,
  onComplete,
  onClose,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  useAccessibleModal(open, panelRef, onClose);

  const safeIndex = Math.max(0, Math.min(currentStepIndex, Math.max(0, steps.length - 1)));
  const currentStep = steps[safeIndex];
  const isFirst = safeIndex === 0;
  const isLast = safeIndex >= steps.length - 1;

  useEffect(() => {
    if (!open || !currentStep?.targetSelector) return;
    const el = document.querySelector(currentStep.targetSelector);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ behavior: workspaceScrollBehavior(), block: 'center' });
    }
  }, [open, currentStep]);

  useEffect(() => {
    if (!open) return;
    const handleArrows = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' && !isLast) {
        e.preventDefault();
        onChangeStep(safeIndex + 1);
      } else if (e.key === 'ArrowLeft' && !isFirst) {
        e.preventDefault();
        onChangeStep(safeIndex - 1);
      }
    };
    document.addEventListener('keydown', handleArrows);
    return () => document.removeEventListener('keydown', handleArrows);
  }, [open, safeIndex, isFirst, isLast, onChangeStep]);

  if (!open || !currentStep) return null;

  const progressPct = Math.round(((safeIndex + 1) / steps.length) * 100);

  return (
    <div
      className="pp-modal-overlay"
      role="presentation"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        id="pilotGuidedTourModal"
        className="pp-modal-card pilot-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pilotTourTitle"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pp-modal-head">
          <div className="pilot-modal-head-copy">
            <span className="active-pet-kicker">
              <Compass size={13} aria-hidden="true" />
              <span>Recorrido guiado · {currentStep.moduleLabel}</span>
            </span>
            <h2 id="pilotTourTitle">{currentStep.title}</h2>
          </div>
          <button
            type="button"
            className="header-icon-btn"
            aria-label="Cerrar recorrido guiado"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="pilot-tour-progress-wrap" aria-label={`Progreso: paso ${safeIndex + 1} de ${steps.length}`}>
          <progress
            className="pilot-tour-progress"
            value={progressPct}
            max={100}
            aria-label={`Progreso ${progressPct}%`}
          />
          <span className="pilot-tour-progress-label tabular-nums">
            Paso {safeIndex + 1} de {steps.length}
          </span>
        </div>

        <div className="pilot-tour-body">
          <p className="pilot-tour-description">{currentStep.description}</p>
          <div className="pilot-tour-tip" role="note">
            <strong>Recomendación práctica:</strong> {currentStep.tip}
          </div>
        </div>

        <div className="pilot-tour-dots" role="tablist" aria-label="Pasos del recorrido">
          {steps.map((step, idx) => (
            <button
              key={step.id}
              type="button"
              role="tab"
              aria-selected={idx === safeIndex}
              aria-label={`Ir al paso ${idx + 1}: ${step.title}`}
              className={`pilot-tour-step-btn ${idx === safeIndex ? 'is-active' : ''}`}
              onClick={() => onChangeStep(idx)}
            >
              {idx + 1}
            </button>
          ))}
        </div>

        <div className="pilot-modal-actions">
          <button
            type="button"
            className="pp-btn alt"
            disabled={isFirst}
            onClick={() => onChangeStep(safeIndex - 1)}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            <span>Anterior</span>
          </button>

          <div className="pilot-modal-actions-right">
            <button type="button" className="pp-btn alt" onClick={onClose}>
              Omitir por ahora
            </button>
            {isLast ? (
              <button
                type="button"
                id="pilotTourFinishBtn"
                className="pp-btn"
                onClick={onComplete}
              >
                <CheckCircle2 size={15} aria-hidden="true" />
                <span>Finalizar recorrido</span>
              </button>
            ) : (
              <button
                type="button"
                id="pilotTourNextBtn"
                className="pp-btn"
                onClick={() => onChangeStep(safeIndex + 1)}
              >
                <span>Siguiente</span>
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
