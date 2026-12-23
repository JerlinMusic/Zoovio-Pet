import { DocumentPreviewAction } from './DocumentPreviewAction';
import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Loader2,
  Paperclip,
  Plus,
  ScanLine,
  Trash2,
  X,
} from 'lucide-react';
import type {
  PetBotOcrExtraction,
  PetBotOcrSaveDraft,
  PetBotOwnerPetOption,
} from '../lib/petbot';
import type { DuplicateClinicalMatch } from '../lib/zoovioHealth';

interface OcrReviewModalProps {
  open: boolean;
  draft: PetBotOcrSaveDraft | null;
  ownerPets: PetBotOwnerPetOption[];
  duplicateMatches?: DuplicateClinicalMatch[];
  analyzing: boolean;
  saving: boolean;
  errorMsg: string;
  onClose: () => void;
  onChangeDraft: (updater: (prev: PetBotOcrSaveDraft | null) => PetBotOcrSaveDraft | null) => void;
  onReuploadFile: (file: File) => Promise<void>;
  onConfirmSave: (draft: PetBotOcrSaveDraft) => Promise<void>;
}

export const OcrReviewModal: React.FC<OcrReviewModalProps> = ({
  open,
  draft,
  ownerPets,
  duplicateMatches = [],
  analyzing,
  saving,
  errorMsg,
  onClose,
  onChangeDraft,
  onReuploadFile,
  onConfirmSave,
}) => {
  const [newMedInput, setNewMedInput] = useState('');
  const [localError, setLocalError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setNewMedInput('');
      setLocalError('');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving && !document.querySelector('dialog.zv-document-overlay[open]')) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  if (!open) return null;

  const isImage = Boolean(draft?.mimeType?.startsWith('image/') && draft?.fileDataUrl);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || saving || analyzing) return;
    if (!draft.title.trim()) {
      setLocalError('Ingresa o confirma el título del documento antes de guardarlo.');
      return;
    }
    setLocalError('');
    await onConfirmSave(draft);
  };

  const handleAddMedItem = () => {
    const clean = newMedInput.trim();
    if (!clean || !draft) return;
    onChangeDraft((prev) =>
      prev
        ? {
            ...prev,
            medicationsOrVaccines: [...prev.medicationsOrVaccines, clean].slice(0, 10),
          }
        : prev
    );
    setNewMedInput('');
  };

  const handleRemoveMedItem = (idx: number) => {
    onChangeDraft((prev) =>
      prev
        ? {
            ...prev,
            medicationsOrVaccines: prev.medicationsOrVaccines.filter((_, i) => i !== idx),
          }
        : prev
    );
  };

  const handleUpdateMedItem = (idx: number, val: string) => {
    onChangeDraft((prev) =>
      prev
        ? {
            ...prev,
            medicationsOrVaccines: prev.medicationsOrVaccines.map((item, i) =>
              i === idx ? val : item
            ),
          }
        : prev
    );
  };

  const combinedError = localError || errorMsg;

  return (
    <div
      className="pp-modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div
        className="pp-modal-panel pp-modal-wide ocr-review-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ocrReviewModalTitle"
      >
        <div className="pp-modal-header">
          <div>
            <h2 id="ocrReviewModalTitle" className="pp-modal-title">
              <ScanLine size={20} aria-hidden="true" />
              Confirmar y corregir datos extraídos (OCR)
            </h2>
            <p className="muted pp-modal-subtitle">
              Revisa la lectura automática del bot, corrige cualquier campo si hace falta y confirma antes de guardar en el historial de Zoovio Pet.
            </p>
          </div>
          <button
            type="button"
            className="pp-modal-close-btn"
            aria-label="Cerrar revisión OCR"
            disabled={saving}
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="pp-modal-body">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className="pet-photo-input-hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void onReuploadFile(f);
            }}
          />

          {combinedError ? (
            <div className="auth-feedback-error" role="alert">
              {combinedError}
            </div>
          ) : null}

          {analyzing ? (
            <div className="quick-qr-loading" role="status" aria-live="polite">
              <Loader2 size={24} className="petbot-spin" aria-hidden="true" />
              <span>Analizando el documento clínico con OCR para extraer fechas, clínica y vacunas…</span>
            </div>
          ) : draft ? (
            <form onSubmit={(e) => void handleSubmit(e)} className="ocr-review-grid">
              {/* Left column: Source document preview */}
              <div className="ocr-doc-preview-col">
                <div className="ocr-doc-preview-card">
                  <div className="ocr-doc-preview-head">
                    <strong>Documento escaneado</strong>
                    <span className="muted">{draft.fileName || 'Archivo adjunto'}</span>
                  </div>
                  {draft.fileDataUrl ? <DocumentPreviewAction source={draft} /> : null}

                  {isImage ? (
                    <div className="ocr-doc-img-wrap">
                      <img
                        src={draft.fileDataUrl}
                        alt={`Vista previa de ${draft.fileName || 'documento clínico'}`}
                        className="ocr-doc-preview-img"
                      />
                    </div>
                  ) : (
                    <div className="ocr-doc-pdf-placeholder">
                      <FileText size={34} aria-hidden="true" />
                      <span>{draft.fileName || 'Documento PDF'}</span>
                      <small className="muted">Archivo listo para adjuntar al historial</small>
                    </div>
                  )}

                  <button
                    type="button"
                    className="pp-btn alt"
                    disabled={saving || analyzing}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Paperclip size={15} aria-hidden="true" />
                    Analizar otro documento
                  </button>
                </div>

                {draft.warnings.length > 0 ? (
                  <div className="ocr-warnings-box" role="status">
                    <div className="ocr-warnings-title">
                      <AlertTriangle size={16} aria-hidden="true" />
                      <strong>Campos sugeridos para verificar</strong>
                    </div>
                    <ul className="ocr-warnings-list">
                      {draft.warnings.map((w, i) => (
                        <li key={`${w}-${i}`}>{w}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {duplicateMatches.length > 0 ? (
                  <div className="zh-inline-dup-note" role="alert">
                    <AlertTriangle size={15} aria-hidden="true" />
                    <div>
                      <strong>Posible duplicado detectado:</strong>{' '}
                      {duplicateMatches
                        .map((m) => `${m.existingTitle} (${m.existingDate}): ${m.reason}`)
                        .join(' · ')}
                    </div>
                  </div>
                ) : null}

                <div className="zh-ocr-provenance-note">
                  <strong>Estado de trazabilidad:</strong> Se guardará como{' '}
                  <em>OCR pendiente de revisión profesional</em> (nunca se marca como verificado
                  automáticamente sin validación de clínica).
                </div>
              </div>

              {/* Right column: Editable extracted fields */}
              <div className="ocr-fields-col">
                <div className="wizard-two-col">
                  {ownerPets.length > 0 ? (
                    <label className="pp-label">
                      Mascota *
                      <select
                        className="pp-select"
                        value={draft.petId}
                        onChange={(e) =>
                          onChangeDraft((prev) =>
                            prev ? { ...prev, petId: e.target.value } : prev
                          )
                        }
                      >
                        {ownerPets.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.species})
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}

                  <label className="pp-label">
                    Guardar en historial como
                    <select
                      className="pp-select"
                      value={draft.suggestedSaveType}
                      onChange={(e) =>
                        onChangeDraft((prev) =>
                          prev
                            ? {
                                ...prev,
                                suggestedSaveType: e.target.value as 'documento' | 'consulta',
                              }
                            : prev
                        )
                      }
                    >
                      <option value="documento">Documento clínico adjunto</option>
                      <option value="consulta">Consulta veterinaria</option>
                    </select>
                  </label>
                </div>

                <div className="wizard-two-col">
                  <label className="pp-label">
                    Categoría
                    <select
                      className="pp-select"
                      value={draft.docCategory}
                      onChange={(e) =>
                        onChangeDraft((prev) =>
                          prev
                            ? {
                                ...prev,
                                docCategory: e.target.value as PetBotOcrExtraction['docCategory'],
                              }
                            : prev
                        )
                      }
                    >
                      <option value="Vacuna">Vacuna</option>
                      <option value="Examen">Examen</option>
                      <option value="Fórmula">Fórmula</option>
                      <option value="Historia clínica">Historia clínica</option>
                      <option value="Consulta">Consulta</option>
                    </select>
                  </label>

                  <label className="pp-label">
                    Título del registro *
                    <input
                      className="pp-input"
                      type="text"
                      required
                      maxLength={120}
                      value={draft.title}
                      onChange={(e) =>
                        onChangeDraft((prev) =>
                          prev ? { ...prev, title: e.target.value } : prev
                        )
                      }
                    />
                  </label>
                </div>

                <div className="wizard-two-col">
                  <label className="pp-label">
                    Fecha del documento
                    <input
                      className="pp-input"
                      type="date"
                      value={draft.date}
                      onChange={(e) =>
                        onChangeDraft((prev) =>
                          prev ? { ...prev, date: e.target.value } : prev
                        )
                      }
                    />
                  </label>

                  <label className="pp-label">
                    Próximo refuerzo / control (opcional)
                    <input
                      className="pp-input"
                      type="date"
                      value={draft.nextDueDate}
                      onChange={(e) =>
                        onChangeDraft((prev) =>
                          prev ? { ...prev, nextDueDate: e.target.value } : prev
                        )
                      }
                    />
                  </label>
                </div>

                <div className="wizard-two-col">
                  <label className="pp-label">
                    Clínica o médico veterinario
                    <input
                      className="pp-input"
                      type="text"
                      maxLength={100}
                      placeholder="Nombre de clínica o profesional"
                      value={draft.clinic}
                      onChange={(e) =>
                        onChangeDraft((prev) =>
                          prev ? { ...prev, clinic: e.target.value } : prev
                        )
                      }
                    />
                  </label>

                  <label className="pp-label">
                    Peso detectado en kg (opcional)
                    <input
                      className="pp-input"
                      type="number"
                      step="0.01"
                      min="0.01"
                      max="250"
                      placeholder="Ej. 14.5"
                      value={draft.weightKg}
                      onChange={(e) =>
                        onChangeDraft((prev) =>
                          prev ? { ...prev, weightKg: e.target.value } : prev
                        )
                      }
                    />
                  </label>
                </div>

                <div className="ocr-meds-editor">
                  <span className="pp-label">Vacunas o medicamentos detectados</span>
                  {draft.medicationsOrVaccines.length > 0 ? (
                    <div className="ocr-meds-list">
                      {draft.medicationsOrVaccines.map((item, idx) => (
                        <div key={`ocr-med-${idx}`} className="ocr-med-row">
                          <input
                            type="text"
                            className="pp-input"
                            maxLength={120}
                            aria-label={`Elemento detectado ${idx + 1}`}
                            value={item}
                            onChange={(e) => handleUpdateMedItem(idx, e.target.value)}
                          />
                          <button
                            type="button"
                            className="pp-btn alt ocr-med-remove-btn"
                            aria-label={`Quitar ${item || 'elemento'}`}
                            onClick={() => handleRemoveMedItem(idx)}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <small className="muted">
                      No se detectaron vacunas o medicamentos individuales; puedes añadirlos si aplica.
                    </small>
                  )}

                  <div className="ocr-med-add-row">
                    <input
                      type="text"
                      className="pp-input"
                      maxLength={120}
                      placeholder="Añadir vacuna o medicamento…"
                      value={newMedInput}
                      onChange={(e) => setNewMedInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddMedItem();
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="pp-btn alt"
                      disabled={!newMedInput.trim()}
                      onClick={handleAddMedItem}
                    >
                      <Plus size={14} aria-hidden="true" />
                      Añadir
                    </button>
                  </div>
                </div>

                <label className="pp-label">
                  Resumen clínico extraído (editable)
                  <textarea
                    className="pp-textarea"
                    rows={3}
                    maxLength={650}
                    value={draft.summary}
                    onChange={(e) =>
                      onChangeDraft((prev) =>
                        prev ? { ...prev, summary: e.target.value } : prev
                      )
                    }
                  />
                </label>

                <div className="ocr-review-actions">
                  <button
                    type="submit"
                    className="pp-btn"
                    disabled={saving || analyzing}
                  >
                    <CheckCircle2 size={16} aria-hidden="true" />
                    {saving ? 'Guardando en historial…' : 'Confirmar y guardar en historial'}
                  </button>
                  <button
                    type="button"
                    className="pp-btn alt"
                    disabled={saving}
                    onClick={onClose}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <div className="controls">
              <button
                type="button"
                className="pp-btn"
                onClick={() => fileInputRef.current?.click()}
              >
                <Paperclip size={16} aria-hidden="true" />
                Seleccionar documento para OCR
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
