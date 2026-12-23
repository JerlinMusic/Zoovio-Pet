import React, { useEffect, useRef, useState } from 'react';
import { Copy, Download, FileJson, FileSpreadsheet, Link2, Mail, Printer, ShieldCheck } from 'lucide-react';
import type { ConfigurableHealthSummaryInput, ConfigurableHealthSummarySections } from '../lib/pdfExport';
import { auth } from '../lib/firebase';
import type { PassportAccessLevel } from '../types/zoovioPet';

interface HealthSummaryModalProps {
  open: boolean;
  summaryInput: Omit<ConfigurableHealthSummaryInput, 'sections'> | null;
  onClose: () => void;
  onCreateProtectedLink: (accessLevel: PassportAccessLevel, recipientLabel: string, hours: number) => Promise<string>;
  onExportJson?: () => Promise<void>;
  onExportCsv?: () => Promise<void>;
}

const SECTION_LABELS: Array<{ key: keyof ConfigurableHealthSummarySections; label: string }> = [
  { key: 'identificacion', label: 'Identificación y biometría' },
  { key: 'propietario', label: 'Propietario y contacto de emergencia' },
  { key: 'veterinariaHabitual', label: 'Veterinaria habitual' },
  { key: 'alergias', label: 'Alergias relevantes' },
  { key: 'enfermedades', label: 'Enfermedades relevantes y antecedentes' },
  { key: 'medicamentos', label: 'Medicamentos actuales o permanentes' },
  { key: 'vacunas', label: 'Esquema de vacunas' },
  { key: 'consultas', label: 'Consultas, exámenes y procedimientos recientes' },
];

export function HealthSummaryModal({
  open,
  summaryInput,
  onClose,
  onCreateProtectedLink,
  onExportJson,
  onExportCsv,
}: HealthSummaryModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [sections, setSections] = useState<ConfigurableHealthSummarySections>({
    identificacion: true,
    propietario: true,
    alergias: true,
    enfermedades: true,
    medicamentos: true,
    vacunas: true,
    consultas: true,
    veterinariaHabitual: true,
  });
  const [generating, setGenerating] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const [creatingLink, setCreatingLink] = useState(false);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setFeedback('');
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  if (!summaryInput) return null;

  const toggleSection = (key: keyof ConfigurableHealthSummarySections) => {
    setSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleDownloadPdf = async () => {
    setGenerating(true);
    setFeedback('');
    try {
      const uidAtStart = auth.currentUser?.uid;
      const { buildConfigurableHealthSummaryPdf } = await import('../lib/pdfExport');
      if (auth.currentUser?.uid !== uidAtStart) return;
      const { blob, filename } = buildConfigurableHealthSummaryPdf({
        ...summaryInput,
        sections,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1200);
      setFeedback(`PDF "${filename}" descargado con las secciones seleccionadas.`);
    } catch {
      setFeedback('No se pudo generar el resumen en PDF.');
    } finally {
      setGenerating(false);
    }
  };

  const handleShareByEmail = async () => {
    setGenerating(true);
    setFeedback('');
    try {
      const uidAtStart = auth.currentUser?.uid;
      const { buildConfigurableHealthSummaryPdf } = await import('../lib/pdfExport');
      if (auth.currentUser?.uid !== uidAtStart) return;
      const { blob, filename } = buildConfigurableHealthSummaryPdf({
        ...summaryInput,
        sections,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1200);

      const subject = encodeURIComponent(
        `Resumen de salud de ${summaryInput.petName} (${summaryInput.passportCode}) · Zoovio Pet`
      );
      const body = encodeURIComponent(
        `Comparto el resumen de salud de ${summaryInput.petName} actualizado el ${summaryInput.lastUpdatedLabel}.\n\nSe adjunta el archivo PDF (${filename}).`
      );
      const mail = document.createElement('a');
      mail.href = `mailto:?subject=${subject}&body=${body}`;
      mail.click();
      setFeedback(`Se descargó ${filename} y se abrió tu borrador de correo.`);
    } catch {
      setFeedback('No se pudo preparar el resumen para correo. Intenta de nuevo.');
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerateProtectedLink = async () => {
    setCreatingLink(true);
    setFeedback('');
    try {
      const url = await onCreateProtectedLink(
        'veterinario',
        `Resumen de salud · ${summaryInput.petName}`,
        72
      );
      setShareUrl(url);
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url).catch(() => {});
      }
      setFeedback('Enlace protegido temporal (72 horas) generado y copiado al portapapeles.');
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'No se pudo generar el enlace temporal.'
      );
    } finally {
      setCreatingLink(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="pp-dialog pp-dialog-wide"
      id="summaryDialog"
      aria-labelledby="summaryTitle"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="bar">
        <div>
          <h2 id="summaryTitle">Resumen de salud descargable</h2>
          <p className="muted summary-subtitle">
            {summaryInput.petName} ({summaryInput.passportCode}) · Última actualización: {summaryInput.lastUpdatedLabel}
          </p>
        </div>
      </div>

      <fieldset className="summary-sections-fieldset">
        <legend>Selecciona las secciones para incluir en el PDF</legend>
        <div className="summary-sections-grid">
          {SECTION_LABELS.map((item) => (
            <label key={item.key} className="wizard-checkbox-row">
              <input
                type="checkbox"
                checked={sections[item.key]}
                onChange={() => toggleSection(item.key)}
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div id="summaryBody" className="summary-preview-body">
        {sections.identificacion ? (
          <div className="summary-preview-block">
            <h3>Identificación</h3>
            <p>
              <strong>{summaryInput.petName}</strong> · {summaryInput.speciesLabel} ·{' '}
              {summaryInput.breed || 'Raza sin definir'} ·{' '}
              {summaryInput.weightKg ? `${summaryInput.weightKg} kg` : 'Peso pendiente'} · Microchip:{' '}
              {summaryInput.microchip || 'No registrado'}
            </p>
          </div>
        ) : null}

        {sections.alergias ? (
          <div className="summary-preview-block">
            <h3>Alergias</h3>
            <p>
              {summaryInput.allergies.length > 0
                ? summaryInput.allergies.join(' · ')
                : summaryInput.noKnownAllergies
                ? 'Sin alergias conocidas declaradas.'
                : 'Sin alergias registradas.'}
            </p>
          </div>
        ) : null}

        {sections.vacunas ? (
          <div className="summary-preview-block">
            <h3>Vacunas ({summaryInput.vaccines.length})</h3>
            {summaryInput.vaccines.length === 0 ? (
              <p className="muted">Sin vacunas registradas.</p>
            ) : (
              summaryInput.vaccines.map((v, idx) => (
                <article key={`${v.title}-${idx}`} className="row">
                  <div>
                    <strong>{v.title}</strong>
                    <small>
                      {[
                        v.date,
                        v.clinic,
                        v.followUp ? `Próxima: ${v.followUp}` : '',
                        v.verified ? 'Verificado por clínica' : 'No verificado (tutor)',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </div>
                </article>
              ))
            )}
          </div>
        ) : null}

        {sections.consultas ? (
          <div className="summary-preview-block">
            <h3>Consultas y eventos ({summaryInput.consultations.length})</h3>
            {summaryInput.consultations.length === 0 ? (
              <p className="muted">Sin eventos clínicos registrados.</p>
            ) : (
              summaryInput.consultations.slice(0, 8).map((c, idx) => (
                <article key={`${c.title}-${idx}`} className="row">
                  <div>
                    <strong>
                      [{c.typeLabel}] {c.title}
                    </strong>
                    <small>
                      {[
                        c.date,
                        c.clinic,
                        c.verified ? 'Verificado por clínica' : 'No verificado (tutor)',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                    {c.notes ? <p className="visit-notes">{c.notes}</p> : null}
                  </div>
                </article>
              ))
            )}
          </div>
        ) : null}
      </div>

      {shareUrl ? (
        <div className="protected-link-box" role="status">
          <p className="protected-link-title">
            <ShieldCheck size={16} aria-hidden="true" />
            Enlace protegido vigente por 72 horas:
          </p>
          <div className="protected-link-row">
            <input type="text" readOnly className="pp-input" value={shareUrl} aria-label="Enlace protegido generado" />
            <button
              type="button"
              className="pp-btn alt"
              onClick={() => {
                void navigator.clipboard?.writeText(shareUrl);
                setFeedback('Enlace copiado al portapapeles.');
              }}
            >
              <Copy size={16} aria-hidden="true" />
              Copiar
            </button>
          </div>
        </div>
      ) : null}

      {feedback ? (
        <p className="quick-summary-status" role="status">
          {feedback}
        </p>
      ) : null}

      <div className="controls dialog-actions-spaced">
        <button
          type="button"
          id="downloadSummaryPdf"
          className="pp-btn"
          disabled={generating}
          onClick={handleDownloadPdf}
        >
          <Download size={16} aria-hidden="true" />
          {generating ? 'Generando PDF…' : 'Descargar PDF'}
        </button>

        <button
          type="button"
          className="pp-btn alt"
          disabled={creatingLink}
          onClick={() => void handleGenerateProtectedLink()}
        >
          <Link2 size={16} aria-hidden="true" />
          {creatingLink ? 'Creando enlace…' : 'Generar enlace protegido'}
        </button>

        <button
          type="button"
          id="emailSummaryPdf"
          className="pp-btn alt"
          disabled={generating}
          onClick={handleShareByEmail}
        >
          <Mail size={16} aria-hidden="true" />
          Compartir por correo
        </button>

        <button
          type="button"
          id="printSummary"
          className="pp-btn alt"
          onClick={() => window.print()}
        >
          <Printer size={16} aria-hidden="true" />
          Imprimir
        </button>

        {onExportCsv ? (
          <button
            type="button"
            className="pp-btn alt"
            disabled={generating}
            onClick={() => void onExportCsv()}
          >
            <FileSpreadsheet size={16} aria-hidden="true" />
            Exportar CSV
          </button>
        ) : null}

        {onExportJson ? (
          <button
            type="button"
            className="pp-btn alt"
            disabled={generating}
            onClick={() => void onExportJson()}
          >
            <FileJson size={16} aria-hidden="true" />
            JSON zoovio.health/1.0
          </button>
        ) : null}

        <button type="button" className="pp-btn alt" onClick={onClose}>
          Cerrar
        </button>
      </div>
    </dialog>
  );
}
