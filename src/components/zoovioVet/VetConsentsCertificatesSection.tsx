import { DocumentPreviewAction } from '../DocumentPreviewAction';
import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileCheck2,
  FileSignature,
  Lock,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import { sanitizeDocId } from '../../lib/files';
import {
  buildCertificatePdfBlob,
  buildConsentPdfBlob,
  buildIdempotencyLockId,
  CERTIFICATE_LEGAL_DISCLAIMER,
  CERTIFICATE_TEMPLATES,
  CONSENT_LEGAL_DISCLAIMER,
  CONSENT_TEMPLATES,
} from '../../lib/zoovioVet';
import type {
  CertificateTemplateType,
  ConsentTemplateType,
  InformedConsentRecord,
  VeterinaryCertificateRecord,
} from '../../types/zoovioPet';
import type { VetWorkspaceSharedProps } from './vetWorkspaceTypes';

export const VetConsentsCertificatesSection: React.FC<VetWorkspaceSharedProps> = ({
  activeClinic,
  patients,
  activePatient,
  onSelectPatient,
  accessHelpers,
  consents,
  certificates,
  onSaveVetOp,
  onEmitAudit,
  onLogTimelineEvent,
  onStatusFeedback,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);

  // Consent state (§6.21)
  const [consentType, setConsentType] = useState<ConsentTemplateType>('cirugia');
  const [consentBody, setConsentBody] = useState(CONSENT_TEMPLATES.cirugia.templateBody);
  const [tutorSignatureName, setTutorSignatureName] = useState(
    activePatient?.ownerName || ''
  );

  // Certificate state (§6.22)
  const [certType, setCertType] = useState<CertificateTemplateType>('salud_general');
  const [certSummary, setCertSummary] = useState(CERTIFICATE_TEMPLATES.salud_general.defaultSummary);
  const [certLicense, setCertLicense] = useState('');
  const [certValidDays, setCertValidDays] = useState(15);

  const consentAccess = useMemo(
    () => accessHelpers.canPerform('issue_consent', activePatient),
    [accessHelpers, activePatient]
  );
  const certAccess = useMemo(
    () => accessHelpers.canPerform('issue_certificate', activePatient),
    [accessHelpers, activePatient]
  );

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const consentPdf = (c: InformedConsentRecord) => {
    return buildConsentPdfBlob({
      clinicName: activeClinic?.name || 'Establecimiento veterinario',
      petName: c.petName,
      ownerName: c.ownerName,
      title: c.title,
      templateVersion: c.templateVersion,
      bodyText: c.bodyText,
      acceptedByTutorName: c.acceptedByTutorName,
      acceptedAtIso: c.acceptedAtIso,
      verificationFingerprint: c.verificationFingerprint,
      issuedByName: c.issuedByName,
    });
  };

  const handleIssueConsent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClinic || !activePatient || !consentAccess.allowed) {
      onStatusFeedback(consentAccess.message);
      return;
    }
    const tutorName = (tutorSignatureName || activePatient.ownerName).trim();
    if (!tutorName) {
      onStatusFeedback('Ingresa el nombre completo del tutor aceptante.');
      return;
    }
    const id = sanitizeDocId('cons');
    const nowIso = new Date().toISOString();
    const tmpl = CONSENT_TEMPLATES[consentType];
    const fingerprint = `ZV-FP-${id.slice(-6).toUpperCase()}-${nowIso.slice(0, 10).replace(/-/g, '')}`;

    const record: InformedConsentRecord = {
      id,
      clinicId: activeClinic.id,
      clinicOwnerId: activeClinic.ownerId,
      petId: activePatient.petId,
      petName: activePatient.petName,
      ownerName: activePatient.ownerName,
      templateType: consentType,
      templateVersion: tmpl.version,
      title: tmpl.title,
      bodyText: consentBody.trim(),
      acceptedByTutorName: tutorName,
      acceptedAtIso: nowIso,
      verificationFingerprint: fingerprint,
      issuedByName: accessHelpers.activeOperatorName,
      status: 'aceptado_digitalmente',
    };

    await onSaveVetOp({
      id,
      opType: 'consent',
      opDate: todayIso,
      title: `Consentimiento ${tmpl.title} · ${activePatient.petName}`,
      status: 'aceptado_digitalmente',
      branchId: accessHelpers.activeBranchId || 'main',
      petId: activePatient.petId,
      ownerId: activePatient.ownerId,
      immutable: true,
      idempotencyLock: {
        operationType: 'consent_issue',
        lockKey: buildIdempotencyLockId('consent_issue', [id]),
        targetId: id,
      },
      payload: record,
    });

    if (onEmitAudit) {
      await onEmitAudit({
        petId: activePatient.petId,
        ownerId: activePatient.ownerId,
        action: 'emitir_consentimiento_vet',
        targetType: 'vet_op',
        targetId: id,
        summary: `Consentimiento digital "${tmpl.title}" aceptado por ${tutorName} (${fingerprint}).`,
      });
    }

    onStatusFeedback(`Consentimiento inmutable emitido y registrado (${fingerprint}).`);
  };

  const handleIssueCertificate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClinic || !activePatient || !certAccess.allowed) {
      onStatusFeedback(certAccess.message);
      return;
    }
    const id = sanitizeDocId('cert');
    const validUntil = new Date(Date.now() + Math.max(1, certValidDays) * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const tmpl = CERTIFICATE_TEMPLATES[certType];
    const verificationCode = `ZV-CERT-${id.slice(-6).toUpperCase()}`;

    const record: VeterinaryCertificateRecord = {
      id,
      clinicId: activeClinic.id,
      clinicOwnerId: activeClinic.ownerId,
      petId: activePatient.petId,
      petName: activePatient.petName,
      species: activePatient.species,
      ownerName: activePatient.ownerName,
      certificateType: certType,
      title: tmpl.title,
      issueDate: todayIso,
      validUntilDate: validUntil,
      clinicalSummary: certSummary.trim(),
      verificationCode,
      issuedByName: accessHelpers.activeOperatorName,
      professionalLicense: certLicense.trim() || 'Registro profesional verificado',
    };

    await onSaveVetOp({
      id,
      opType: 'certificate',
      opDate: todayIso,
      title: `Certificado ${tmpl.title} · ${activePatient.petName}`,
      status: 'emitido',
      branchId: accessHelpers.activeBranchId || 'main',
      petId: activePatient.petId,
      ownerId: activePatient.ownerId,
      immutable: true,
      idempotencyLock: {
        operationType: 'certificate_issue',
        lockKey: buildIdempotencyLockId('certificate_issue', [id]),
        targetId: id,
      },
      payload: record,
    });

    if (onLogTimelineEvent) {
      await onLogTimelineEvent(activePatient.petId, {
        category: 'control',
        title: `${tmpl.title} (${verificationCode})`,
        date: todayIso,
        clinicName: activeClinic.name,
        facilityType: 'clinica',
        professionalName: accessHelpers.activeOperatorName,
        weightKg: '',
        severityOrDose: `Vigencia hasta ${validUntil}`,
        nextDueDate: validUntil,
        notes: `${record.clinicalSummary} | Código: ${verificationCode}`,
      });
    }

    onStatusFeedback(`Certificado clínico inmutable generado (${verificationCode}).`);
  };

  return (
    <div className="zv-vet-stack">
      <div className="zv-vet-patient-context-bar card">
        <label className="pp-label zv-vet-inline-select">
          Paciente para documentación digital
          <select
            className="pp-select"
            value={activePatient?.petId || ''}
            onChange={(e) => onSelectPatient(e.target.value)}
          >
            {patients.map((p) => (
              <option key={p.petId} value={p.petId}>
                {p.petName} ({p.species}) · Tutor: {p.ownerName}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="vet-two-col">
        {/* Consentimientos Digitales (§6.21) */}
        <section className="card" aria-labelledby="zvConsentTitle">
          <h2 id="zvConsentTitle">
            <FileSignature size={18} aria-hidden="true" /> Consentimientos informados digitales
          </h2>
          <p className="zv-vet-disclaimer">{CONSENT_LEGAL_DISCLAIMER}</p>

          {!consentAccess.allowed ? (
            <div className="zv-vet-guard-banner" role="alert">
              <ShieldAlert size={16} aria-hidden="true" />
              <span>{consentAccess.message}</span>
            </div>
          ) : activePatient ? (
            <form className="zv-vet-form-card" onSubmit={handleIssueConsent}>
              <label className="pp-label">
                Plantilla de consentimiento
                <select
                  className="pp-select"
                  value={consentType}
                  onChange={(e) => {
                    const t = e.target.value as ConsentTemplateType;
                    setConsentType(t);
                    setConsentBody(CONSENT_TEMPLATES[t].templateBody);
                  }}
                >
                  {Object.entries(CONSENT_TEMPLATES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="pp-label">
                Cláusula clínica informada
                <textarea
                  className="pp-textarea"
                  rows={3}
                  value={consentBody}
                  onChange={(e) => setConsentBody(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Nombre completo del tutor que acepta digitalmente
                <input
                  className="pp-input"
                  required
                  value={tutorSignatureName}
                  onChange={(e) => setTutorSignatureName(e.target.value)}
                  placeholder={activePatient.ownerName}
                />
              </label>
              <button type="submit" className="pp-btn">
                <Lock size={14} aria-hidden="true" /> Registrar aceptación inmutable
              </button>
            </form>
          ) : null}

          <div className="zv-vet-list">
            {consents.length === 0 ? (
              <p className="muted">No hay consentimientos emitidos aún.</p>
            ) : (
              consents.map((c) => (
                <article key={c.id} className="row">
                  <div>
                    <strong>
                      {c.petName} · {c.title}
                    </strong>
                    <small className="muted tabular-nums">
                      Aceptado por {c.acceptedByTutorName} · {c.acceptedAtIso.slice(0, 16)} · Huella: {c.verificationFingerprint}
                    </small>
                  </div>
                  <div className="controls">
                    <DocumentPreviewAction title={c.title} label="Ver consentimiento"
                      source={{ createPdf: () => consentPdf(c), fileName: c.title, scope: c.id }} />
                    <span className="zv-vet-lock-badge" title="Documento médico-legal inmutable">
                      <Lock size={13} aria-hidden="true" /> Inmutable
                    </span>
                    <button
                      type="button"
                      className="pp-btn alt"
                      onClick={() => {
                        const res = consentPdf(c);
                        triggerDownload(res.blob, res.filename);
                      }}
                    >
                      <Download size={14} aria-hidden="true" /> PDF
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
        </section>

        {/* Certificados Clínicos (§6.22) */}
        <section className="card" aria-labelledby="zvCertTitle">
          <h2 id="zvCertTitle">
            <FileCheck2 size={18} aria-hidden="true" /> Certificados clínicos veterinarios
          </h2>
          <p className="zv-vet-disclaimer">{CERTIFICATE_LEGAL_DISCLAIMER}</p>

          {!certAccess.allowed ? (
            <div className="zv-vet-guard-banner" role="alert">
              <ShieldAlert size={16} aria-hidden="true" />
              <span>{certAccess.message}</span>
            </div>
          ) : activePatient ? (
            <form className="zv-vet-form-card" onSubmit={handleIssueCertificate}>
              <label className="pp-label">
                Tipo de certificado clínico
                <select
                  className="pp-select"
                  value={certType}
                  onChange={(e) => {
                    const t = e.target.value as CertificateTemplateType;
                    setCertType(t);
                    setCertSummary(CERTIFICATE_TEMPLATES[t].defaultSummary);
                    setCertValidDays(CERTIFICATE_TEMPLATES[t].defaultValidDays);
                  }}
                >
                  {Object.entries(CERTIFICATE_TEMPLATES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.title}
                    </option>
                  ))}
                </select>
              </label>
              <div className="wizard-two-col">
                <label className="pp-label">
                  Vigencia (días)
                  <input
                    type="number"
                    min={1}
                    max={365}
                    className="pp-input"
                    value={certValidDays}
                    onChange={(e) => setCertValidDays(Number(e.target.value))}
                  />
                </label>
                <label className="pp-label">
                  Matrícula / Registro profesional
                  <input
                    className="pp-input"
                    value={certLicense}
                    onChange={(e) => setCertLicense(e.target.value)}
                    placeholder="Ej. MP 12345 COMVEZCOL"
                  />
                </label>
              </div>
              <label className="pp-label">
                Concepto clínico certificado
                <textarea
                  className="pp-textarea"
                  rows={3}
                  required
                  value={certSummary}
                  onChange={(e) => setCertSummary(e.target.value)}
                />
              </label>
              <button type="submit" className="pp-btn">
                <Plus size={15} aria-hidden="true" /> Emitir certificado verificable
              </button>
            </form>
          ) : null}

          <div className="zv-vet-list">
            {certificates.length === 0 ? (
              <p className="muted">No hay certificados clínicos emitidos.</p>
            ) : (
              certificates.map((cert) => (
                <article key={cert.id} className="row">
                  <div>
                    <strong>
                      {cert.petName} · {cert.title}
                    </strong>
                    <small className="muted tabular-nums">
                      Emisión: {cert.issueDate} · Vigencia: {cert.validUntilDate} · Código: {cert.verificationCode}
                    </small>
                  </div>
                  <div className="controls">
                    <CheckCircle2 size={15} aria-hidden="true" />
                    <DocumentPreviewAction title={cert.title} label="Ver certificado"
                      source={{ createPdf: () => buildCertificatePdfBlob(cert, activeClinic?.name || 'Establecimiento veterinario'), fileName: cert.title, scope: cert.id }} />
                    <button
                      type="button"
                      className="pp-btn alt"
                      onClick={() => {
                        const res = buildCertificatePdfBlob(
                          cert,
                          activeClinic?.name || 'Establecimiento veterinario'
                        );
                        triggerDownload(res.blob, res.filename);
                      }}
                    >
                      <Download size={14} aria-hidden="true" /> PDF
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
