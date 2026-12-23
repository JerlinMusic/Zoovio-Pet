import React, { useRef, useState } from 'react';
import { CheckCircle2, FileCheck2 } from 'lucide-react';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';
import { LEGAL_DOC_TYPE_LABELS } from '../../lib/pilotResources';
import type { LegalDocumentVersion } from '../../types/zoovioPet';

interface LegalConsentPromptModalProps {
  open: boolean;
  pendingDocs: LegalDocumentVersion[];
  onAcceptAll: (docs: LegalDocumentVersion[]) => Promise<void>;
  onDismissLater?: () => void;
}

export const LegalConsentPromptModal: React.FC<LegalConsentPromptModalProps> = ({
  open,
  pendingDocs,
  onAcceptAll,
  onDismissLater,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useAccessibleModal(open, panelRef, () => {
    onDismissLater?.();
  });

  if (!open || pendingDocs.length === 0) return null;

  const allChecked = pendingDocs.every((d) => checkedIds[d.id] === true);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!allChecked) {
      setErrorMsg('Marca la confirmación de lectura y aceptación de cada documento vigente.');
      return;
    }
    setSaving(true);
    try {
      await onAcceptAll(pendingDocs);
    } catch {
      setErrorMsg('No se pudo registrar tu aceptación legal. Intenta nuevamente.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pp-modal-overlay" role="presentation">
      <div
        ref={panelRef}
        id="legalConsentPromptModal"
        className="pp-modal-card pilot-modal-card pilot-modal-card--wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="legalConsentPromptTitle"
        tabIndex={-1}
      >
        <div className="pp-modal-head">
          <div className="pilot-modal-head-copy">
            <span className="active-pet-kicker">
              <FileCheck2 size={13} aria-hidden="true" />
              <span>Actualización de documentos legales y consentimientos</span>
            </span>
            <h2 id="legalConsentPromptTitle">Revisión y aceptación requerida</h2>
          </div>
        </div>

        <p className="muted">
          Hay nuevas versiones publicadas tras revisión formal en Zoovio Admin. Revisa el contenido vigente y confirma tu aceptación para dejar trazabilidad de versión.
        </p>

        <form onSubmit={(e) => void handleConfirm(e)} className="pilot-legal-accept-form">
          <div className="pilot-legal-cards">
            {pendingDocs.map((docItem) => (
              <article key={docItem.id} className="pilot-legal-card">
                <div className="pilot-legal-card-head">
                  <div>
                    <span className="pilot-faq-cat-tag">
                      {LEGAL_DOC_TYPE_LABELS[docItem.docType]} · v{docItem.version}
                    </span>
                    <h3>{docItem.title}</h3>
                  </div>
                </div>
                <p className="muted">{docItem.summary}</p>
                <div className="pilot-legal-body">{docItem.bodyMarkdown}</div>
                <label className="pilot-legal-check-row">
                  <input
                    type="checkbox"
                    checked={checkedIds[docItem.id] === true}
                    onChange={(e) =>
                      setCheckedIds((prev) => ({ ...prev, [docItem.id]: e.target.checked }))
                    }
                  />
                  <span>
                    He leído y acepto <strong>{docItem.title}</strong> (versión {docItem.version}).
                  </span>
                </label>
              </article>
            ))}
          </div>

          {errorMsg ? (
            <p className="auth-feedback-error" role="alert">
              {errorMsg}
            </p>
          ) : null}

          <div className="pilot-modal-actions">
            {onDismissLater ? (
              <button type="button" className="pp-btn alt" onClick={onDismissLater}>
                Revisar más tarde
              </button>
            ) : <span />}
            <button type="submit" className="pp-btn" disabled={saving || !allChecked}>
              <CheckCircle2 size={15} aria-hidden="true" />
              <span>{saving ? 'Registrando aceptación…' : 'Confirmar y continuar'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
