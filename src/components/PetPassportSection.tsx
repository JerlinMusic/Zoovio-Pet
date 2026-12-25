import { AvatarInitial } from './AvatarInitial';
import React, { useEffect, useRef, useState } from 'react';
import {
  Ban,
  Camera,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  History,
  IdCard,
  Phone,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import {
  ACCESS_LEVEL_META,
  DEFAULT_QR_PUBLIC_VISIBILITY,
  buildPassportVerificationUrl,
  generateQrDataUrl,
  resolveEffectiveQrVisibility,
} from '../lib/passport';
import { auth } from '../lib/firebase';
import { ClinicalPermissionAlert } from './ClinicalPermissionAlert';
import { calculateAgeLabel } from '../lib/files';
import { queueWorkspaceReveal } from '../lib/workspaceViewport';
import type {
  PassportAccessLevel,
  PassportAuditLog,
  PetPassport,
  PetSpecies,
  QrAccessToken,
  QrPublicVisibility,
} from '../types/zoovioPet';

type PassportTab = 'card' | 'edit' | 'share' | 'audit';

export interface PassportEditDraft {
  breed: string;
  sex: 'Hembra' | 'Macho';
  birthDate: string;
  weightKg: string;
  microchip: string;
  neutered: boolean;
  physicalTraits: string;
  ownerDisplayName: string;
  authorizedContactNote: string;
  emergencyContactName: string;
  emergencyContactRelation: string;
  emergencyContactPhone: string;
  habitualClinicName: string;
  habitualClinicPhone: string;
  allergiesText: string;
  noKnownAllergies: boolean;
  chronicConditionsText: string;
  permanentMedicationsText: string;
}

interface PetPassportSectionProps {
  revealRequest?: number;
  petId: string;
  petName: string;
  species: PetSpecies;
  breed: string;
  sex: 'Hembra' | 'Macho';
  birthDate: string;
  weightKg?: number;
  microchip: string;
  neutered: boolean;
  photoUrl: string;
  passport: PetPassport;
  vaccinesList: string[];
  tokens: QrAccessToken[];
  auditLogs: PassportAuditLog[];
  onSavePassportEdit: (draft: PassportEditDraft) => Promise<void>;
  onCreateQrToken: (
    accessLevel: PassportAccessLevel,
    recipientLabel: string,
    expiresHours: number,
    publicVisibility?: QrPublicVisibility
  ) => Promise<QrAccessToken>;
  onRevokeQrToken: (token: QrAccessToken) => Promise<void>;
  onOpenPublicToken: (tokenId: string) => void;
  onExportFullMedicalHistoryPdf?: () => void;
  exportingFullPdf?: boolean;
  onOpenPhotoUpload?: () => void;
  canEditWeight?: boolean;
}

function parseList(raw: string): string[] {
  return raw
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 20);
}

export function PetPassportSection({
  revealRequest = 0,
  petId,
  petName,
  species,
  breed,
  sex,
  birthDate,
  weightKg,
  microchip,
  neutered,
  photoUrl,
  passport,
  vaccinesList,
  tokens,
  auditLogs,
  onSavePassportEdit,
  onCreateQrToken,
  onRevokeQrToken,
  onOpenPublicToken,
  onExportFullMedicalHistoryPdf,
  exportingFullPdf = false,
  onOpenPhotoUpload,
  canEditWeight = false,
}: PetPassportSectionProps) {
  const [tab, setTab] = useState<PassportTab>('card');
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!revealRequest) return;
    return queueWorkspaceReveal(() => titleRef.current, true, undefined, true);
  }, [revealRequest]);
  const [feedback, setFeedback] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // QR generator form state
  const [accessLevel, setAccessLevel] = useState<PassportAccessLevel>('publico_limitado');
  const [recipientLabel, setRecipientLabel] = useState('');
  const [expiresHours, setExpiresHours] = useState<number>(168);
  const [publicVisibility, setPublicVisibility] = useState<QrPublicVisibility>(() =>
    resolveEffectiveQrVisibility(passport.publicVisibility || DEFAULT_QR_PUBLIC_VISIBILITY)
  );
  const [creatingQr, setCreatingQr] = useState(false);
  const [pdfAction, setPdfAction] = useState<'download' | 'print' | null>(null);
  const [printPreview, setPrintPreview] = useState<{ petId: string; url: string } | null>(null);
  const pdfJob = useRef(0);
  useEffect(() => () => { pdfJob.current += 1; }, [petId]);
  useEffect(() => {
    setPdfAction(null);
    setPrintPreview(null);
  }, [petId]);
  useEffect(() => () => {
    if (printPreview) URL.revokeObjectURL(printPreview.url);
  }, [printPreview]);
  const [qrPreviews, setQrPreviews] = useState<Record<string, string>>({});

  // Editable passport form state
  const [editDraft, setEditDraft] = useState<PassportEditDraft>(() => ({
    breed: breed === 'Por completar' ? '' : breed,
    sex,
    birthDate: birthDate === 'Sin fecha' ? '' : birthDate,
    weightKg: weightKg ? String(weightKg) : '',
    microchip,
    neutered,
    physicalTraits: passport.physicalTraits,
    ownerDisplayName: passport.ownerDisplayName,
    authorizedContactNote: passport.authorizedContactNote,
    emergencyContactName: passport.emergencyContactName,
    emergencyContactRelation: passport.emergencyContactRelation,
    emergencyContactPhone: passport.emergencyContactPhone,
    habitualClinicName: passport.habitualClinicName,
    habitualClinicPhone: passport.habitualClinicPhone,
    allergiesText: passport.allergies.join(', '),
    noKnownAllergies: passport.noKnownAllergies,
    chronicConditionsText: passport.chronicConditions.join(', '),
    permanentMedicationsText: passport.permanentMedications.join(', '),
  }));

  useEffect(() => {
    setEditDraft({
      breed: breed === 'Por completar' ? '' : breed,
      sex,
      birthDate: birthDate === 'Sin fecha' ? '' : birthDate,
      weightKg: weightKg ? String(weightKg) : '',
      microchip,
      neutered,
      physicalTraits: passport.physicalTraits,
      ownerDisplayName: passport.ownerDisplayName,
      authorizedContactNote: passport.authorizedContactNote,
      emergencyContactName: passport.emergencyContactName,
      emergencyContactRelation: passport.emergencyContactRelation,
      emergencyContactPhone: passport.emergencyContactPhone,
      habitualClinicName: passport.habitualClinicName,
      habitualClinicPhone: passport.habitualClinicPhone,
      allergiesText: passport.allergies.join(', '),
      noKnownAllergies: passport.noKnownAllergies,
      chronicConditionsText: passport.chronicConditions.join(', '),
      permanentMedicationsText: passport.permanentMedications.join(', '),
    });
  }, [petId, breed, sex, birthDate, weightKg, microchip, neutered, passport]);

  const activeTokens = tokens.filter(
    (t) => !t.revoked && new Date(t.expiresAtIso).getTime() > Date.now()
  );

  // Render QR preview for the newest active token automatically
  useEffect(() => {
    let cancelled = false;
    const targetToken = activeTokens[0];
    if (!targetToken) return;
    if (qrPreviews[targetToken.tokenId]) return;

    const url = buildPassportVerificationUrl(targetToken.tokenId);
    void generateQrDataUrl(url).then((dataUrl) => {
      if (!cancelled) {
        setQrPreviews((prev) => ({ ...prev, [targetToken.tokenId]: dataUrl }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeTokens, qrPreviews]);

  // Also generate QR preview for any token shown in share tab
  const ensureTokenQr = async (tokenId: string): Promise<string> => {
    if (qrPreviews[tokenId]) return qrPreviews[tokenId];
    const dataUrl = await generateQrDataUrl(buildPassportVerificationUrl(tokenId));
    setQrPreviews((prev) => ({ ...prev, [tokenId]: dataUrl }));
    return dataUrl;
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    const effectiveDraft: PassportEditDraft = canEditWeight
      ? editDraft
      : { ...editDraft, weightKg: weightKg ? String(weightKg) : '' };
    if (canEditWeight && effectiveDraft.weightKg.trim()) {
      const w = Number(effectiveDraft.weightKg.trim().replace(',', '.'));
      if (!Number.isFinite(w) || w <= 0 || w > 250) {
        setFeedback('El peso debe ser un número entre 0.01 y 250 kg.');
        return;
      }
    }
    setSavingEdit(true);
    try {
      await onSavePassportEdit(effectiveDraft);
      setFeedback('Identificación y perfil actualizados. Cambio registrado en la bitácora.');
      setTab('card');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'No se pudo actualizar la identificación.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleGenerateQr = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingQr(true);
    setFeedback('');
    try {
      const created = await onCreateQrToken(
        accessLevel,
        recipientLabel,
        expiresHours,
        accessLevel === 'publico_limitado' ? publicVisibility : undefined
      );
      await ensureTokenQr(created.tokenId);
      setRecipientLabel('');
      setFeedback(
        `Enlace QR seguro generado (${ACCESS_LEVEL_META[accessLevel].shortLabel}). No expone datos en el texto del QR.`
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'No se pudo generar el enlace QR.');
    } finally {
      setCreatingQr(false);
    }
  };

  const handlePassportPdf = async (action: 'download' | 'print') => {
    if (pdfAction) return;
    const job = ++pdfJob.current;
    const uidAtStart = auth.currentUser?.uid;
    setPdfAction(action);
    setFeedback('');
    setPrintPreview(null);
    let viewer: Window | null = null;
    let viewerNavigated = false;
    try {
      // Reserve a viewer in the click gesture, before loading the PDF generator.
      if (action === 'print') {
        try {
          viewer = window.open('', '_blank');
          if (viewer) viewer.opener = null;
        } catch {
          viewer?.close();
          viewer = null;
        }
      }
      let qrDataUrl = activeTokens[0] ? qrPreviews[activeTokens[0].tokenId] : undefined;
      let verificationUrl: string | undefined;

      if (activeTokens[0]) {
        verificationUrl = buildPassportVerificationUrl(activeTokens[0].tokenId);
        if (!qrDataUrl) {
          qrDataUrl = await ensureTokenQr(activeTokens[0].tokenId);
        }
      }

      const emergencyLine = [
        passport.emergencyContactName,
        passport.emergencyContactRelation ? `(${passport.emergencyContactRelation})` : '',
        passport.emergencyContactPhone,
      ]
        .filter(Boolean)
        .join(' ');

      const clinicLine = [passport.habitualClinicName, passport.habitualClinicPhone]
        .filter(Boolean)
        .join(' · ');

      const { buildPetPassportPdf } = await import('../lib/pdfExport');
      if (auth.currentUser?.uid !== uidAtStart || pdfJob.current !== job) return;
      const { blob, filename } = buildPetPassportPdf({
        petName,
        speciesLabel: species === 'Otro' ? 'Otra' : species,
        breed: breed === 'Por completar' ? '' : breed,
        sex,
        birthDate: birthDate === 'Sin fecha' ? '' : birthDate,
        weightKg,
        microchip,
        photoUrl,
        passportCode: passport.passportCode,
        physicalTraits: passport.physicalTraits,
        ownerDisplayName: passport.ownerDisplayName,
        authorizedContactNote: passport.authorizedContactNote,
        emergencyContactLine: emergencyLine,
        habitualClinicLine: clinicLine,
        allergies: passport.allergies,
        noKnownAllergies: passport.noKnownAllergies,
        chronicConditions: passport.chronicConditions,
        permanentMedications: passport.permanentMedications,
        vaccines: vaccinesList,
        qrDataUrl,
        verificationUrl,
      }, { print: action === 'print' });

      const url = URL.createObjectURL(blob);
      if (action === 'print') {
        if (viewer && !viewer.closed) {
          try {
            viewer.location.replace(url);
            viewerNavigated = true;
          } catch { /* Fall back to the visible document link. */ }
        }
        if (viewerNavigated) {
          window.setTimeout(() => URL.revokeObjectURL(url), 5 * 60_000);
          setFeedback('Si no aparece el diálogo, elige Imprimir en el visor del PDF.');
        } else {
          setPrintPreview({ petId, url });
          setFeedback('Abre el PDF y elige Imprimir en el visor.');
        }
      } else {
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1200);
        setFeedback('Identificación QR descargada.');
      }
    } catch {
      if (pdfJob.current === job) setFeedback('No se pudo generar el PDF de identificación. Intenta de nuevo.');
    } finally {
      if (viewer && !viewerNavigated && !viewer.closed) viewer.close();
      if (pdfJob.current === job) setPdfAction(null);
    }
  };

  const primaryToken = activeTokens[0];
  const primaryQrUrl = primaryToken ? qrPreviews[primaryToken.tokenId] : '';

  const emergencySummary = [
    passport.emergencyContactName,
    passport.emergencyContactRelation ? `(${passport.emergencyContactRelation})` : '',
    passport.emergencyContactPhone,
  ]
    .filter(Boolean)
    .join(' ');

  const clinicSummary = [passport.habitualClinicName, passport.habitualClinicPhone]
    .filter(Boolean)
    .join(' · ');

  return (
    <section className="card passport-section" aria-labelledby="passportTitle">
      <div className="bar">
        <div>
          <h2 id="passportTitle" ref={titleRef} tabIndex={-1}>Pasaporte digital inteligente de {petName}</h2>
          <p className="muted passport-code-line">
            ID único: <strong className="tabular-nums">{passport.passportCode}</strong> · Última modificación:{' '}
            {passport.lastModifiedByName}
          </p>
        </div>
        <div className="controls">
          {onExportFullMedicalHistoryPdf ? (
            <button
              type="button"
              className="pp-btn alt"
              disabled={exportingFullPdf}
              onClick={onExportFullMedicalHistoryPdf}
            >
              <FileText size={16} aria-hidden="true" />
              {exportingFullPdf ? 'Generando PDF…' : 'Exportar historial médico PDF'}
            </button>
          ) : null}
        </div>
      </div>

      <div className="passport-tabs" role="tablist" aria-label="Secciones de Identificación QR">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'card'}
          className={`pp-btn ${tab === 'card' ? '' : 'alt'}`}
          onClick={() => setTab('card')}
        >
          <IdCard size={16} aria-hidden="true" />
          Identificación QR
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'edit'}
          className={`pp-btn ${tab === 'edit' ? '' : 'alt'}`}
          onClick={() => setTab('edit')}
        >
          Editar datos
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'share'}
          className={`pp-btn ${tab === 'share' ? '' : 'alt'}`}
          onClick={() => setTab('share')}
        >
          <QrCode size={16} aria-hidden="true" />
          Compartir y QR ({activeTokens.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'audit'}
          className={`pp-btn ${tab === 'audit' ? '' : 'alt'}`}
          onClick={() => setTab('audit')}
        >
          <History size={16} aria-hidden="true" />
          Historial de cambios ({auditLogs.length})
        </button>
      </div>

      {feedback ? (
        <p className="quick-summary-status" role="status">
          {feedback}
        </p>
      ) : null}

      {tab === 'card' ? (
        <div className="passport-card-tab-panel space-y-5">
          {(() => {
            const pillars = [
              {
                id: 'id',
                label: 'Identificación',
                ready: Boolean(breed && breed !== 'Por completar' && (microchip || passport.physicalTraits)),
                detail: microchip ? `Microchip ${microchip}` : 'Microchip opcional pendiente',
                action: () => setTab('edit'),
              },
              {
                id: 'vax',
                label: 'Vacunación',
                ready: vaccinesList.length > 0,
                detail: vaccinesList.length > 0 ? `${vaccinesList.length} registrada${vaccinesList.length === 1 ? '' : 's'}` : 'Sin vacunas aún',
                action: () => setTab('card'),
              },
              {
                id: 'bg',
                label: 'Alergias y antecedentes',
                ready: passport.allergies.length > 0 || passport.noKnownAllergies || passport.chronicConditions.length > 0,
                detail: passport.allergies.length > 0
                  ? `${passport.allergies.length} alergia${passport.allergies.length === 1 ? '' : 's'}`
                  : passport.noKnownAllergies
                  ? 'Sin alergias conocidas'
                  : 'Por confirmar',
                action: () => setTab('edit'),
              },
              {
                id: 'emg',
                label: 'Contacto emergencia',
                ready: Boolean(passport.emergencyContactPhone || passport.emergencyContactName),
                detail: passport.emergencyContactPhone || passport.emergencyContactName || 'Sin contacto',
                action: () => setTab('edit'),
              },
              {
                id: 'hist',
                label: 'Historial autorizado QR',
                ready: activeTokens.length > 0,
                detail: activeTokens.length > 0
                  ? `${activeTokens.length} enlace${activeTokens.length === 1 ? '' : 's'} activo${activeTokens.length === 1 ? '' : 's'}`
                  : 'Sin QR activo',
                action: () => setTab('share'),
              },
            ];
            const readyCount = pillars.filter((p) => p.ready).length;
            const emergencyDigits = (passport.emergencyContactPhone || '').replace(/[^\d+]/g, '');
            return (
              <div className="rounded-xl border border-slate-200/85 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-medium text-[#520077] dark:text-[#c9b4ff]">
                      Identidad digital verificable
                    </div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                      {readyCount} de 5 secciones completas del pasaporte digital
                    </p>
                  </div>
                  {emergencyDigits ? (
                    <a
                      href={`tel:${emergencyDigits}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white transition-colors whitespace-nowrap shrink-0"
                    >
                      <Phone size={13} aria-hidden="true" />
                      Llamar emergencia
                    </a>
                  ) : null}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                  {pillars.map((pillar) => (
                    <button
                      key={pillar.id}
                      type="button"
                      onClick={pillar.action}
                      className="text-left rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 hover:border-[#520077]/45 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-900 dark:text-slate-100">
                        <CheckCircle2
                          size={13}
                          aria-hidden="true"
                          className={
                            pillar.ready
                              ? 'text-emerald-600 dark:text-emerald-400 shrink-0'
                              : 'text-slate-300 dark:text-slate-600 shrink-0'
                          }
                        />
                        <span className="truncate">{pillar.label}</span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                        {pillar.detail}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}

          <div className="passport-grid">
          <div className="passport-id-card">
            <div className="passport-identity-header">
              {photoUrl ? (
                <img src={photoUrl} alt={`Foto de ${petName}`} className="passport-photo" />
              ) : (
                <div className="passport-photo-placeholder" aria-hidden="true">
                  <AvatarInitial name={petName} />
                </div>
              )}
              <div>
                <h3 className="passport-pet-name">{petName}</h3>
                <p className="muted passport-id-sub">
                  {species === 'Otro' ? 'Otra' : species} · {breed || 'Raza pendiente'} · {sex}
                </p>
                <p className="muted passport-id-sub tabular-nums">
                  {calculateAgeLabel(birthDate)} · {weightKg ? `${weightKg} kg` : 'Peso pendiente'} ·{' '}
                  {neutered ? 'Esterilizado' : 'No esterilizado'}
                </p>
                {onOpenPhotoUpload ? (
                  <button
                    type="button"
                    className="pp-btn alt passport-photo-trigger"
                    onClick={onOpenPhotoUpload}
                  >
                    <Camera size={14} aria-hidden="true" />
                    Subir foto
                  </button>
                ) : null}
              </div>
            </div>

            <dl className="passport-dl">
              <div>
                <dt>Microchip / Registro</dt>
                <dd className="tabular-nums">{microchip || 'Sin microchip registrado'}</dd>
              </div>
              <div>
                <dt>Señas físicas distintivas</dt>
                <dd>{passport.physicalTraits || 'No registradas'}</dd>
              </div>
              <div>
                <dt>Propietario y contacto autorizado</dt>
                <dd>
                  {[passport.ownerDisplayName, passport.authorizedContactNote]
                    .filter(Boolean)
                    .join(' · ') || 'No especificado'}
                </dd>
              </div>
              <div>
                <dt>Contacto de emergencia</dt>
                <dd>{emergencySummary || 'Pendiente por definir'}</dd>
              </div>
              <div>
                <dt>Veterinaria habitual</dt>
                <dd>{clinicSummary || 'Pendiente por definir'}</dd>
              </div>
            </dl>
          </div>

          <div className="passport-clinical-col">
            <div className="passport-info-box">
              <h3>Alergias, condiciones y medicamentos</h3>
              <p>
                <strong>Alergias:</strong>{' '}
                {passport.allergies.length > 0
                  ? passport.allergies.join(', ')
                  : passport.noKnownAllergies
                  ? 'Sin alergias conocidas declaradas'
                  : 'Pendiente por confirmar'}
              </p>
              <p>
                <strong>Enfermedades crónicas:</strong>{' '}
                {passport.chronicConditions.length > 0
                  ? passport.chronicConditions.join(', ')
                  : 'Ninguna registrada'}
              </p>
              <p>
                <strong>Medicamentos permanentes:</strong>{' '}
                {passport.permanentMedications.length > 0
                  ? passport.permanentMedications.join(', ')
                  : 'Ninguno registrado'}
              </p>
            </div>

            <div className="passport-info-box">
              <h3>Vacunas registradas ({vaccinesList.length})</h3>
              {vaccinesList.length === 0 ? (
                <p className="muted">No hay vacunas registradas aún.</p>
              ) : (
                <ul className="passport-list">
                  {vaccinesList.map((v, i) => (
                    <li key={`${v}-${i}`}>{v}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="passport-qr-preview-box">
              {primaryToken && primaryQrUrl ? (
                <>
                  <img
                    src={primaryQrUrl}
                    alt={`Código QR de verificación para ${petName}`}
                    className="passport-qr-img"
                  />
                  <div>
                    <strong>QR activo ({ACCESS_LEVEL_META[primaryToken.accessLevel].shortLabel})</strong>
                    <p className="muted passport-qr-note">
                      Apunta a una URL de verificación con token revocable. No almacena información clínica en el QR.
                    </p>
                    <div className="controls">
                      <button
                        type="button"
                        className="pp-btn alt"
                        onClick={() => onOpenPublicToken(primaryToken.tokenId)}
                      >
                        <ExternalLink size={15} aria-hidden="true" />
                        Ver vista QR
                      </button>
                      <button
                        type="button"
                        className="pp-btn alt"
                        onClick={() => setTab('share')}
                      >
                        Gestionar enlaces
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div>
                  <strong>Sin enlace QR activo</strong>
                  <p className="muted">
                    Genera un código QR seguro con nivel de acceso controlado (público limitado, cuidadores o veterinario).
                  </p>
                  <button type="button" className="pp-btn" onClick={() => setTab('share')}>
                    <QrCode size={16} aria-hidden="true" />
                    Generar código QR
                  </button>
                </div>
              )}
            </div>
          </div>
          </div>

          <div className="passport-download-footer">
            <div>
              <strong>Identificación QR en PDF</strong>
              <p className="muted">
                Imprime o descarga el mismo PDF con la identificación, vacunas, alergias y contactos de emergencia de {petName}.
              </p>
            </div>
            <div className="controls">
              <button
                type="button"
                className="pp-btn alt"
                disabled={Boolean(pdfAction)}
                onClick={() => void handlePassportPdf('print')}
              >
                {pdfAction === 'print' ? 'Preparando impresión…' : 'Imprimir pasaporte'}
              </button>
              <button
                type="button"
                id="downloadPassportPdfBtn"
                className="pp-btn"
                disabled={Boolean(pdfAction)}
                onClick={() => void handlePassportPdf('download')}
              >
                <Download size={16} aria-hidden="true" />
                {pdfAction === 'download' ? 'Preparando PDF…' : 'Descargar PDF'}
              </button>
              {printPreview?.petId === petId && (
                <a className="pp-btn alt" href={printPreview.url} target="_blank" rel="noopener noreferrer">
                  Abrir PDF para imprimir
                </a>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {tab === 'edit' ? (
        <form onSubmit={(e) => void handleSaveEdit(e)} className="passport-edit-form">
          <div className="wizard-two-col">
            <label className="pp-label">
              Raza o tipo
              <input
                className="pp-input"
                maxLength={80}
                value={editDraft.breed}
                onChange={(e) => setEditDraft((p) => ({ ...p, breed: e.target.value }))}
              />
            </label>
            <label className="pp-label">
              Sexo
              <select
                className="pp-select"
                value={editDraft.sex}
                onChange={(e) =>
                  setEditDraft((p) => ({ ...p, sex: e.target.value as 'Hembra' | 'Macho' }))
                }
              >
                <option value="Hembra">Hembra</option>
                <option value="Macho">Macho</option>
              </select>
            </label>
          </div>

          <div className="wizard-two-col">
            <label className="pp-label">
              Nacimiento aproximado
              <input
                className="pp-input"
                type="month"
                value={editDraft.birthDate}
                onChange={(e) => setEditDraft((p) => ({ ...p, birthDate: e.target.value }))}
              />
            </label>
            <label className="pp-label">
              Peso actual (kg)
              <input
                className={`pp-input${!canEditWeight ? ' is-permission-locked' : ''}`}
                type="number"
                step="0.01"
                min="0.01"
                max="250"
                disabled={!canEditWeight}
                readOnly={!canEditWeight}
                placeholder={canEditWeight ? 'Ej. 12.5' : 'Solo clínica veterinaria'}
                value={editDraft.weightKg}
                onChange={(e) => {
                  if (!canEditWeight) return;
                  setEditDraft((p) => ({ ...p, weightKg: e.target.value }));
                }}
              />
              {!canEditWeight ? (
                <ClinicalPermissionAlert
                  compact
                  title="Peso bloqueado para propietarios"
                  message="Solo las clínicas veterinarias autorizadas pueden registrar o actualizar el peso."
                />
              ) : null}
            </label>
          </div>

          <div className="wizard-two-col">
            <label className="pp-label">
              Número de microchip
              <input
                className="pp-input"
                maxLength={40}
                value={editDraft.microchip}
                onChange={(e) => setEditDraft((p) => ({ ...p, microchip: e.target.value }))}
              />
            </label>
            <label className="pp-label">
              Señas físicas
              <input
                className="pp-input"
                maxLength={240}
                value={editDraft.physicalTraits}
                onChange={(e) => setEditDraft((p) => ({ ...p, physicalTraits: e.target.value }))}
              />
            </label>
          </div>

          <label className="wizard-checkbox-row">
            <input
              type="checkbox"
              checked={editDraft.neutered}
              onChange={(e) => setEditDraft((p) => ({ ...p, neutered: e.target.checked }))}
            />
            <span>Mascota esterilizada / castrada</span>
          </label>

          <div className="wizard-two-col">
            <label className="pp-label">
              Nombre del propietario / tutor
              <input
                className="pp-input"
                maxLength={80}
                value={editDraft.ownerDisplayName}
                onChange={(e) =>
                  setEditDraft((p) => ({ ...p, ownerDisplayName: e.target.value }))
                }
              />
            </label>
            <label className="pp-label">
              Contacto autorizado para vista pública/cuidador
              <input
                className="pp-input"
                maxLength={200}
                placeholder="Ej. Tel. 310 555 0142 (WhatsApp)"
                value={editDraft.authorizedContactNote}
                onChange={(e) =>
                  setEditDraft((p) => ({ ...p, authorizedContactNote: e.target.value }))
                }
              />
            </label>
          </div>

          <div className="wizard-two-col">
            <label className="pp-label">
              Contacto de emergencia (nombre)
              <input
                className="pp-input"
                maxLength={80}
                value={editDraft.emergencyContactName}
                onChange={(e) =>
                  setEditDraft((p) => ({ ...p, emergencyContactName: e.target.value }))
                }
              />
            </label>
            <label className="pp-label">
              Parentesco o rol de emergencia
              <input
                className="pp-input"
                maxLength={60}
                placeholder="Ej. Hermano / Cuidadora"
                value={editDraft.emergencyContactRelation}
                onChange={(e) =>
                  setEditDraft((p) => ({ ...p, emergencyContactRelation: e.target.value }))
                }
              />
            </label>
          </div>

          <div className="wizard-two-col">
            <label className="pp-label">
              Teléfono de emergencia
              <input
                className="pp-input"
                maxLength={40}
                value={editDraft.emergencyContactPhone}
                onChange={(e) =>
                  setEditDraft((p) => ({ ...p, emergencyContactPhone: e.target.value }))
                }
              />
            </label>
            <label className="pp-label">
              Veterinaria habitual y teléfono
              <div className="wizard-two-col">
                <input
                  className="pp-input"
                  maxLength={120}
                  placeholder="Nombre clínica"
                  value={editDraft.habitualClinicName}
                  onChange={(e) =>
                    setEditDraft((p) => ({ ...p, habitualClinicName: e.target.value }))
                  }
                />
                <input
                  className="pp-input"
                  maxLength={60}
                  placeholder="Teléfono"
                  value={editDraft.habitualClinicPhone}
                  onChange={(e) =>
                    setEditDraft((p) => ({ ...p, habitualClinicPhone: e.target.value }))
                  }
                />
              </div>
            </label>
          </div>

          <label className="wizard-checkbox-row">
            <input
              type="checkbox"
              checked={editDraft.noKnownAllergies}
              onChange={(e) =>
                setEditDraft((p) => ({ ...p, noKnownAllergies: e.target.checked }))
              }
            />
            <span>Sin alergias conocidas</span>
          </label>

          {!editDraft.noKnownAllergies ? (
            <label className="pp-label">
              Alergias (separadas por coma)
              <input
                className="pp-input"
                value={editDraft.allergiesText}
                onChange={(e) => setEditDraft((p) => ({ ...p, allergiesText: e.target.value }))}
              />
            </label>
          ) : null}

          <div className="wizard-two-col">
            <label className="pp-label">
              Enfermedades crónicas (separadas por coma)
              <input
                className="pp-input"
                value={editDraft.chronicConditionsText}
                onChange={(e) =>
                  setEditDraft((p) => ({ ...p, chronicConditionsText: e.target.value }))
                }
              />
            </label>
            <label className="pp-label">
              Medicamentos permanentes (separados por coma)
              <input
                className="pp-input"
                value={editDraft.permanentMedicationsText}
                onChange={(e) =>
                  setEditDraft((p) => ({ ...p, permanentMedicationsText: e.target.value }))
                }
              />
            </label>
          </div>

          <div className="controls dialog-actions-spaced">
            <button type="submit" className="pp-btn" disabled={savingEdit}>
              {savingEdit ? 'Guardando identificación…' : 'Guardar identificación'}
            </button>
            <button type="button" className="pp-btn alt" onClick={() => setTab('card')}>
              Volver a Identificación QR
            </button>
          </div>
        </form>
      ) : null}

      {tab === 'share' ? (
        <div className="passport-share-wrap">
          <form onSubmit={(e) => void handleGenerateQr(e)} className="passport-share-form">
            <h3>Crear enlace QR temporal</h3>
            <p className="muted">
              Cualquiera con un enlace vigente puede consultar la información incluida en el nivel elegido, incluso si alguien se lo reenvía. Comparte los niveles ampliados solo con personas de confianza. Puedes revocar el enlace en cualquier momento.
            </p>

            <div className="wizard-two-col">
              <label className="pp-label">
                Nivel de acceso
                <select
                  className="pp-select"
                  value={accessLevel}
                  onChange={(e) => setAccessLevel(e.target.value as PassportAccessLevel)}
                >
                  <option value="publico_limitado">Público limitado (emergencia / identificación)</option>
                  <option value="cuidador">Propietario y cuidadores</option>
                  <option value="veterinario">Veterinario autorizado</option>
                </select>
              </label>

              <label className="pp-label">
                Vigencia del enlace
                <select
                  className="pp-select"
                  value={expiresHours}
                  onChange={(e) => setExpiresHours(Number(e.target.value))}
                >
                  <option value={24}>24 horas</option>
                  <option value={168}>7 días</option>
                  <option value={720}>30 días</option>
                </select>
              </label>
            </div>

            <p className="muted access-level-desc">
              <ShieldCheck size={15} aria-hidden="true" />{' '}
              {ACCESS_LEVEL_META[accessLevel].description}
            </p>

            <label className="pp-label">
              Destinatario o propósito (opcional)
              <input
                className="pp-input"
                maxLength={100}
                placeholder="Ej. Guardería Huellas o Dra. Camila"
                value={recipientLabel}
                onChange={(e) => setRecipientLabel(e.target.value)}
              />
            </label>

            {accessLevel === 'publico_limitado' ? (
              <div className="zp-checkbox-stack" role="group" aria-label="Campos visibles en enlace público limitado">
                <span className="pp-label">Privacidad del enlace público (qué ve quien escanea el QR):</span>
                <label className="wizard-checkbox-row">
                  <input
                    type="checkbox"
                    checked={publicVisibility.showPhoto}
                    onChange={(e) =>
                      setPublicVisibility((prev) => ({ ...prev, showPhoto: e.target.checked }))
                    }
                  />
                  <span>Mostrar fotografía de {petName}</span>
                </label>
                <label className="wizard-checkbox-row">
                  <input
                    type="checkbox"
                    checked={publicVisibility.showPhysicalTraits}
                    onChange={(e) =>
                      setPublicVisibility((prev) => ({ ...prev, showPhysicalTraits: e.target.checked }))
                    }
                  />
                  <span>Mostrar señas físicas</span>
                </label>
                <label className="wizard-checkbox-row">
                  <input
                    type="checkbox"
                    checked={publicVisibility.showEmergencyContact}
                    onChange={(e) =>
                      setPublicVisibility((prev) => ({ ...prev, showEmergencyContact: e.target.checked }))
                    }
                  />
                  <span>Mostrar contacto de emergencia autorizado</span>
                </label>
                <label className="wizard-checkbox-row">
                  <input
                    type="checkbox"
                    checked={publicVisibility.showAllergies}
                    onChange={(e) =>
                      setPublicVisibility((prev) => ({ ...prev, showAllergies: e.target.checked }))
                    }
                  />
                  <span>Mostrar alertas de alergias críticas</span>
                </label>
                <label className="wizard-checkbox-row">
                  <input
                    type="checkbox"
                    checked={publicVisibility.showHabitualClinic}
                    onChange={(e) =>
                      setPublicVisibility((prev) => ({ ...prev, showHabitualClinic: e.target.checked }))
                    }
                  />
                  <span>Mostrar clínica habitual</span>
                </label>
              </div>
            ) : null}

            <details className="passport-qr-checklist">
              <summary>Ver qué datos mostrará este QR</summary>
              {accessLevel === 'publico_limitado' ? (
                <div>
                  <p>{petName} · {species}. Cualquiera con el enlace vigente puede ver estos datos.</p>
                  <ul>
                    {publicVisibility.showPhoto && <li>Fotografía, si está registrada</li>}
                    {publicVisibility.showPhysicalTraits && <li>Señas físicas, si están registradas</li>}
                    {publicVisibility.showEmergencyContact && <li>Contacto de emergencia autorizado, si está registrado</li>}
                    {publicVisibility.showAllergies && <li>Alergias registradas</li>}
                    {publicVisibility.showHabitualClinic && <li>Clínica habitual, si está registrada</li>}
                  </ul>
                  <p className="muted">No se muestran consultas, tratamientos, vacunas ni microchip.</p>
                </div>
              ) : (
                <p className="muted">Vista ampliada: {ACCESS_LEVEL_META[accessLevel].description} Quien abra el enlace deberá iniciar sesión con una cuenta verificada. No lo compartas si no quieres que otra persona lo vea.</p>
              )}
            </details>

            <button type="submit" className="pp-btn" disabled={creatingQr}>
              <QrCode size={16} aria-hidden="true" />
              {creatingQr ? 'Generando QR…' : 'Generar enlace y código QR'}
            </button>
          </form>

          <div className="passport-tokens-list">
            <h3>Enlaces y códigos QR emitidos ({tokens.length})</h3>
            {tokens.length === 0 ? (
              <p className="muted">Todavía no has generado códigos QR para {petName}.</p>
            ) : (
              tokens.map((tok) => {
                const isExpired = new Date(tok.expiresAtIso).getTime() <= Date.now();
                const isRevoked = tok.revoked;
                const url = buildPassportVerificationUrl(tok.tokenId);
                const qrImg = qrPreviews[tok.tokenId];

                return (
                  <article key={tok.tokenId} className="row passport-token-row">
                    <div>
                      <strong>
                        {tok.recipientLabel} · {ACCESS_LEVEL_META[tok.accessLevel].shortLabel}
                      </strong>
                      <small className="tabular-nums">
                        Estado:{' '}
                        {isRevoked
                          ? 'Revocado'
                          : isExpired
                          ? 'Vencido'
                          : 'Activo'} · Expira:{' '}
                        {new Date(tok.expiresAtIso).toLocaleString('es-CO')}
                        {typeof tok.scanCount === 'number' && tok.scanCount > 0
                          ? ` · Escaneos: ${tok.scanCount}`
                          : ''}
                      </small>
                    </div>
                    <div className="controls">
                      {!isRevoked && !isExpired ? (
                        <>
                          <button
                            type="button"
                            className="pp-btn alt"
                            onClick={() => onOpenPublicToken(tok.tokenId)}
                          >
                            <ExternalLink size={15} aria-hidden="true" />
                            Abrir vista
                          </button>
                          <button
                            type="button"
                            className="pp-btn alt"
                            onClick={() => {
                              void navigator.clipboard?.writeText(url);
                              setFeedback('Enlace de verificación copiado al portapapeles.');
                            }}
                          >
                            <Copy size={15} aria-hidden="true" />
                            Copiar enlace
                          </button>
                          <button
                            type="button"
                            className="pp-btn alt"
                            onClick={() => {
                              void ensureTokenQr(tok.tokenId).then((img) => {
                                const a = document.createElement('a');
                                a.href = img;
                                a.download = `Zoovio-Pet-QR-${petName.toLowerCase()}.png`;
                                a.click();
                              });
                            }}
                          >
                            <Download size={15} aria-hidden="true" />
                            PNG
                          </button>
                          {qrImg ? (
                            <img src={qrImg} alt="QR" className="passport-mini-qr" />
                          ) : null}
                          <button
                            type="button"
                            className="pp-btn alt"
                            onClick={() => void onRevokeQrToken(tok)}
                          >
                            <Ban size={15} aria-hidden="true" />
                            Revocar
                          </button>
                        </>
                      ) : null}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      ) : null}

      {tab === 'audit' ? (
        <div className="passport-audit-list">
          <h3>Historial de modificaciones del expediente y la identificación</h3>
          {auditLogs.length === 0 ? (
            <p className="muted">
              Aún no hay modificaciones registradas en esta sesión para {petName}.
            </p>
          ) : (
            auditLogs.map((log) => (
              <article key={log.id} className="row">
                <div>
                  <strong>{log.targetLabel}</strong>
                  <small>
                    Autor: {log.actorName} · Acción: {log.action.replace(/_/g, ' ')}
                    {log.createdAtIso
                      ? ` · ${new Date(log.createdAtIso).toLocaleString('es-CO')}`
                      : ''}
                  </small>
                  {log.details ? <p className="visit-notes">{log.details}</p> : null}
                </div>
              </article>
            ))
          )}
        </div>
      ) : null}
    </section>
  );
}

export { parseList as parsePassportCommaList };
