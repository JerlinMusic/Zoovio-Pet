import { DocumentPreviewAction } from '../DocumentPreviewAction';
import { DocumentPreviewModal } from '../DocumentPreviewModal';
import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  FlaskConical,
  Lock,
  Plus,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { processUploadedFile, sanitizeDocId, validateFileMagicBytes } from '../../lib/files';
import {
  ClinicalUploadHttpError,
  shouldAllowLocalFileFallback,
  uploadClinicalFileMultipart,
} from '../../lib/clinicalUploadClient';
import { CLINICAL_STANDARDS_DVM_REVIEW_NOTICE } from '../../lib/zoovioVet';
import type {
  ImagingModality,
  LabAnalyteValue,
  LabPanelCategory,
  VeterinaryImagingStudy,
  VeterinaryLabOrder,
} from '../../types/zoovioPet';
import type { VetWorkspaceSharedProps } from './vetWorkspaceTypes';
import { SmartExamAnalysisPanel } from './SmartExamAnalysisPanel';

interface Props extends VetWorkspaceSharedProps {
  mode: 'laboratorio' | 'imagenologia';
}

export const VetDiagnosticsLabImagingSection: React.FC<Props> = ({
  mode,
  demo = false,
  signedIn,
  isOnline,
  userUid,
  activeClinic,
  patients,
  activePatient,
  onSelectPatient,
  accessHelpers,
  labOrders,
  imagingStudies,
  onSaveVetOp,
  onEmitAudit,
  onLogTimelineEvent,
  onStatusFeedback,
  getIdToken,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [filePreview,setFilePreview]=useState<{petId:string;clinicId:string;branchId:string;title:string;fileName:string;mimeType:string;fileDataUrl:string}|null>(null);
  const [previewBusy,setPreviewBusy]=useState(false);
  const handlePreviewFile=async(fileId:string,fileName:string,petId:string)=>{
    if(!signedIn||!getIdToken||!activeClinic)return;
    const clinicId=activeClinic.id,branchId=accessHelpers.activeBranchId||'main';
    setPreviewBusy(true);
    try {
      const token=await getIdToken();
      if(!token)throw new Error('Sesión no disponible.');
      const response=await fetch(`/api/files/clinical/${encodeURIComponent(fileId)}/download?clinicId=${encodeURIComponent(clinicId)}&branchId=${encodeURIComponent(branchId)}`,{headers:{Authorization:`Bearer ${token}`},cache:'no-store'});
      if(!response.ok)throw new Error('No fue posible obtener la vista previa autorizada.');
      const mimeType=(response.headers.get('content-type')||'').split(';')[0].toLowerCase();
      if(!/^(application\/pdf|image\/(jpeg|png|webp|gif))$/.test(mimeType))throw new Error('Formato no compatible con vista previa. Utiliza la descarga del archivo original.');
      const blob=await response.blob();if(blob.size>10*1024*1024)throw new Error('Archivo demasiado grande. Utiliza la descarga original.');
      const fileDataUrl=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);});
      setFilePreview({petId,clinicId,branchId,title:'Documento clínico',fileName,mimeType,fileDataUrl});
    } catch(err){onStatusFeedback(err instanceof Error?err.message:'No se pudo abrir el documento.');} finally{setPreviewBusy(false);}
  };
  const renderFilePreview=()=>filePreview && filePreview.clinicId===activeClinic?.id && filePreview.branchId===(accessHelpers.activeBranchId||'main') && patients.some(p=>p.petId===filePreview.petId && accessHelpers.canPerform('access_patient_emr',p,{requiredCategory:'examenes_laboratorio'}).allowed) && <DocumentPreviewModal isOpen onClose={()=>setFilePreview(null)} title={filePreview.title} fileName={filePreview.fileName} mimeType={filePreview.mimeType} fileDataUrl={filePreview.fileDataUrl}/>;


  // Lab Order State (§6.14)
  const [labPanel, setLabPanel] = useState<LabPanelCategory>('hematologia');
  const [labTitle, setLabTitle] = useState('Cuadro hemático completo');
  const [analyteName, setAnalyteName] = useState('Hematocrito');
  const [analyteVal, setAnalyteVal] = useState('');
  const [analyteUnit, setAnalyteUnit] = useState('%');
  const [analyteRef, setAnalyteRef] = useState('37 - 55');
  const [analyteFlag, setAnalyteFlag] = useState<LabAnalyteValue['flag']>('normal');
  const [draftAnalytes, setDraftAnalytes] = useState<LabAnalyteValue[]>([]);
  const [labInterpretation, setLabInterpretation] = useState('');
  const [labFile, setLabFile] = useState<{
    scope: string;
    fileName: string;
    fileDataUrl?: string;
    clinicalFileId?: string;
    storagePath?: string;
    mimeType?: string;
    fileSizeBytes?: number;
    checksum?: string;
  } | null>(null);
  const [labLocalFile, setLabLocalFile] = useState<{ file: File; scope: string } | null>(null);
  const [imagingLocalFile, setImagingLocalFile] = useState<{ file: File; scope: string } | null>(null);
  const previewScope = JSON.stringify([userUid, activeClinic?.id, accessHelpers.activeBranchId, activePatient?.petId]);
  const [uploadingLabFile, setUploadingLabFile] = useState(false);
  const [labAttachmentIssue, setLabAttachmentIssue] = useState<{ scope: string; message: string } | null>(null);
  const labUploadLock = useRef(false);
  const currentLabScope = useRef(previewScope);
  currentLabScope.current = previewScope;
  const labFileForPatient = labFile?.scope === previewScope ? labFile : null;
  const labAttachmentIssueForPatient = labAttachmentIssue?.scope === previewScope ? labAttachmentIssue.message : '';

  // Imaging State (§6.15)
  const [modality, setModality] = useState<ImagingModality>('radiografia');
  const [region, setRegion] = useState('Tórax (VD y LL)');
  const [studyDate, setStudyDate] = useState(todayIso);
  const [findingsReport, setFindingsReport] = useState('');
  const [impression, setImpression] = useState('');
  const [dicomUid, setDicomUid] = useState('');
  const [dicomSeries, setDicomSeries] = useState(2);
  const [imagingFileId, setImagingFileId] = useState('');
  const [imagingStoragePath, setImagingStoragePath] = useState('');
  const [imagingFileName, setImagingFileName] = useState('');
  const [imagingMimeType, setImagingMimeType] = useState('');
  const [imagingSizeBytes, setImagingSizeBytes] = useState(0);
  const [imagingChecksum, setImagingChecksum] = useState('');
  const [imagingPreviewUrl, setImagingPreviewUrl] = useState('');
  const [uploadingImaging, setUploadingImaging] = useState(false);

  const labAccess = useMemo(
    () =>
      accessHelpers.canPerform('manage_lab_orders', activePatient, {
        requiresClinicalWrite: true,
        requiredCategory: 'examenes_laboratorio',
      }),
    [accessHelpers, activePatient]
  );

  const imgAccess = useMemo(
    () =>
      accessHelpers.canPerform('manage_imaging', activePatient, {
        requiresClinicalWrite: true,
        requiredCategory: 'examenes_laboratorio',
      }),
    [accessHelpers, activePatient]
  );

  const renderPatientPicker = () => (
    <div className="zv-vet-patient-context-bar">
      <label className="pp-label zv-vet-inline-select">
        Paciente seleccionado
        <select
          className="pp-select"
          value={activePatient?.petId || ''}
          onChange={(e) => onSelectPatient(e.target.value)}
        >
          {patients.length === 0 ? <option value="">Sin pacientes</option> : null}
          {patients.map((p) => (
            <option key={p.petId} value={p.petId}>
              {p.petName} ({p.species}) · {p.zoovioId || 'Provisional'}
            </option>
          ))}
        </select>
      </label>
    </div>
  );

  // ============================================================================
  // MODE 1: LABORATORIO CLÍNICO (§6.14)
  // ============================================================================
  if (mode === 'laboratorio') {
    const handleAddAnalyte = () => {
      if (!analyteName.trim() || !analyteVal.trim()) return;
      setDraftAnalytes((prev) => [
        ...prev,
        {
          analyte: analyteName.trim(),
          value: analyteVal.trim(),
          unit: analyteUnit.trim(),
          referenceRange: analyteRef.trim(),
          flag: analyteFlag,
        },
      ]);
      setAnalyteVal('');
    };

    const uploadFileViaBackend = async (
      file: File,
      linkedOpType: 'lab_order' | 'imaging_study'
    ): Promise<{
      fileId: string;
      storagePath: string;
      contentType: string;
      sizeBytes: number;
      checksum: string;
      originalFileName: string;
    } | null> => {
      if (!signedIn || !isOnline || !getIdToken || !activeClinic || !activePatient) return null;
      const token = await getIdToken();
      if (!token) {
        throw new ClinicalUploadHttpError(
          'Token de sesión ausente. Inicia sesión nuevamente para subir archivos clínicos.',
          401,
          'MISSING_AUTH_TOKEN'
        );
      }

      return uploadClinicalFileMultipart({
        token,
        clinicId: activeClinic.id,
        branchId: accessHelpers.activeBranchId || 'main',
        petId: activePatient.petId,
        file,
        mimeType: file.type,
        accessScope: 'clinic_and_authorized_owner',
        linkedOpType,
      });
    };

    const handleDownloadClinicalFile = async (clinicalFileId: string, fallbackName: string) => {
      if (!signedIn || !getIdToken || !activeClinic) {
        onStatusFeedback('Inicia sesión en la nube para descargar archivos almacenados en el vault clínico.');
        return;
      }
      const token = await getIdToken();
      if (!token) return;
      const url = `/api/files/clinical/${encodeURIComponent(clinicalFileId)}/download?clinicId=${encodeURIComponent(
        activeClinic.id
      )}&branchId=${encodeURIComponent(accessHelpers.activeBranchId || 'main')}`;
      const resp = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) {
        const errJson = (await resp.json().catch(() => ({}))) as { error?: string };
        onStatusFeedback(errJson.error || `No se pudo descargar el archivo (${resp.status}).`);
        return;
      }
      const contentType = resp.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const payload = (await resp.json()) as { signedUrl?: string };
        if (payload.signedUrl && /^https?:\/\//i.test(payload.signedUrl)) {
          const link = document.createElement('a');
          link.href = payload.signedUrl;
          link.download = fallbackName;
          link.rel = 'noopener noreferrer';
          document.body.appendChild(link);
          link.click();
          link.remove();
          return;
        }
      }
      const blob = await resp.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = fallbackName || 'documento_clinico';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
    };

    const handleAttachLabFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const input = e.currentTarget;
      const file = input.files?.[0];
      if (!file || labUploadLock.current) return;
      input.value = '';
      labUploadLock.current = true;
      setLabFile(null);
      setLabLocalFile(null);
      setLabAttachmentIssue(null);
      setUploadingLabFile(true);

      const reportFailure = (message: string) => {
        if (currentLabScope.current !== previewScope) return;
        setLabAttachmentIssue({ scope: previewScope, message });
      };
      try {
        if (file.size > 10 * 1024 * 1024) {
          reportFailure('El archivo supera el límite máximo de 10 MB para laboratorio clínico.');
          return;
        }
        const magic = await validateFileMagicBytes(file);
        if (!magic.valid) {
          reportFailure(magic.error || 'Firma binaria del archivo no válida.');
          return;
        }
        if (currentLabScope.current !== previewScope) return;
        if (!demo) {
          if (!signedIn) {
            reportFailure('Inicia sesión para adjuntar el informe a la bóveda privada.');
            return;
          }
          // Real clinical files must use the private vault. Inlining a PDF in the lab JSON
          // can truncate it and cannot publish the authorized original to the owner.
          if (!isOnline) {
            reportFailure('Sin conexión. El PDF no se adjuntó. Reconecta y vuelve a seleccionarlo.');
            return;
          }
          const uploaded = await uploadFileViaBackend(file, 'lab_order');
          if (currentLabScope.current !== previewScope) return;
          if (!uploaded) {
            reportFailure('No se pudo acceder a la bóveda privada. El PDF no se adjuntó.');
            return;
          }
          setLabFile({
            scope: previewScope,
            fileName: uploaded.originalFileName,
            clinicalFileId: uploaded.fileId,
            storagePath: uploaded.storagePath,
            mimeType: uploaded.contentType,
            fileSizeBytes: uploaded.sizeBytes,
            checksum: uploaded.checksum,
          });
          setLabLocalFile({ file, scope: previewScope });
          onStatusFeedback('Informe adjuntado y validado en la bóveda privada.');
          return;
        }

        // Synthetic demonstration only: no authenticated fallback into clinical records.
        const result = await processUploadedFile(file);
        if (currentLabScope.current !== previewScope) return;
        setLabFile({ scope: previewScope, fileName: result.fileName, fileDataUrl: result.fileDataUrl });
        setLabLocalFile({ file, scope: previewScope });
        onStatusFeedback('Informe adjuntado a esta sesión de demostración.');
      } catch (error) {
        if (error instanceof ClinicalUploadHttpError && error.status === 503) {
          reportFailure('La bóveda privada no está disponible. El PDF no se adjuntó. Intenta más tarde o continúa sin adjunto.');
        } else {
          reportFailure(error instanceof Error ? error.message : 'No se pudo procesar el informe. El PDF no se adjuntó.');
        }
      } finally {
        labUploadLock.current = false;
        setUploadingLabFile(false);
      }
    };

    const handleCreateLabOrder = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!activeClinic || !activePatient || !labAccess.allowed) {
        onStatusFeedback(labAccess.message);
        return;
      }
      if (labUploadLock.current || labAttachmentIssueForPatient || (labFile && !labFileForPatient)) {
        onStatusFeedback('Resuelve el adjunto del paciente seleccionado antes de guardar la orden.');
        return;
      }
      const id = sanitizeDocId('lab');
      const status: VeterinaryLabOrder['status'] =
        draftAnalytes.length > 0 || labInterpretation.trim() ? 'completado' : 'solicitado';
      const payload: VeterinaryLabOrder = {
        id,
        clinicId: activeClinic.id,
        clinicOwnerId: activeClinic.ownerId,
        branchId: accessHelpers.activeBranchId || 'main',
        petId: activePatient.petId,
        petName: activePatient.petName,
        species: activePatient.species,
        panel: labPanel,
        orderTitle: labTitle.trim(),
        requestedDate: todayIso,
        specimenCollectedAtIso: new Date().toISOString(),
        status,
        requestedByName: accessHelpers.activeOperatorName,
        results: draftAnalytes,
        clinicalInterpretation: labInterpretation.trim(),
        attachmentFileName: labFileForPatient?.fileName,
        attachmentDataUrl: labFileForPatient?.fileDataUrl,
        clinicalFileId: labFileForPatient?.clinicalFileId,
        storagePath: labFileForPatient?.storagePath,
        mimeType: labFileForPatient?.mimeType,
        fileSizeBytes: labFileForPatient?.fileSizeBytes,
        checksum: labFileForPatient?.checksum,
      };
      const saved = await onSaveVetOp({
        id,
        opType: 'lab_order',
        opDate: todayIso,
        title: `Lab ${activePatient.petName}: ${payload.orderTitle}`,
        status: payload.status,
        branchId: payload.branchId,
        petId: activePatient.petId,
        ownerId: activePatient.ownerId,
        immutable: status === 'completado',
        payload,
      });

      if (!saved) return;
      if (status === 'completado' && onLogTimelineEvent) {
        const resultText = draftAnalytes
          .map((a) => `${a.analyte}: ${a.value} ${a.unit} [${a.flag}] (ref ${a.referenceRange})`)
          .join(' | ');
        await onLogTimelineEvent(activePatient.petId, {
          category: 'examen',
          title: `Resultado laboratorio: ${payload.orderTitle}`,
          date: todayIso,
          clinicName: activeClinic.name,
          facilityType: 'clinica',
          professionalName: accessHelpers.activeOperatorName,
          weightKg: '',
          severityOrDose: payload.panel,
          nextDueDate: '',
          notes: [resultText, payload.clinicalInterpretation].filter(Boolean).join(' · '),
        });
      }

      if (onEmitAudit) {
        await onEmitAudit({
          petId: activePatient.petId,
          ownerId: activePatient.ownerId,
          action: 'registrar_orden_lab_vet',
          targetType: 'vet_op',
          targetId: id,
          summary: `Orden de laboratorio "${payload.orderTitle}" (${status}) para ${activePatient.petName}.`,
        });
      }

      setDraftAnalytes([]);
      setLabInterpretation('');
      setLabFile(null);
      setLabLocalFile(null);
      onStatusFeedback(`Orden de laboratorio "${payload.orderTitle}" guardada (${status}).`);
    };

    const handleAdvanceStatus = async (
      order: VeterinaryLabOrder,
      nextStatus: VeterinaryLabOrder['status']
    ) => {
      if (!activePatient || activePatient.petId !== order.petId || !labAccess.allowed) {
        onStatusFeedback('Selecciona el paciente autorizado de esta orden para actualizarla.');
        return;
      }
      if (order.status === 'completado') {
        onStatusFeedback('Orden ya completada e inmutable médico-legalmente en Firestore.');
        return;
      }
      const saved = await onSaveVetOp({
        id: order.id,
        opType: 'lab_order',
        opDate: order.requestedDate,
        title: `Lab ${order.petName}: ${order.orderTitle}`,
        status: nextStatus,
        branchId: order.branchId,
        petId: order.petId,
        ownerId: activePatient.ownerId,
        immutable: nextStatus === 'completado',
        payload: { ...order, status: nextStatus },
      });
      if (saved) onStatusFeedback(`Estado de orden "${order.orderTitle}" actualizado a ${nextStatus}.`);
    };

    return (
      <div className="zv-vet-stack">
      {renderFilePreview()}
        <section className="card" aria-labelledby="zvLabTitle">
          <div className="bar">
            <div>
              <h2 id="zvLabTitle">
                <FlaskConical size={18} aria-hidden="true" /> Laboratorio clínico veterinario
              </h2>
              <p className="muted completeness-meta">
                Gestión integral de órdenes, toma de muestras, validación binaria de adjuntos y publicación automática en Zoovio Health. Las órdenes completadas quedan selladas como inmutables.
              </p>
            </div>
          </div>

          {renderPatientPicker()}

          {!labAccess.allowed ? (
            <div className="zv-vet-guard-banner" role="alert">
              <ShieldAlert size={16} aria-hidden="true" />
              <span>{labAccess.message}</span>
            </div>
          ) : activePatient ? (
            <form className="zv-vet-form-card" onSubmit={handleCreateLabOrder}>
              <div className="wizard-two-col">
                <label className="pp-label">
                  Panel diagnóstico
                  <select
                    className="pp-select"
                    value={labPanel}
                    onChange={(e) => setLabPanel(e.target.value as LabPanelCategory)}
                  >
                    <option value="hematologia">Hematología</option>
                    <option value="bioquimica">Bioquímica sanguínea</option>
                    <option value="uroanalisis">Uroanálisis</option>
                    <option value="coprologia">Coprología</option>
                    <option value="microbiologia">Microbiología / Cultivo</option>
                    <option value="otro">Otro estudio</option>
                  </select>
                </label>
                <label className="pp-label">
                  Nombre de la orden
                  <input
                    className="pp-input"
                    required
                    value={labTitle}
                    onChange={(e) => setLabTitle(e.target.value)}
                  />
                </label>
              </div>

              <div className="zv-vet-subpanel">
                <h4>Resultados por analito (opcional para cierre inmediato)</h4>
                <div className="wizard-three-col">
                  <label className="pp-label">
                    Analito
                    <input
                      className="pp-input"
                      value={analyteName}
                      onChange={(e) => setAnalyteName(e.target.value)}
                    />
                  </label>
                  <label className="pp-label">
                    Valor
                    <input
                      className="pp-input"
                      value={analyteVal}
                      onChange={(e) => setAnalyteVal(e.target.value)}
                      placeholder="Ej. 44"
                    />
                  </label>
                  <label className="pp-label">
                    Unidad / Rango / Bandera
                    <div className="controls">
                      <input
                        className="pp-input"
                        value={analyteUnit}
                        onChange={(e) => setAnalyteUnit(e.target.value)}
                        style={{ maxWidth: 68 }}
                      />
                      <input
                        className="pp-input"
                        value={analyteRef}
                        onChange={(e) => setAnalyteRef(e.target.value)}
                        placeholder="Ref"
                      />
                      <select
                        className="pp-select"
                        value={analyteFlag}
                        onChange={(e) => setAnalyteFlag(e.target.value as LabAnalyteValue['flag'])}
                      >
                        <option value="normal">Normal</option>
                        <option value="bajo">Bajo</option>
                        <option value="alto">Alto</option>
                        <option value="critico">Crítico</option>
                      </select>
                    </div>
                  </label>
                </div>
                <div className="controls">
                  <button type="button" className="pp-btn alt" onClick={handleAddAnalyte}>
                    <Plus size={14} aria-hidden="true" /> Añadir analito
                  </button>
                  <label className="pp-btn alt">
                    <Upload size={14} aria-hidden="true" />{' '}
                    {uploadingLabFile ? 'Cargando informe...' : 'Adjuntar PDF / Imagen (<=10MB)'}
                    <input
                      type="file"
                      accept=".pdf,image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={handleAttachLabFile}
                    />
                  </label>
                  {labLocalFile?.scope === previewScope && labFileForPatient && labAccess.allowed ? <DocumentPreviewAction source={{ file: labLocalFile.file }} label="Ver adjunto" /> : null}
                  {labFileForPatient ? (
                    <small className="muted">
                      Adjunto verificado: {labFileForPatient.fileName}
                      {labFileForPatient.clinicalFileId ? ' (Vault seguro)' : ''}
                    </small>
                  ) : null}
                  {labAttachmentIssueForPatient ? (
                    <div>
                      <p role="alert">{labAttachmentIssueForPatient}</p>
                      <button type="button" className="pp-btn alt" onClick={() => setLabAttachmentIssue(null)}>Continuar sin adjunto</button>
                    </div>
                  ) : null}
                </div>
                {draftAnalytes.length > 0 ? (
                  <ul className="zv-vet-compact-list">
                    {draftAnalytes.map((a, idx) => (
                      <li key={idx}>
                        <strong>{a.analyte}:</strong> {a.value} {a.unit} · Ref: {a.referenceRange} ({a.flag})
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>

              <label className="pp-label">
                Interpretación clínica
                <textarea
                  className="pp-textarea"
                  rows={2}
                  value={labInterpretation}
                  onChange={(e) => setLabInterpretation(e.target.value)}
                  placeholder="Conclusión diagnóstica o correlación con cuadro clínico..."
                />
              </label>

              <div className="controls">
                <button type="submit" className="pp-btn" disabled={uploadingLabFile || Boolean(labAttachmentIssueForPatient)}>
                  <Plus size={15} aria-hidden="true" /> Guardar orden de laboratorio
                </button>
              </div>
            </form>
          ) : null}

          <div className="zv-vet-list">
            {labOrders.length === 0 ? (
              <p className="muted">No existen órdenes de laboratorio registradas.</p>
            ) : (
              labOrders.map((order) => (
                <article key={order.id} className="care-appt-row">
                  <div>
                    <strong>
                      {order.petName} · {order.orderTitle} ({order.panel})
                    </strong>
                    <small className="muted tabular-nums">
                      Solicitado: {order.requestedDate} · Estado: {order.status} · Analitos: {order.results.length}
                      {order.clinicalInterpretation ? ` · ${order.clinicalInterpretation}` : ''}
                      {order.attachmentFileName ? ` · Adjunto: ${order.attachmentFileName}` : ''}
                    </small>
                  </div>
                  <div className="controls">
                    {!order.clinicalFileId && order.attachmentDataUrl && patients.some(p=>p.petId===order.petId && accessHelpers.canPerform('access_patient_emr',p,{requiredCategory:'examenes_laboratorio'}).allowed) ? <DocumentPreviewAction label="Ver adjunto" source={{ fileDataUrl: order.attachmentDataUrl, fileName: order.attachmentFileName || order.orderTitle, mimeType: order.mimeType }} /> : null}
                    {order.clinicalFileId && <button type="button" className="pp-btn alt" disabled={previewBusy} onClick={()=>void handlePreviewFile(order.clinicalFileId!,order.attachmentFileName||order.id,order.petId)}>Ver adjunto</button>}
                    {order.clinicalFileId ? (
                      <button
                        type="button"
                        className="pp-btn alt"
                        onClick={() =>
                          void handleDownloadClinicalFile(
                            order.clinicalFileId!,
                            order.attachmentFileName || `${order.id}.pdf`
                          )
                        }
                      >
                        <Download size={14} aria-hidden="true" /> Descargar adjunto
                      </button>
                    ) : null}
                    {order.status === 'solicitado' ? (
                      <button
                        type="button"
                        className="pp-btn alt"
                        onClick={() => void handleAdvanceStatus(order, 'muestra_tomada')}
                      >
                        Muestra tomada
                      </button>
                    ) : null}
                    {order.status === 'muestra_tomada' ? (
                      <button
                        type="button"
                        className="pp-btn alt"
                        onClick={() => void handleAdvanceStatus(order, 'en_proceso')}
                      >
                        En proceso
                      </button>
                    ) : null}
                    {order.status !== 'completado' ? (
                      <button
                        type="button"
                        className="pp-btn"
                        onClick={() => void handleAdvanceStatus(order, 'completado')}
                      >
                        Completar
                      </button>
                    ) : (
                      <span className="zv-vet-lock-badge" title="Resultado completado e inmutable">
                        <Lock size={14} aria-hidden="true" />
                        <CheckCircle2 size={14} aria-hidden="true" /> Sellado
                      </span>
                    )}
                  </div>
                </article>
              ))
            )}
          </div>
          <p className="zv-vet-disclaimer" role="note">
            {CLINICAL_STANDARDS_DVM_REVIEW_NOTICE}
          </p>
        </section>

        {activePatient ? (
          <SmartExamAnalysisPanel
            portalMode="vet"
            petId={activePatient.petId}
            petName={activePatient.petName}
            species={activePatient.species}
            labOrders={labOrders}
            imagingStudies={imagingStudies}
            clinicId={activeClinic?.id}
            branchId={accessHelpers.activeBranchId || 'main'}
            defaultTab="resumen"
            getIdToken={getIdToken}
            onStatusFeedback={onStatusFeedback}
          />
        ) : null}
      </div>
    );
  }

  // ============================================================================
  // MODE 2: IMAGENOLOGÍA DIAGNÓSTICA (§6.15)
  // ============================================================================
  const handleDownloadImagingFile = async (clinicalFileId: string, fallbackName: string) => {
    if (!signedIn || !getIdToken || !activeClinic) {
      onStatusFeedback('Inicia sesión en la nube para descargar imágenes del vault clínico.');
      return;
    }
    const token = await getIdToken();
    if (!token) return;
    const url = `/api/files/clinical/${encodeURIComponent(clinicalFileId)}/download?clinicId=${encodeURIComponent(
      activeClinic.id
    )}&branchId=${encodeURIComponent(accessHelpers.activeBranchId || 'main')}`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!resp.ok) {
      const errJson = (await resp.json().catch(() => ({}))) as { error?: string };
      onStatusFeedback(errJson.error || `No se pudo descargar el estudio (${resp.status}).`);
      return;
    }
    const contentType = resp.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const payload = (await resp.json()) as { signedUrl?: string };
      if (payload.signedUrl && /^https?:\/\//i.test(payload.signedUrl)) {
        const link = document.createElement('a');
        link.href = payload.signedUrl;
        link.download = fallbackName;
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        link.remove();
        return;
      }
    }
    const blob = await resp.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = fallbackName || 'imagen_clinica';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
  };

  const handleUploadImagingFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activePatient || !activeClinic) return;
    if (file.size > 10 * 1024 * 1024) {
      onStatusFeedback('El archivo supera el límite máximo permitido de 10 MB para imagenología clínica.');
      e.target.value = '';
      return;
    }

    const magic = await validateFileMagicBytes(file);
    if (!magic.valid) {
      onStatusFeedback(magic.error || 'Firma binaria del archivo no válida para imagenología.');
      e.target.value = '';
      return;
    }

    setImagingLocalFile({ file, scope: previewScope });
    setUploadingImaging(true);
    try {
      setImagingFileName(file.name);
      setImagingMimeType(magic.detectedMime || file.type || 'image/jpeg');
      setImagingSizeBytes(file.size);

      if (signedIn && isOnline && getIdToken) {
        const token = await getIdToken();
        if (!token) {
          throw new ClinicalUploadHttpError(
            'Token de sesión ausente. Inicia sesión nuevamente para subir estudios de imagenología.',
            401,
            'MISSING_AUTH_TOKEN'
          );
        }
        const uploaded = await uploadClinicalFileMultipart({
          token,
          clinicId: activeClinic.id,
          branchId: accessHelpers.activeBranchId || 'main',
          petId: activePatient.petId,
          file,
          mimeType: magic.detectedMime || file.type,
          accessScope: 'clinic_and_authorized_owner',
          linkedOpType: 'imaging_study',
        });
        setImagingFileId(uploaded.fileId);
        setImagingStoragePath(uploaded.storagePath);
        setImagingChecksum(uploaded.checksum);
        setImagingPreviewUrl('');
        onStatusFeedback(
          `Archivo "${file.name}" verificado (${uploaded.contentType}) y cargado en el servicio centralizado seguro (${uploaded.storagePath}).`
        );
        return;
      }

      if (file.size <= 680 * 1024) {
        const processed = await processUploadedFile(file);
        setImagingPreviewUrl(processed.fileDataUrl);
      } else {
        setImagingPreviewUrl('');
        onStatusFeedback(
          'Los estudios mayores a 680 KB requieren sesión en la nube activa para almacenarse en el servicio centralizado.'
        );
      }
    } catch (err) {
      if (
        shouldAllowLocalFileFallback({
          signedIn,
          isOnline,
          fileSizeBytes: file.size,
          error: err,
        })
      ) {
        const processed = await processUploadedFile(file);
        setImagingPreviewUrl(processed.fileDataUrl);
        onStatusFeedback(
          'Adjunto validado y embebido en ficha (<=680 KB). Servicio centralizado de Storage no disponible en este entorno.'
        );
      } else {
        setImagingPreviewUrl('');
        onStatusFeedback(
          err instanceof Error
            ? err.message
            : 'No se pudo cargar el estudio al servicio centralizado de Storage.'
        );
      }
    } finally {
      setUploadingImaging(false);
    }
  };

  const handleSaveImaging = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClinic || !activePatient || !imgAccess.allowed) {
      onStatusFeedback(imgAccess.message);
      return;
    }
    const id = sanitizeDocId('img');
    const payload: VeterinaryImagingStudy = {
      id,
      clinicId: activeClinic.id,
      clinicOwnerId: activeClinic.ownerId,
      branchId: accessHelpers.activeBranchId || 'main',
      petId: activePatient.petId,
      petName: activePatient.petName,
      modality,
      anatomicalRegion: region.trim(),
      studyDate,
      findingsReport: findingsReport.trim(),
      impression: impression.trim(),
      radiologistName: accessHelpers.activeOperatorName,
      dicomStudyUid: dicomUid.trim() || undefined,
      dicomSeriesCount: dicomSeries,
      clinicalFileId: imagingFileId || undefined,
      storagePath: imagingStoragePath || undefined,
      fileName: imagingFileName || undefined,
      mimeType: imagingMimeType || undefined,
      fileSizeBytes: imagingSizeBytes || undefined,
      checksum: imagingChecksum || undefined,
      fileDataUrl: imagingPreviewUrl || undefined,
    };
    await onSaveVetOp({
      id,
      opType: 'imaging_study',
      opDate: studyDate,
      title: `${modality.toUpperCase()} ${region} (${activePatient.petName})`,
      status: 'informado',
      branchId: payload.branchId,
      petId: activePatient.petId,
      ownerId: activePatient.ownerId,
      immutable: true,
      payload,
    });
    if (onLogTimelineEvent) {
      await onLogTimelineEvent(activePatient.petId, {
        category: 'examen',
        title: `Estudio de imagen (${modality}): ${region}`,
        date: studyDate,
        clinicName: activeClinic.name,
        facilityType: 'clinica',
        professionalName: accessHelpers.activeOperatorName,
        weightKg: '',
        severityOrDose: dicomUid ? `DICOM ${dicomUid}` : modality,
        nextDueDate: '',
        notes: `Hallazgos: ${findingsReport.trim() || 'Ver informe'}. Impresión: ${impression.trim() || 'Sin impresión registrada'}.`,
      });
    }
    setFindingsReport('');
    setImpression('');
    setImagingFileId('');
    setImagingStoragePath('');
    setImagingFileName('');
    setImagingLocalFile(null);
    setImagingChecksum('');
    setImagingPreviewUrl('');
    onStatusFeedback(`Estudio de imagenología guardado como informado (inmutable) en Zoovio Health.`);
  };

  return (
    <div className="zv-vet-stack">
      {renderFilePreview()}
      <section className="card" aria-labelledby="zvImgTitle">
        <div className="bar">
          <div>
            <h2 id="zvImgTitle">
              <Camera size={18} aria-hidden="true" /> Imagenología diagnóstica y metadatos DICOM
            </h2>
            <p className="muted completeness-meta">
              Registro de radiografías, ecografías, TAC/RM y fotografía clínica con validación de firma binaria (magic bytes), almacenamiento inmutable en Storage (`clinicImaging/` hasta 10 MB) e informe radiológico en Zoovio Health.
            </p>
          </div>
        </div>

        {renderPatientPicker()}

        {!imgAccess.allowed ? (
          <div className="zv-vet-guard-banner" role="alert">
            <ShieldAlert size={16} aria-hidden="true" />
            <span>{imgAccess.message}</span>
          </div>
        ) : activePatient ? (
          <form className="zv-vet-form-card" onSubmit={handleSaveImaging}>
            <div className="wizard-three-col">
              <label className="pp-label">
                Modalidad
                <select
                  className="pp-select"
                  value={modality}
                  onChange={(e) => setModality(e.target.value as ImagingModality)}
                >
                  <option value="radiografia">Radiografía (Rx)</option>
                  <option value="ecografia">Ecografía / Ultrasonido</option>
                  <option value="tomografia">Tomografía (TAC)</option>
                  <option value="resonancia">Resonancia Magnética (RM)</option>
                  <option value="fotografia_clinica">Fotografía clínica</option>
                </select>
              </label>
              <label className="pp-label">
                Región anatómica / proyecciones
                <input
                  className="pp-input"
                  required
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Fecha del estudio
                <input
                  type="date"
                  className="pp-input"
                  value={studyDate}
                  onChange={(e) => setStudyDate(e.target.value)}
                />
              </label>
            </div>

            <div className="wizard-two-col">
              <label className="pp-label">
                Study UID DICOM (metadato interoperable)
                <input
                  className="pp-input"
                  value={dicomUid}
                  onChange={(e) => setDicomUid(e.target.value)}
                  placeholder="Ej. 1.2.840.10008..."
                />
              </label>
              <label className="pp-label">
                Series / Placas
                <input
                  type="number"
                  min={1}
                  className="pp-input"
                  value={dicomSeries}
                  onChange={(e) => setDicomSeries(Number(e.target.value))}
                />
              </label>
            </div>

            <label className="pp-label">
              Hallazgos descriptivos
              <textarea
                className="pp-textarea"
                rows={2}
                required
                value={findingsReport}
                onChange={(e) => setFindingsReport(e.target.value)}
                placeholder="Silueta cardíaca, campos pulmonares, ecotextura hepática..."
              />
            </label>
            <label className="pp-label">
              Impresión radiológica / conclusión
              <input
                className="pp-input"
                value={impression}
                onChange={(e) => setImpression(e.target.value)}
                placeholder="Sin signos de efusión pleural ni consolidación alveolar"
              />
            </label>

            <div className="controls">
              <label className="pp-btn alt">
                <Upload size={14} aria-hidden="true" />
                {uploadingImaging ? 'Validando y cargando...' : 'Subir placa / informe (JPG/PNG/WEBP/PDF <=10MB)'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  className="sr-only"
                  onChange={handleUploadImagingFile}
                />
              </label>
              {imagingLocalFile?.scope === previewScope && imagingFileName && imgAccess.allowed ? <DocumentPreviewAction source={{ file: imagingLocalFile.file }} label="Ver estudio" /> : null}
              {imagingFileName ? (
                <small className="muted">
                  Adjunto verificado: {imagingFileName}
                  {imagingStoragePath ? ' (Storage inmutable)' : ''}
                </small>
              ) : null}
              <button type="submit" className="pp-btn" disabled={uploadingImaging}>
                <Plus size={15} aria-hidden="true" /> Guardar estudio e informe
              </button>
            </div>
          </form>
        ) : null}

        <div className="zv-vet-list">
          {imagingStudies.length === 0 ? (
            <p className="muted">No hay estudios de imagenología registrados.</p>
          ) : (
            imagingStudies.map((st) => (
              <article key={st.id} className="row">
                <div>
                  <strong>
                    {st.petName} · {st.modality} ({st.anatomicalRegion})
                  </strong>
                  <small className="muted tabular-nums">
                    {st.studyDate} · {st.impression || st.findingsReport}
                    {st.fileName ? ` · Adjunto: ${st.fileName}` : ''}
                    {st.dicomStudyUid ? ` · DICOM: ${st.dicomStudyUid}` : ''}
                  </small>
                </div>
                <div className="controls">
                  {!st.clinicalFileId && st.fileDataUrl && patients.some(p=>p.petId===st.petId && accessHelpers.canPerform('access_patient_emr',p,{requiredCategory:'examenes_laboratorio'}).allowed) ? <DocumentPreviewAction label="Ver estudio" source={{ fileDataUrl: st.fileDataUrl, fileName: st.fileName || st.anatomicalRegion }} /> : null}
                  {st.clinicalFileId && <button type="button" className="pp-btn alt" disabled={previewBusy} onClick={()=>void handlePreviewFile(st.clinicalFileId!,st.fileName||st.id,st.petId)}>Ver estudio</button>}
                  {st.clinicalFileId ? (
                    <button
                      type="button"
                      className="pp-btn alt"
                      onClick={() =>
                        void handleDownloadImagingFile(
                          st.clinicalFileId!,
                          st.fileName || `${st.id}.jpg`
                        )
                      }
                    >
                      <Download size={14} aria-hidden="true" /> Descargar placa
                    </button>
                  ) : null}
                  <span className="zv-vet-lock-badge" title="Estudio informado inmutable">
                    <Lock size={14} aria-hidden="true" /> Informado
                  </span>
                </div>
              </article>
            ))
          )}
        </div>
      </section>

      {activePatient ? (
        <SmartExamAnalysisPanel
          portalMode="vet"
          petId={activePatient.petId}
          petName={activePatient.petName}
          species={activePatient.species}
          labOrders={labOrders}
          imagingStudies={imagingStudies}
          clinicId={activeClinic?.id}
          branchId={accessHelpers.activeBranchId || 'main'}
          defaultTab="interpretar"
          getIdToken={getIdToken}
          onStatusFeedback={onStatusFeedback}
        />
      ) : null}
    </div>
  );
};

