import { DocumentPreviewAction } from '../DocumentPreviewAction';
import { InvoicesPanel } from '../invoices/InvoicesPanel';
import { formatClinicalDate } from '../../lib/zoovioDesign';
import { DocumentPreviewModal } from '../DocumentPreviewModal';
import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  FileArchive,
  FolderLock,
  Plus,
  Search,
  Settings2,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  downloadOwnerVaultFileBlob,
  processUploadedFile,
  uploadOwnerVaultFile,
  validateOwnerVaultFile,
} from '../../lib/files';
import {
  filterUnifiedVaultItems,
  parseEntryPayload,
  type InsurancePolicyPayload,
  type OwnerDocumentPayload,
  type UnifiedVaultFilterItem,
} from '../../lib/zoovioPet';
import { downloadPublishedLabResult, loadPublishedLabResults, type PublishedLabResult } from '../../lib/publishedLabResultsClient';
import type {
  OwnerPetEntry,
  OwnerPrivacySettings,
  PetDocument,
} from '../../types/zoovioPet';

interface DocumentsInsurancePrivacySectionProps {
  petId: string;
  petName: string;
  userId: string;
  isCloudMode: boolean;
  clinicalDocs: PetDocument[];
  getIdToken?: () => Promise<string | undefined>;
  ownerEntries: OwnerPetEntry[];
  privacySettings: OwnerPrivacySettings;
  onSaveInsurancePolicy: (
    petId: string,
    payload: InsurancePolicyPayload
  ) => Promise<void>;
  onSaveOwnerVaultDocument: (
    petId: string,
    date: string,
    title: string,
    payload: OwnerDocumentPayload
  ) => Promise<void>;
  onDeleteOwnerEntry: (entryId: string, storagePath?: string) => Promise<void>;
  onSavePrivacySettings: (patch: Partial<OwnerPrivacySettings>) => Promise<void>;
  onExportFullPortabilityJson: () => void;
}

const DOC_CATEGORY_LABELS: Record<OwnerDocumentPayload['category'], string> = {
  carnet: 'Carné o identificación',
  certificado_viaje: 'Certificado de viaje / aduana',
  poliza_seguro: 'Póliza de seguro / medicina prepagada',
  recibo: 'Factura o recibo veterinario',
  resultado: 'Soporte o examen adjunto',
  otro: 'Otro documento del tutor',
};

export function DocumentsInsurancePrivacySection({
  petId,
  petName,
  userId,
  isCloudMode,
  clinicalDocs,
  getIdToken,
  ownerEntries,
  privacySettings,
  onSaveInsurancePolicy,
  onSaveOwnerVaultDocument,
  onDeleteOwnerEntry,
  onSavePrivacySettings,
  onExportFullPortabilityJson,
}: DocumentsInsurancePrivacySectionProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [feedback, setFeedback] = useState('');
  const savingPreferenceRef = useRef(false);
  const [savingPreference, setSavingPreference] = useState(false);
  const [privacyNotice, setPrivacyNotice] = useState('');
  const [privacyError, setPrivacyError] = useState(false);
  const savePreference = async (patch: Partial<OwnerPrivacySettings>) => {
    if (savingPreferenceRef.current) return;
    savingPreferenceRef.current = true;
    setSavingPreference(true);
    setPrivacyError(false);
    setPrivacyNotice('Guardando preferencia…');
    try {
      await onSavePrivacySettings(patch);
      setPrivacyNotice('Preferencia actualizada.');
    } catch {
      setPrivacyError(true);
      setPrivacyNotice('No se confirmó el cambio. Revisa tu conexión e inténtalo nuevamente.');
    } finally {
      savingPreferenceRef.current = false;
      setSavingPreference(false);
    }
  };
  const jumpToSection = (id: string) => {
    const heading = document.getElementById(id);
    if (!heading) return;
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: 'start', behavior: 'auto' });
  };

  // Vault filter state
  const [vaultQuery, setVaultQuery] = useState('');
  const deferredVaultQuery = useDeferredValue(vaultQuery);
  const [vaultSource, setVaultSource] = useState<'all' | 'zoovio_health' | 'zoovio_pet_vault'>(
    'all'
  );

  const [publishedLabResults, setPublishedLabResults] = useState<PublishedLabResult[]>([]);
  const [labLoad, setLabLoad] = useState<'idle' | 'loading' | 'error'>('idle');
  const [labRefresh, setLabRefresh] = useState(0);
  const documentAccess = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    documentAccess.current = controller;
    return () => {
      documentAccess.current = null;
      controller.abort();
    };
  }, [petId, userId]);
  useEffect(() => {
    if (!isCloudMode || !getIdToken || !petId) return;
    const request = new AbortController();
    setLabLoad('loading');
    setPublishedLabResults([]);
    loadPublishedLabResults(petId, getIdToken, request.signal).then(result => {
      if (request.signal.aborted) return;
      setPublishedLabResults(result);
      setLabLoad('idle');
    }).catch(() => {
      if (!request.signal.aborted) setLabLoad('error');
    });
    return () => request.abort();
  }, [petId, userId, isCloudMode, getIdToken, labRefresh]);

  type VaultItem = UnifiedVaultFilterItem & { clinicalFileId?: string };

  // Upload document state
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<OwnerDocumentPayload['category']>('carnet');
  const [docExpires, setDocExpires] = useState('');
  const [docNotes, setDocNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [preview, setPreview] = useState<{petId:string;title:string;fileName:string;mimeType:string;fileDataUrl:string}|null>(null);
  const [previewLoading,setPreviewLoading] = useState<string|null>(null);
  const previewBusy = useRef(false);
  const previewDocument = async (item: VaultItem, trigger: HTMLButtonElement) => {
    if (previewBusy.current) return;
    previewBusy.current = true;
    const accessSignal = documentAccess.current?.signal;
    // Keep the trigger focused through the async read, including browsers that do not focus clicks.
    trigger.focus({ preventScroll: true });
    setPreviewLoading(item.id); setFeedback('');
    try {
      let fileDataUrl = item.fileDataUrl || '';
      if (!fileDataUrl && (item.clinicalFileId || item.storagePath)) {
        if (item.clinicalFileId && (!accessSignal || !getIdToken)) throw new Error('Sesión no disponible.');
        const blob = item.clinicalFileId && accessSignal && getIdToken
          ? await downloadPublishedLabResult(petId, item.clinicalFileId, getIdToken, accessSignal)
          : await downloadOwnerVaultFileBlob(item.storagePath!);
        if(blob.size>10*1024*1024) throw new Error('El archivo es demasiado grande para previsualizarlo. Utiliza Descargar.');
        fileDataUrl = await new Promise<string>((resolve,reject)=>{const reader = new FileReader(); reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);});
      }
      accessSignal?.throwIfAborted();
      const mimeType = /^data:([^;]+);base64,/i.exec(fileDataUrl)?.[1] || item.mimeType;
      setPreview({petId:item.petId,title:item.title,fileName:item.fileName,mimeType,fileDataUrl});
    } catch(err) {if (!accessSignal?.aborted) setFeedback(err instanceof Error?err.message:'No se pudo abrir la vista previa.');} finally {previewBusy.current = false; if (!accessSignal?.aborted) setPreviewLoading(null);}
  };

  // Insurance policy state
  const [insurerName, setInsurerName] = useState('');
  const [policyNumber, setPolicyNumber] = useState('');
  const [planName, setPlanName] = useState('');
  const [insStatus, setInsStatus] = useState<InsurancePolicyPayload['status']>('vigente');
  const [validUntil, setValidUntil] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [coverageSummary, setCoverageSummary] = useState('');
  const [savingInsurance, setSavingInsurance] = useState(false);

  const insuranceEntries = useMemo(
    () =>
      ownerEntries
        .filter((e) => e.petId === petId && e.entryType === 'insurance_policy')
        .sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso)),
    [ownerEntries, petId]
  );

  const unifiedVaultItems = useMemo<VaultItem[]>(() => {
    const clinicalItems: UnifiedVaultFilterItem[] = clinicalDocs.map((d) => ({
      id: `cldoc_${d.id}`,
      source: 'zoovio_health',
      title: d.title,
      categoryLabel: `Zoovio Health · ${d.docType}`,
      date: d.date,
      mimeType: d.mimeType,
      fileName: d.fileName,
      fileDataUrl: d.fileDataUrl,
      verificationLabel:
        d.verificationStatus === 'registro_clinico_verificado'
          ? 'Verificado por clínica'
          : 'En expediente clínico',
      petId: d.petId,
    }));

    const ownerItems: UnifiedVaultFilterItem[] = ownerEntries
      .filter((e) => e.petId === petId && e.entryType === 'owner_document')
      .map((e) => {
        const p = parseEntryPayload<OwnerDocumentPayload>(e, {
          category: 'otro',
          storageMode: 'metadata_only',
          fileName: e.title,
          mimeType: 'application/pdf',
          fileSizeBytes: 0,
          notes: '',
        });
        return {
          id: `owndoc_${e.id}`,
          source: 'zoovio_pet_vault',
          title: e.title,
          categoryLabel: DOC_CATEGORY_LABELS[p.category] || 'Documento tutor',
          date: e.entryDate,
          expiresDate: p.expiresDate,
          mimeType: p.mimeType,
          fileName: p.fileName,
          fileSizeBytes: p.fileSizeBytes,
          storagePath: p.storagePath,
          fileDataUrl: p.fileDataUrl,
          verificationLabel:
            p.storageMode === 'firebase_storage'
              ? 'Bóveda cifrada (Firebase Storage)'
              : 'Aportado por propietario',
          petId: e.petId,
          entryId: e.id,
        };
      });

    const labItems: VaultItem[] = publishedLabResults.filter(file => file.petId === petId).map(file => ({
      id: `labfile_${file.fileId}`, source: 'zoovio_health', petId: file.petId,
      title: file.title, categoryLabel: 'Zoovio Health · Resultado de laboratorio',
      date: file.date, mimeType: file.mimeType, fileName: file.fileName,
      verificationLabel: 'Publicado por clínica', clinicalFileId: file.fileId,
    }));
    return filterUnifiedVaultItems([...clinicalItems, ...labItems, ...ownerItems], deferredVaultQuery, vaultSource);
  }, [clinicalDocs, publishedLabResults, ownerEntries, petId, deferredVaultQuery, vaultSource]);

  const handleSelectVaultFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    e.target.value = '';
    if (!file) return;
    const check = validateOwnerVaultFile(file);
    if (!check.valid) {
      setFeedback(check.error || 'Archivo no válido.');
      return;
    }
    setSelectedFile(file);
    if (!docTitle.trim()) {
      setDocTitle(file.name.replace(/\.[^.]+$/, '').slice(0, 90));
    }
    setFeedback('');
  };

  const handleUploadVaultDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || !docTitle.trim()) {
      setFeedback('Selecciona un archivo (JPG, PNG, WEBP o PDF hasta 5 MB) y escribe un título.');
      return;
    }
    setUploadingDoc(true);
    setFeedback('');
    try {
      const todayIso = new Date().toISOString().slice(0, 10);
      let payload: OwnerDocumentPayload;
      if (isCloudMode && userId && selectedFile.size > 380_000) {
        const uploaded = await uploadOwnerVaultFile(userId, petId, selectedFile);
        payload = {
          category: docCategory,
          storageMode: 'firebase_storage',
          storagePath: uploaded.storagePath,
          fileName: uploaded.fileName,
          mimeType: uploaded.mimeType,
          fileSizeBytes: uploaded.fileSizeBytes,
          expiresDate: docExpires.trim(),
          notes: docNotes.trim(),
        };
      } else {
        const processed = await processUploadedFile(selectedFile);
        payload = {
          category: docCategory,
          storageMode: 'inline_data_url',
          fileName: processed.fileName,
          mimeType: processed.mimeType,
          fileSizeBytes: selectedFile.size,
          fileDataUrl: processed.fileDataUrl,
          expiresDate: docExpires.trim(),
          notes: docNotes.trim(),
        };
      }

      await onSaveOwnerVaultDocument(petId, todayIso, docTitle.trim(), payload);
      setDocTitle('');
      setDocExpires('');
      setDocNotes('');
      setSelectedFile(null);
      setFeedback('Documento guardado en la bóveda segura de Zoovio Pet.');
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'No fue posible subir el archivo a la bóveda.'
      );
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleDownloadVaultItem = async (item: VaultItem) => {
    const accessSignal = documentAccess.current?.signal;
    setDownloadingId(item.id);
    setFeedback('');
    try {
      if (item.fileDataUrl) {
        const link = document.createElement('a');
        link.href = item.fileDataUrl;
        link.download = item.fileName || `${item.title}.pdf`;
        link.click();
        return;
      }
      if (item.clinicalFileId || item.storagePath) {
        if (item.clinicalFileId && (!accessSignal || !getIdToken)) throw new Error('Sesión no disponible.');
        const blob = item.clinicalFileId && accessSignal && getIdToken
          ? await downloadPublishedLabResult(petId, item.clinicalFileId, getIdToken, accessSignal)
          : await downloadOwnerVaultFileBlob(item.storagePath!);
        accessSignal?.throwIfAborted();
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = item.fileName || 'documento-zoovio';
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1200);
        return;
      }
      setFeedback('Este documento no tiene un archivo descargable adjunto.');
    } catch {
      if (!accessSignal?.aborted) setFeedback('No se pudo descargar el documento autorizado. Verifica que tu sesión esté activa.');
    } finally {
      if (!accessSignal?.aborted) setDownloadingId(null);
    }
  };

  const handleAddInsurance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!insurerName.trim() || !policyNumber.trim()) return;
    setSavingInsurance(true);
    setFeedback('');
    try {
      await onSaveInsurancePolicy(petId, {
        insurerName: insurerName.trim(),
        policyNumber: policyNumber.trim(),
        planName: planName.trim(),
        status: insStatus,
        validUntil: validUntil.trim(),
        emergencyPhone: emergencyPhone.trim(),
        coverageSummary: coverageSummary.trim(),
      });
      setInsurerName('');
      setPolicyNumber('');
      setPlanName('');
      setValidUntil('');
      setEmergencyPhone('');
      setCoverageSummary('');
      setFeedback(
        'Póliza registrada como referencia declarada por el propietario.'
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'No se pudo guardar la póliza.');
    } finally {
      setSavingInsurance(false);
    }
  };

  return (
    <div className="zp-stack">
      {preview && preview.petId===petId && <DocumentPreviewModal isOpen onClose={()=>setPreview(null)} title={preview.title} fileName={preview.fileName} mimeType={preview.mimeType} fileDataUrl={preview.fileDataUrl}/>}
      {feedback ? (
        <p className="quick-summary-status" role="status">
          {feedback}
        </p>
      ) : null}

      <nav className="zrf-section-shortcuts" aria-label="Accesos a documentos y privacidad">
        <button type="button" className="pp-btn alt zv-qr-secondary" onClick={() => jumpToSection('zpVaultTitle')}><FolderLock size={16} aria-hidden="true" /> Documentos</button>
        <button type="button" className="pp-btn alt zv-qr-secondary" onClick={() => jumpToSection('zpInsuranceTitle')}><Shield size={16} aria-hidden="true" /> Seguros</button>
        <button type="button" className="pp-btn alt zv-qr-secondary" onClick={() => jumpToSection('zpPrivacyCenterTitle')}><Settings2 size={16} aria-hidden="true" /> Ir a privacidad</button>
      </nav>

      {/* 1. Unified Document Vault (§6.19) */}
      <section className="card zws-vault" aria-labelledby="zpVaultTitle">
        <div className="bar">
          <div>
            <h2 id="zpVaultTitle" tabIndex={-1} className="zrf-privacy-heading">
              <FolderLock size={18} aria-hidden="true" /> Documentos de {petName}
            </h2>
            <p className="muted completeness-meta">
              Consulta documentos clínicos y guarda archivos personales de forma privada.
            </p>
          </div>
        </div>

        <div className="zws-vault-upload zws-vault-upload-open">
          <div className="zws-vault-upload-head">
            <span className="zws-vault-upload-icon" aria-hidden="true">
              <Upload size={17} />
            </span>
            <h3 className="zws-vault-upload-title">Subir documento personal a la bóveda</h3>
          </div>
          <form onSubmit={(e) => void handleUploadVaultDocument(e)} className="zp-form-panel zws-vault-upload-form">
            <input
              ref={fileInputRef}
              type="file"
              className="pet-photo-input-hidden"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              onChange={handleSelectVaultFile}
            />
            <div className="wizard-two-col">
              <label className="pp-label">
                Nombre del documento *
                <input
                  type="text"
                  className="pp-input"
                  required
                  maxLength={100}
                  placeholder="Ej. Certificado de exportación ICA / Póliza anual"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Categoría
                <select
                  className="pp-select"
                  value={docCategory}
                  onChange={(e) =>
                    setDocCategory(e.target.value as OwnerDocumentPayload['category'])
                  }
                >
                  {(Object.keys(DOC_CATEGORY_LABELS) as OwnerDocumentPayload['category'][]).map(
                    (cat) => (
                      <option key={cat} value={cat}>
                        {DOC_CATEGORY_LABELS[cat]}
                      </option>
                    )
                  )}
                </select>
              </label>
            </div>

            <details className="zvc-optional zws-vault-optional">
              <summary>Datos opcionales{docExpires || docNotes ? ' · completados' : ''}</summary>
              <div className="wizard-two-col zws-vault-optional-grid">
                <label className="pp-label">
                  Fecha de vencimiento (opcional)
                  <input
                    type="date"
                    className="pp-input"
                    value={docExpires}
                    onChange={(e) => setDocExpires(e.target.value)}
                  />
                </label>
                <label className="pp-label">
                  Nota breve (opcional)
                  <input
                    type="text"
                    className="pp-input"
                    maxLength={180}
                    placeholder="Ej. Válido para viaje internacional"
                    value={docNotes}
                    onChange={(e) => setDocNotes(e.target.value)}
                  />
                </label>
              </div>
            </details>

            <div className="zws-vault-upload-actions">
              <button
                type="button"
                className="pp-btn alt zws-vault-file-btn"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={15} aria-hidden="true" />
                <span>
                  {selectedFile
                    ? `Archivo: ${selectedFile.name} (${Math.round(selectedFile.size / 1024)} KB)`
                    : 'Elegir archivo (JPG, PNG, WEBP, PDF ≤ 5 MB)'}
                </span>
              </button>
              {selectedFile ? <DocumentPreviewAction source={{ file: selectedFile }} /> : null}
              <button type="submit" className="pp-btn zws-vault-submit-btn" disabled={uploadingDoc || !selectedFile}>
                {uploadingDoc ? 'Subiendo…' : 'Guardar en bóveda privada'}
              </button>
            </div>
          </form>
        </div>

        <div className="zp-vault-filters">
          <label className="pp-label zp-vault-search">
            <span>Buscar en documentos</span>
            <div className="zp-search-input-wrap">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                className="pp-input"
                placeholder="Buscar por título, categoría o archivo…"
                value={vaultQuery}
                onChange={(e) => setVaultQuery(e.target.value)}
              />
            </div>
          </label>
          <label className="pp-label">Origen
            <select className="pp-select" value={vaultSource} onChange={e=>setVaultSource(e.target.value as typeof vaultSource)}>
              <option value="all">Todos</option>
              <option value="zoovio_health">Clínicos (Zoovio Health)</option>
              <option value="zoovio_pet_vault">Bóveda personal</option>
            </select>
          </label>
        </div>

        <div className="zp-list zws-document-list">
          {labLoad === 'loading' ? <p role="status" className="muted">Consultando resultados de laboratorio…</p> : null}
          {labLoad === 'error' ? (
            <div className="controls">
              <p role="status" className="muted">No se pudieron consultar los resultados de laboratorio.</p>
              <button type="button" className="pp-btn alt" onClick={() => setLabRefresh(value => value + 1)}>Actualizar resultados</button>
            </div>
          ) : null}
          <p className="zws-results-count" role="status">{unifiedVaultItems.length} {unifiedVaultItems.length === 1 ? "documento" : "documentos"}</p>
          {unifiedVaultItems.length === 0 ? (
            <div className="zv-empty-state">
              <p className="muted">
                {vaultQuery.trim() || vaultSource !== 'all'
                  ? `No hay documentos para ${petName} con el filtro actual.`
                  : `No se encontraron documentos para ${petName}.`}
              </p>
              {vaultQuery.trim() || vaultSource !== 'all' ? (
                <button
                  type="button"
                  className="pp-btn alt"
                  onClick={() => {
                    setVaultQuery('');
                    setVaultSource('all');
                  }}
                >
                  Restablecer filtros
                </button>
              ) : null}
            </div>
          ) : (
            unifiedVaultItems.map((item) => (
              <article key={item.id} className="zp-list-row">
                <div className="zp-list-main">
                  <strong>{item.title}</strong>
                  <p className="muted tabular-nums">
                    {item.categoryLabel} · {formatClinicalDate(item.date)}
                    {item.expiresDate ? ` · Vence: ${item.expiresDate}` : ''} · {item.verificationLabel}
                  </p>
                </div>
                <div className="controls">
                  {item.fileDataUrl || item.storagePath || item.clinicalFileId ? <button type="button" className="pp-btn alt zv-qr-secondary" aria-disabled={previewLoading!==null} onClick={event=>void previewDocument(item,event.currentTarget)}>{previewLoading===item.id?'Abriendo…':'Ver documento'}</button>:null}
                  {(item.fileDataUrl || item.storagePath || item.clinicalFileId || (item.source === 'zoovio_pet_vault' && item.entryId)) && (
                  <details className="zvc-row-actions"><summary aria-label={`Más acciones de ${item.title}`} title="Más acciones">⋯</summary><div className="zvc-row-action-list">
                  {item.fileDataUrl || item.storagePath || item.clinicalFileId ? (
                    <button
                      type="button"
                      className="pp-btn alt"
                      disabled={downloadingId === item.id}
                      onClick={() => void handleDownloadVaultItem(item)}
                    >
                      <Download size={14} aria-hidden="true" />
                      {downloadingId === item.id ? 'Descargando…' : 'Descargar'}
                    </button>
                  ) : null}
                  {item.source === 'zoovio_pet_vault' && item.entryId ? (
                    <button
                      type="button"
                      className="pp-btn alt"
                      onClick={() => void onDeleteOwnerEntry(item.entryId!, item.storagePath)}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      Eliminar
                    </button>
                  ) : null}
                  </div></details>)}
                </div>
              </article>
            ))
          )}
        </div>
      </section>

      {/* 2. Insurance & Coverage Organizer (§6.17) */}
      <section className="card" aria-labelledby="zpInsuranceTitle">
        <div className="bar">
          <div>
            <h2 id="zpInsuranceTitle" tabIndex={-1} className="zrf-privacy-heading">
              <Shield size={18} aria-hidden="true" /> Seguros, pólizas y coberturas de {petName}
            </h2>
            <p className="muted completeness-meta">
              Organiza tus pólizas y teléfonos de asistencia para tenerlos a mano en urgencias. Referencia declarada por el tutor (sin validación en línea con aseguradoras).
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleAddInsurance(e)} className="zp-form-panel">
          <h3>
            <Plus size={16} aria-hidden="true" /> Registrar póliza o asistencia
          </h3>
          <div className="care-three-col">
            <label className="pp-label">
              Aseguradora / entidad *
              <input
                type="text"
                className="pp-input"
                required
                maxLength={80}
                placeholder="Ej. Sura Mascotas / Bolívar"
                value={insurerName}
                onChange={(e) => setInsurerName(e.target.value)}
              />
            </label>
            <label className="pp-label">
              Número de póliza *
              <input
                type="text"
                className="pp-input"
                required
                maxLength={60}
                placeholder="Ej. POL-984312"
                value={policyNumber}
                onChange={(e) => setPolicyNumber(e.target.value)}
              />
            </label>
            <label className="pp-label">
              Estado
              <select
                className="pp-select"
                value={insStatus}
                onChange={(e) =>
                  setInsStatus(e.target.value as InsurancePolicyPayload['status'])
                }
              >
                <option value="vigente">Vigente</option>
                <option value="por_renovar">Por renovar</option>
                <option value="vencida">Vencida</option>
              </select>
            </label>
          </div>
          <div className="care-three-col">
            <label className="pp-label">
              Plan contratado
              <input
                type="text"
                className="pp-input"
                maxLength={80}
                placeholder="Ej. Cobertura integral"
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
              />
            </label>
            <label className="pp-label">
              Vencimiento
              <input
                type="date"
                className="pp-input"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
              />
            </label>
            <label className="pp-label">
              Teléfono de asistencia
              <input
                type="text"
                className="pp-input"
                maxLength={40}
                placeholder="Ej. #888 / 018000"
                value={emergencyPhone}
                onChange={(e) => setEmergencyPhone(e.target.value)}
              />
            </label>
          </div>
          <label className="pp-label">
            Resumen de coberturas o topes
            <input
              type="text"
              className="pp-input"
              maxLength={220}
              placeholder="Ej. Urgencias 24/7, hospitalización y responsabilidad civil"
              value={coverageSummary}
              onChange={(e) => setCoverageSummary(e.target.value)}
            />
          </label>
          <div className="controls">
            <button type="submit" className="pp-btn" disabled={savingInsurance}>
              {savingInsurance ? 'Guardando…' : 'Guardar póliza declarada'}
            </button>
          </div>
        </form>

        <div className="zp-list">
          {insuranceEntries.length === 0 ? (
            <p className="muted">No hay pólizas registradas para {petName}.</p>
          ) : (
            insuranceEntries.map((entry) => {
              const p = parseEntryPayload<InsurancePolicyPayload>(entry, {
                insurerName: entry.title,
                policyNumber: '',
                planName: '',
                status: 'vigente',
                validUntil: '',
                emergencyPhone: '',
                coverageSummary: '',
              });
              return (
                <article key={entry.id} className="zp-list-row">
                  <div className="zp-list-main">
                    <strong>
                      {p.insurerName} · Póliza {p.policyNumber}
                    </strong>
                    <p className="muted tabular-nums">
                      {p.planName ? `${p.planName} · ` : ''}Estado: {p.status}
                      {p.validUntil ? ` · Vigente hasta: ${p.validUntil}` : ''}
                      {p.emergencyPhone ? ` · Asistencia: ${p.emergencyPhone}` : ''}
                    </p>
                    {p.coverageSummary ? <p className="visit-notes">{p.coverageSummary}</p> : null}
                  </div>
                  <button
                    type="button"
                    className="pp-btn alt"
                    onClick={() => void onDeleteOwnerEntry(entry.id)}
                  >
                    Eliminar
                  </button>
                </article>
              );
            })
          )}
        </div>
      </section>

      {/* 3. Privacy, Consent, Preferences & Portability (§6.20) */}
      <section className="card zrf-privacy-center" aria-labelledby="zpPrivacyCenterTitle">
        <div className="bar"><div>
          <h2 id="zpPrivacyCenterTitle" tabIndex={-1} className="zrf-privacy-heading"><Settings2 size={18} aria-hidden="true" /> Centro de privacidad, preferencias y portabilidad</h2>
          <p className="muted completeness-meta">Personaliza tu experiencia, revisa quién puede consultar cada información y administra tus autorizaciones.</p>
        </div></div>

        <section className="zpr-matrix" aria-labelledby="zprMatrixTitle">
          <h3 id="zprMatrixTitle">
            <Shield size={16} aria-hidden="true" /> Quién puede consultar tu información
          </h3>
          <div className="zpr-matrix-grid">
            <article className="zpr-matrix-card">
              <strong>Perfil y fotografía</strong>
              <small>Tú y las clínicas con atención autorizada.</small>
            </article>
            <article className="zpr-matrix-card">
              <strong>Historial clínico verificado</strong>
              <small>Clínicas autorizadas durante la vigencia del acceso o pase temporal.</small>
            </article>
            <article className="zpr-matrix-card">
              <strong>Documentos de la bóveda</strong>
              <small>Privados del propietario; solo visibles si tú decides compartirlos.</small>
            </article>
            <article className="zpr-matrix-card">
              <strong>Pasaporte QR temporal</strong>
              <small>Muestra únicamente los datos básicos elegidos hasta que venza o lo revoques.</small>
            </article>
            <article className="zpr-matrix-card">
              <strong>Zoovio Market</strong>
              <small>Las tiendas ven solo tus pedidos y datos de envío, nunca tu historial clínico ni alergias.</small>
            </article>
          </div>
        </section>

        <fieldset className="zrf-privacy-fields" aria-label="Preferencias de interfaz y privacidad" disabled={savingPreference} aria-busy={savingPreference}>
          <section className="zrf-privacy-group" aria-labelledby="zrfDisplayTitle">
            <h3 id="zrfDisplayTitle"><Settings2 size={17} aria-hidden="true" /> Preferencias de visualización</h3>
            <p>Elige la forma de presentar la información en tu espacio.</p>
        <div className="wizard-two-col">
          <label className="pp-label">
            Sistema de unidades para peso y visualización
            <select
              className="pp-select"
              value={privacySettings.unitSystem}
              onChange={(e) =>
                void savePreference({
                  unitSystem: e.target.value as OwnerPrivacySettings['unitSystem'],
                })
              }
            >
              <option value="metric">Métrico (kilogramos · kg)</option>
              <option value="imperial">Imperial (libras · lb)</option>
            </select>
          </label>
          <label className="pp-label">
            Idioma preferido de la interfaz
            <select
              className="pp-select"
              value={privacySettings.language}
              onChange={(e) =>
                void savePreference({
                  language: e.target.value as OwnerPrivacySettings['language'],
                })
              }
            >
              <option value="es">Español (Colombia / Latam)</option>
              <option value="en">English</option>
            </select>
          </label>
        </div>

          </section>
          <section className="zrf-privacy-group" aria-labelledby="zrfConsentTitle">
            <h3 id="zrfConsentTitle"><Shield size={17} aria-hidden="true" /> Privacidad y consentimientos</h3>
            <p>Las opciones son independientes. Cambiarlas no modifica los permisos clínicos existentes.</p>
        <div className="zp-checkbox-stack">
          <label className="wizard-checkbox-row">
            <input
              type="checkbox"
              checked={privacySettings.allowClinicalTimelineShareDefault}
              onChange={(e) =>
                void savePreference({
                  allowClinicalTimelineShareDefault: e.target.checked,
                })
              }
            />
            <span>
              Permitir preselección de historial sanitario al generar solicitudes de atención en Zoovio Connect
            </span>
          </label>
          <label className="wizard-checkbox-row">
            <input
              type="checkbox"
              checked={privacySettings.allowLostAlertOnQr}
              onChange={(e) =>
                void savePreference({
                  allowLostAlertOnQr: e.target.checked,
                })
              }
            />
            <span>
              Mostrar aviso de búsqueda activa si alguien escanea la Identificación QR durante una alerta de extravío
            </span>
          </label>
          <label className="wizard-checkbox-row">
            <input
              type="checkbox"
              checked={privacySettings.allowUsageAnalytics}
              onChange={(e) =>
                void savePreference({
                  allowUsageAnalytics: e.target.checked,
                })
              }
            />
            <span>
              Autorizar métricas anónimas de uso de producto (sin datos clínicos ni datos de contacto)
            </span>
          </label>
        </div>
          </section>
        </fieldset>
        <p className="zrf-privacy-status" role={privacyError ? 'alert' : 'status'}>{privacyNotice}</p>
        <section className="zrf-privacy-group zrf-portability" aria-labelledby="zrfPortabilityTitle">
          <div>
            <h3 id="zrfPortabilityTitle"><FileArchive size={17} aria-hidden="true" /> Portabilidad de datos</h3>
            <p>Descarga una copia portátil completa de tus datos autorizados en formato JSON.</p>
          </div>
          <button type="button" className="pp-btn alt" onClick={onExportFullPortabilityJson}>
            <FileArchive size={16} aria-hidden="true" /> Exportar portabilidad JSON
          </button>
        </section>
      </section>
      {isCloudMode ? <InvoicesPanel variant="owner" getIdToken={getIdToken} /> : null}
    </div>
  );
}
