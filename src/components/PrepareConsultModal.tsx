import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  CheckSquare,
  Download,
  FileText,
  RotateCcw,
  Send,
  ShieldAlert,
  Stethoscope,
  X,
} from 'lucide-react';
import { useAccessibleModal } from '../hooks/useAccessibleModal';
import { confirmConsultPrepSendIntent, resolveConsultPrepSendIntent, type ConsultPrepSendIntent } from '../lib/consultPrepSendIntent';
import {
  buildConsultationPrepText,
  CONSULT_CHECKLIST_ITEMS,
  createEmptyConsultPrepDraft,
  downloadConsultationPrepTxt,
  hasConsultPrepInput,
  getPrepAppointmentSuggestion,
  selectRecentConsultAntecedents,
  type AttendingClinicMatchSource,
  type ConsultPrepHistorySource,
  type ResolvedAttendingClinic,
} from '../lib/consultPrep';
import type { Appointment, Clinic, ConsultPrepChecklist, ConsultPrepDraft } from '../types/zoovioPet';

interface PrepareConsultModalProps {
  demo?: boolean;
  open: boolean;
  petId: string;
  petName: string;
  speciesLabel: string;
  historyEntries: ConsultPrepHistorySource[];
  draft: ConsultPrepDraft;
  availableClinics?: Clinic[];
  appointment?: Appointment;
  resolvedClinicInfo?: ResolvedAttendingClinic;
  onChangeDraft: (petId: string, nextDraft: ConsultPrepDraft) => void;
  onSendToClinic?: (params: {
    clinic: Clinic;
    draft: ConsultPrepDraft;
    requestId: string;
  }) => Promise<{ clinicName: string; packetId: string; chatConfirmed?: boolean }>;
  onClose: () => void;
  sendMemory?: { current: Map<string, ConsultPrepSendIntent> };
  sendScope?: string;
}

const MATCH_SOURCE_LABELS: Record<AttendingClinicMatchSource, string> = {
  cita_activa: 'Detectada por cita registrada',
  pasaporte: 'Clínica habitual del pasaporte',
  chat_directo: 'Canal directo activo',
  historial: 'Detectada en historial clínico',
  directorio: 'Clínica disponible del directorio',
  ninguna: 'Sin clínica vinculada',
};

export function PrepareConsultModal({
  open, demo = false,
  petId,
  petName,
  speciesLabel,
  historyEntries,
  draft,
  availableClinics = [],
  appointment,
  resolvedClinicInfo,
  onChangeDraft,
  onSendToClinic,
  onClose,
  sendMemory,
  sendScope = petId,
}: PrepareConsultModalProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [downloadFeedback, setDownloadFeedback] = useState('');
  const [sendError, setSendError] = useState('');
  const [sendingToClinic, setSendingToClinic] = useState(false);
  const [selectedClinicId, setSelectedClinicId] = useState('');

  const sendingRef = useRef(false);
  const intentRef = useRef<ConsultPrepSendIntent | null>(null);
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine);
  const requestClose = () => { if (!sendingRef.current) onClose(); };
  useAccessibleModal(open, panelRef, requestClose);
  useEffect(() => {
    if (!open) return;
    const syncConnection = () => setOnline(navigator.onLine);
    syncConnection();
    window.addEventListener('online', syncConnection);
    window.addEventListener('offline', syncConnection);
    return () => {
      window.removeEventListener('online', syncConnection);
      window.removeEventListener('offline', syncConnection);
    };
  }, [open]);

  const antecedents = useMemo(
    () => selectRecentConsultAntecedents(historyEntries, 6),
    [historyEntries]
  );

  const activeClinics = useMemo(() => availableClinics.filter(c => c.isActive !== false), [availableClinics]);
  const suggested = getPrepAppointmentSuggestion(appointment, petId, activeClinics);
  const initialClinicId = suggested.clinicId;

  useEffect(() => {
    if (!open) return;
    setDownloadFeedback('');
    setSendError('');
    setSelectedClinicId(initialClinicId);
    // Preserve the user's selection across directory refreshes while this pet's modal is open.
  }, [open, petId]);

  if (!open) return null;

  const targetClinic = activeClinics.find(c => c.id === selectedClinicId) || null;

  const hasInfo = hasConsultPrepInput(draft);
  const intentKey = JSON.stringify([petId, targetClinic?.id || '', targetClinic?.ownerId || '', draft]);
  const scopedMemory = sendMemory?.current;
  const previousIntent = scopedMemory?.get(sendScope) || intentRef.current;
  const alreadyConfirmed = previousIntent?.key === intentKey && previousIntent.confirmed;
  const rememberIntent = (intent: ConsultPrepSendIntent) => {
    intentRef.current = intent;
    scopedMemory?.set(sendScope, intent);
  };
  const canSendToClinic = Boolean(onSendToClinic && targetClinic && hasInfo && !sendingToClinic && online && !alreadyConfirmed);

  const updateField = <K extends keyof ConsultPrepDraft>(
    key: K,
    value: ConsultPrepDraft[K]
  ) => {
    setDownloadFeedback('');
    setSendError('');
    onChangeDraft(petId, { ...draft, [key]: value });
  };

  const toggleChecklist = (key: keyof ConsultPrepChecklist) => {
    setDownloadFeedback('');
    setSendError('');
    onChangeDraft(petId, {
      ...draft,
      checklist: {
        ...draft.checklist,
        [key]: !draft.checklist[key],
      },
    });
  };

  const handleResetNotes = () => {
    setDownloadFeedback('Notas de preparación reiniciadas para esta sesión.');
    setSendError('');
    onChangeDraft(petId, createEmptyConsultPrepDraft());
  };

  const handleDownloadTxt = () => {
    const text = buildConsultationPrepText({
      petName,
      speciesLabel,
      draft,
      antecedents,
    });
    const filename = downloadConsultationPrepTxt(text, petName);
    setSendError('');
    setDownloadFeedback(
      `Archivo "${filename}" descargado en UTF-8. Tus registros originales en Zoovio Pet no fueron modificados.`
    );
  };

  const handleSendClick = async () => {
    if (!onSendToClinic || !targetClinic || !hasInfo || sendingRef.current || !navigator.onLine || alreadyConfirmed) return;
    const intent = resolveConsultPrepSendIntent(previousIntent, intentKey, () => `pkt_${crypto.randomUUID()}`);
    rememberIntent(intent);
    sendingRef.current = true;
    setSendingToClinic(true);
    setSendError('');
    setDownloadFeedback('');
    try {
      const result = await onSendToClinic({ clinic: targetClinic, draft, requestId: intent.requestId });
      rememberIntent(confirmConsultPrepSendIntent(intent));
      setDownloadFeedback(
        demo ? 'Preparación y mensaje guardados solo en ambos perfiles de esta demo.' : `Preparación confirmada en las fichas recibidas de ${result.clinicName}.${result.chatConfirmed ? ' También se confirmó el mensaje en el chat.' : ' La entrega por chat no está confirmada.'}`
      );
    } catch (err) {
      setSendError(
        err instanceof Error
          ? err.message
          : 'No se pudo enviar la preparación de consulta a la clínica en este momento.'
      );
    } finally {
      sendingRef.current = false;
      setSendingToClinic(false);
    }
  };

  const completedChecklistCount = CONSULT_CHECKLIST_ITEMS.filter(
    (item) => draft.checklist[item.key]
  ).length;

  const matchLabel = targetClinic && targetClinic.id === suggested.clinicId
    ? MATCH_SOURCE_LABELS.cita_activa
    : '';

  return (
    <div
      className="pp-modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div
        ref={panelRef}
        className="pp-modal-panel pp-modal-wide zds-preparation-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="prepareConsultTitle"
        aria-describedby="prepareConsultSubtitle"
        tabIndex={-1}
      >
        <div className="pp-modal-header">
          <div>
            <h2 id="prepareConsultTitle" className="pp-modal-title">
              <Stethoscope size={20} aria-hidden="true" />
              Preparar consulta · {petName}
            </h2>
            <p id="prepareConsultSubtitle" className="muted pp-modal-subtitle">
              Diligencia los síntomas, dudas y antecedentes antes de la cita. Cuando completes la
              información podrás enviarla directamente a la clínica veterinaria que atiende a {petName}.
            </p>
          </div>
          <button
            type="button"
            className="pp-modal-close-btn"
            aria-label="Cerrar ventana de preparación de consulta"
            onClick={requestClose}
            disabled={sendingToClinic}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="pp-modal-body prep-modal-grid">
          <fieldset className="prep-form-col" disabled={sendingToClinic} style={{border:0,padding:0,margin:0,minWidth:0}}>
            <label className="pp-label" htmlFor="prepReasonInput">
              Motivo de consulta
              <textarea
                id="prepReasonInput"
                className="pp-textarea"
                rows={2}
                maxLength={500}
                placeholder="Ej. Control por picazón en orejas, revisión de vacunas o decaimiento."
                value={draft.reason}
                onChange={(e) => updateField('reason', e.target.value)}
              />
            </label>

            {!draft.reason.trim() && suggested.reason && (
              <button type="button" className="pp-btn alt" onClick={() => updateField('reason', suggested.reason)}>
                Usar motivo de la cita: {suggested.reason}
              </button>
            )}

            <label className="pp-label" htmlFor="prepSymptomsInput">
              Síntomas y observaciones
              <textarea
                id="prepSymptomsInput"
                className="pp-textarea"
                rows={3}
                maxLength={1000}
                placeholder="Describe qué has notado en su comportamiento, apetito, piel, digestión o movilidad."
                value={draft.symptoms}
                onChange={(e) => updateField('symptoms', e.target.value)}
              />
            </label>

            <div className="wizard-two-col">
              <label className="pp-label" htmlFor="prepOnsetDate">
                Fecha aproximada de inicio
                <input
                  id="prepOnsetDate"
                  type="date"
                  className="pp-input"
                  value={draft.onsetDate}
                  onChange={(e) => updateField('onsetDate', e.target.value)}
                />
              </label>

              <label className="pp-label" htmlFor="prepFrequency">
                Frecuencia
                <input
                  id="prepFrequency"
                  type="text"
                  className="pp-input"
                  maxLength={120}
                  placeholder="Ej. Varias veces al día / intermitente"
                  value={draft.frequency}
                  onChange={(e) => updateField('frequency', e.target.value)}
                />
              </label>
            </div>

            <label className="pp-label" htmlFor="prepEvolution">
              Evolución y cambios observados
              <textarea
                id="prepEvolution"
                className="pp-textarea"
                rows={2}
                maxLength={600}
                placeholder="¿Ha mejorado, empeorado o cambiado desde que comenzó?"
                value={draft.evolution}
                onChange={(e) => updateField('evolution', e.target.value)}
              />
            </label>

            <label className="pp-label" htmlFor="prepQuestions">
              Preguntas para el veterinario
              <textarea
                id="prepQuestions"
                className="pp-textarea"
                rows={3}
                maxLength={1000}
                placeholder="Ej. ¿Necesita exámenes previos? ¿Qué cuidados en casa recomiendan? ¿Cuándo es el próximo control?"
                value={draft.questions}
                onChange={(e) => updateField('questions', e.target.value)}
              />
            </label>

            <details className="zds-preparation-checklist"><summary>Lista de preparación · {completedChecklistCount}/{CONSULT_CHECKLIST_ITEMS.length}</summary>
            <fieldset className="summary-sections-fieldset">
              <legend>
                <CheckSquare size={15} aria-hidden="true" /> Lista interactiva de preparación (
                {completedChecklistCount}/{CONSULT_CHECKLIST_ITEMS.length})
              </legend>
              <div className="prep-checklist-stack">
                {CONSULT_CHECKLIST_ITEMS.map((item) => (
                  <label key={item.key} className="wizard-checkbox-row">
                    <input
                      type="checkbox"
                      checked={draft.checklist[item.key]}
                      onChange={() => toggleChecklist(item.key)}
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </fieldset></details>

            <div className="prep-clinic-target-box">
              <div className="prep-clinic-target-head">
                <Building2 size={16} aria-hidden="true" />
                <div>
                  <strong>Clínica veterinaria destinataria</strong>
                  {targetClinic ? (
                    <span className="muted">
                      {targetClinic.name}
                      {targetClinic.city ? ` · ${targetClinic.city}` : ''}
                      {matchLabel ? ` · ${matchLabel}` : ''}
                    </span>
                  ) : (
                    <span className="muted">
                      Selecciona la clínica destinataria antes de compartir tus notas.
                    </span>
                  )}
                </div>
              </div>

              {resolvedClinicInfo?.matchedByNameOnly ? (
                <p className="muted prep-helper-text">
                  Tu pasaporte menciona «{resolvedClinicInfo.matchedByNameOnly}». Selecciona una
                  clínica activa del directorio para enviar la ficha directamente:
                </p>
              ) : null}

              {activeClinics.length > 0 ? (
                <label className="pp-label" htmlFor="prepTargetClinicSelect">
                  Enviar a la clínica que atiende a {petName}
                  <select
                    id="prepTargetClinicSelect"
                    className="pp-select"
                    value={targetClinic?.id || ''}
                    onChange={(e) => {
                      setSelectedClinicId(e.target.value);
                      setSendError('');
                    }}
                  >
                    <option value="">Selecciona una clínica</option>
                    {activeClinics.map((clinic) => (
                      <option key={clinic.id} value={clinic.id}>
                        {clinic.name}
                        {clinic.vetName ? ` — ${clinic.vetName}` : ''}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <p className="muted prep-helper-text">
                  Agenda o vincula primero una clínica veterinaria activa para habilitar el envío
                  directo desde aquí.
                </p>
              )}

              {onSendToClinic && !online && <p className="muted prep-helper-text" role="status">Sin conexión. Tus notas se conservan en esta sesión; podrás enviarlas cuando vuelvas a conectarte.</p>}
              {alreadyConfirmed && <p className="muted prep-helper-text" role="status">Esta preparación ya fue enviada; no necesitas repetirla.</p>}
              {!onSendToClinic && <p className="muted prep-helper-text">El envío directo no está disponible en esta sesión. Puedes preparar y descargar tus notas.</p>}
              {!hasInfo ? (
                <p className="muted prep-helper-text">
                  Diligencia el motivo, síntomas, preguntas o lista de preparación para habilitar el
                  botón de envío.
                </p>
              ) : null}
            </div>
          </fieldset>

          <aside className="prep-antecedents-col" aria-label="Antecedentes clínicos recientes">
            <div className="prep-antecedents-head">
              <h3>
                <FileText size={16} aria-hidden="true" />
                Antecedentes clínicos recientes ({antecedents.length})
              </h3>
              <p className="muted prep-helper-text">
                {demo ? `Se incluyen hasta 6 eventos ficticios de ${petName}. No se envía información a una clínica real.` : `Se incluyen hasta 6 eventos reales recientes de ${petName} (sin registros ficticios de ejemplo), mostrando su origen y estado de verificación.`}
              </p>
            </div>

            {antecedents.length === 0 ? (
              <div className="prep-empty-box">
                <p className="muted">
                  Aún no hay eventos clínicos reales registrados para {petName}.
                </p>
              </div>
            ) : (
              <ul className="prep-antecedents-list">
                {antecedents.map((item) => {
                  const isVetIssued = item.originLabel === 'Emitido por veterinaria';
                  return (
                    <li key={item.id} className="prep-antecedent-card">
                      <div className="prep-antecedent-top">
                        <span className="prep-antecedent-date tabular-nums">{item.date}</span>
                        <span
                          className={`prep-origin-badge ${
                            isVetIssued ? 'vet-issued' : 'owner-contributed'
                          }`}
                        >
                          {item.originLabel}
                        </span>
                      </div>
                      <strong className="prep-antecedent-title">
                        [{item.typeLabel}] {item.title}
                      </strong>
                      {item.clinic ? (
                        <small className="muted">Fuente: {item.clinic}</small>
                      ) : null}
                      {item.notes ? (
                        <p className="prep-antecedent-notes">{item.notes}</p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="prep-disclaimer-box" role="note">
              <AlertTriangle size={16} aria-hidden="true" />
              <div>
                <strong>Aviso sobre la guía de consulta</strong>
                <p>
                  Esta preparación es una guía redactada por el propietario. No constituye un
                  historial médico certificado ni reemplaza la valoración del médico veterinario.
                </p>
              </div>
            </div>

            <div className="prep-privacy-note">
              <ShieldAlert size={15} aria-hidden="true" />
              <span>
                {demo ? 'Practica solo con datos ficticios. Las notas se conservan temporalmente en la demo y no se comparten fuera de ella.' : 'Privacidad: tus notas solo se comparten cuando presionas Enviar y se dirigen únicamente a la clínica veterinaria seleccionada; no modifican el historial certificado.'}
              </span>
            </div>
          </aside>
        </div>

        {downloadFeedback ? (
          <p className="quick-summary-status prep-send-success" role="status" aria-live="polite">
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>{downloadFeedback}</span>
          </p>
        ) : null}

        {sendError ? (
          <p className="chat-error" role="alert">
            {sendError}
          </p>
        ) : null}

        <div className="pp-modal-footer zds-preparation-actions" aria-busy={sendingToClinic}>
          <button
            type="button"
            id="sendConsultPrepToClinicBtn"
            className="pp-btn"
            disabled={!canSendToClinic}
            onClick={() => void handleSendClick()}
          >
            <Send size={16} aria-hidden="true" />
            <span>
              {sendingToClinic
                ? 'Enviando a clínica…'
                : alreadyConfirmed
                ? 'Preparación ya enviada'
                : targetClinic
                ? `${demo ? 'Simular envío a' : 'Enviar a'} ${targetClinic.name}`
                : 'Enviar a clínica veterinaria'}
            </span>
          </button>
          <button
            type="button"
            id="downloadConsultPrepTxt"
            className="pp-btn alt"
            onClick={handleDownloadTxt}
          >
            <Download size={16} aria-hidden="true" />
            Descargar preparación
          </button>
          <button
            type="button"
            className="pp-btn alt"
            disabled={sendingToClinic}
            onClick={() => { if (window.confirm('¿Limpiar todas las notas de preparación de esta mascota?')) handleResetNotes(); }}
          >
            <RotateCcw size={16} aria-hidden="true" />
            Limpiar notas
          </button>
          <button
            type="button"
            className="pp-btn alt"
            onClick={requestClose}
            disabled={sendingToClinic}
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}

