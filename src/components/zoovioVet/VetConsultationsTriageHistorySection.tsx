import '../zoovio-ecosystem.css';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  HeartPulse,
  Lock,
  Plus,
  RotateCcw,
  ShieldAlert,
  Stethoscope,
  Syringe,
} from 'lucide-react';
import { sanitizeDocId } from '../../lib/files';
import { orderConsultationReferences } from '../../lib/contextualIntelligence';
import { patientReviewTasks } from '../../lib/anticipatoryExperience';
import { buildProactiveCareTasks, type CareKind } from '../../lib/proactiveCare';
import { formatClinicalDate, localDateIso } from '../../lib/zoovioDesign';
import { isValidCareDate } from '../../lib/intelligentContinuity';
import { resolveJourneyContext } from '../../lib/unifiedJourney';
import {
  buildClinicalDocumentationDraft,
  type ClinicalDocumentationDraft,
  type ClinicalDraftFocus,
} from '../../lib/ecosystemPillars';
import {
  calculateWaitMinutes,
  clearConsultationDraft,
  CONSULTATION_STATE_LABELS,
  createEmptyStructuredVitals,
  detectConsultationDuplicate,
  evaluateVitalsAnomalies,
  formatPetBotVetDraftSuggestion,
  formatVitalSummaryLine,
  loadConsultationDraft,
  saveConsultationDraft,
  sortTriageQueue,
  TRIAGE_PRIORITY_META,
} from '../../lib/zoovioVet';
import {
  inferVaccineProtocolId,
  suggestNextVaccineDose,
  type VaccineDoseRegimen,
  type VaccineProtocolId,
} from '../../lib/vaccineSchedule';
import { PetTimelinePanel, type ClinicalEventDraft } from '../PetTimelinePanel';
import { VaccineSuggestionPanel } from '../VaccineSuggestionPanel';
import { WeightEvolutionTimelineCard } from '../WeightEvolutionTimelineCard';
import type {
  ConsultationState,
  RecordCategory,
  StructuredVitalsPayload,
  TriagePriorityLevel,
  VeterinaryTriageEntry,
} from '../../types/zoovioPet';
import type { VetWorkspaceSharedProps } from './vetWorkspaceTypes';

export type ConsultTriageHistoryMode =
  | 'triaje'
  | 'consultas'
  | 'historia'
  | 'diagnosticos'
  | 'vacunacion';

interface Props extends VetWorkspaceSharedProps {
  mode: ConsultTriageHistoryMode;
}

interface ConsultationDraftForm {
  consultationDate: string;
  consultationType: RecordCategory;
  title: string;
  chiefComplaint: string;
  subjectiveAnamnesis: string;
  objectiveExam: string;
  assessmentDiagnosis: string;
  planTreatment: string;
  followUpDate: string;
  weightKg: string;
  state: ConsultationState;
}

function emptyConsultationForm(today: string): ConsultationDraftForm {
  return { consultationDate: today, consultationType: 'consulta', title: '', chiefComplaint: '',
    subjectiveAnamnesis: '', objectiveExam: '', assessmentDiagnosis: '', planTreatment: '',
    followUpDate: '', weightKg: '', state: 'borrador' };
}

export const VetConsultationsTriageHistorySection: React.FC<Props> = ({
  mode,
  userUid,
  activeClinic,
  clinicTheme,
  patients,
  activePatient,
  appointments,
  packets,
  selectedConsultAppointmentId,
  onSelectPatient, onNavigateSection,
  accessHelpers,
  triageEntries,
  labOrders,
  medicationPlans,
  weightPointsByPet,
  timelineEventsByPet,
  addendaByRecordId,
  allMedicalRecords = [],
  onSaveVetOp,
  onEmitAudit,
  onLogTimelineEvent,
  onAddManualWeightCheckpoint,
  onVerifyPendingRecord,
  onOpenAddendumModal,
  onStatusFeedback,
  isOnline,
}) => {
  const todayIso = localDateIso(new Date());
  const journey = resolveJourneyContext({appointmentId:selectedConsultAppointmentId||'',petId:activePatient?.petId||'',ownerId:activePatient?.ownerId||'',clinicId:activeClinic?.id||'',clinicOwnerId:activeClinic?.ownerId||'',branchId:accessHelpers.activeBranchId,allowedBranchIds:['admin_establecimiento','director_medico'].includes(accessHelpers.activeRole)?undefined:accessHelpers.allowedBranchIds,canRead:Boolean(activePatient&&accessHelpers.canPerform('access_patient_emr',activePatient,{requiredCategory:'consultas'}).allowed),appointments,packets});

  // ============================================================================
  // Triage State (§6.4)
  // ============================================================================
  const [triageComplaint, setTriageComplaint] = useState('');
  const [triagePriority, setTriagePriority] = useState<TriagePriorityLevel>('urgente_II');
  const [triageTemp, setTriageTemp] = useState('');
  const [triageHr, setTriageHr] = useState('');
  const [triageRr, setTriageRr] = useState('');
  const [triagePain, setTriagePain] = useState(false);
  const [reassessTargetId, setReassessTargetId] = useState<string | null>(null);
  const [reassessPriority, setReassessPriority] = useState<TriagePriorityLevel>('urgente_II');
  const [reassessNote, setReassessNote] = useState('');

  // ============================================================================
  // Consultation Workflow State (§6.5, §6.27)
  // ============================================================================
  const [consultForm, setConsultForm] = useState<ConsultationDraftForm>(()=>emptyConsultationForm(todayIso));
  const [savedConsultation, setSavedConsultation] = useState<{petId:string; title:string; followUpDate:string}|null>(null);
  const submitInProgress = useRef(false);
  const [savedDraftTimestamp, setSavedDraftTimestamp] = useState('');
  const [recoveryPending, setRecoveryPending] = useState(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [consultStep,setConsultStep] = useState(0);
  const stageHeadingRef = useRef<HTMLDivElement>(null);
  const stageNavigationRequested = useRef(false);
  const navigateConsultStep = (step: number) => {
    if (step === consultStep) return;
    stageNavigationRequested.current = true;
    setConsultStep(step);
  };
  useEffect(() => {
    if (!stageNavigationRequested.current) return;
    stageNavigationRequested.current = false;
    stageHeadingRef.current?.focus({ preventScroll: true });
    stageHeadingRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [consultStep]);
  const [reviewConfirmed,setReviewConfirmed] = useState(false);
  const [template,setTemplate] = useState('');
  const [consultValidationError, setConsultValidationError] = useState('');
  const [savingConsult, setSavingConsult] = useState(false);
  const [petBotSuggestion, setPetBotSuggestion] = useState('');
  const [aiDraftFocus, setAiDraftFocus] = useState<ClinicalDraftFocus>('general');
  const [aiDocDraft, setAiDocDraft] = useState<ClinicalDocumentationDraft | null>(null);
  const [aiAssistApplied, setAiAssistApplied] = useState(false);

  // ============================================================================
  // Structured Vitals State (§6.7)
  // ============================================================================
  const [vitals, setVitals] = useState<StructuredVitalsPayload>(() =>
    createEmptyStructuredVitals(activePatient?.species || 'Perro', accessHelpers.activeOperatorName)
  );
  const [savingVitals, setSavingVitals] = useState(false);

  // ============================================================================
  // Diagnostics & Management Plan State (§6.8)
  // ============================================================================
  const [diagTitle, setDiagTitle] = useState('');
  const [diagCertainty, setDiagCertainty] = useState<'presuntivo' | 'confirmado' | 'diferencial'>('presuntivo');
  const [diagCode, setDiagCode] = useState('');
  const [diagDate, setDiagDate] = useState(todayIso);
  const [diagPlan, setDiagPlan] = useState('');
  const [diagFollowUp, setDiagFollowUp] = useState('');
  const [savingDiag, setSavingDiag] = useState(false);

  // ============================================================================
  // Vaccination & Deworming State (§6.10)
  // ============================================================================
  const [vacKind, setVacKind] = useState<'vacuna' | 'desparasitacion'>('vacuna');
  const [vacTitle, setVacTitle] = useState('Vacuna Polivalente');
  const [vacDate, setVacDate] = useState(todayIso);
  const [vacLot, setVacLot] = useState('');
  const [vacManufacturer, setVacManufacturer] = useState('');
  const [vacRoute, setVacRoute] = useState('Subcutánea');
  const [vacRegimen, setVacRegimen] = useState<VaccineDoseRegimen>('estandar');
  const [vacProtocol, setVacProtocol] = useState<VaccineProtocolId>('polivalente_canina');
  const [vacNextDue, setVacNextDue] = useState(() =>
    suggestNextVaccineDose({
      protocolId: 'polivalente_canina',
      applicationDate: todayIso,
      regimen: 'estandar',
    }).suggestedDate
  );
  const [vacNotes, setVacNotes] = useState('');
  const [savingVac, setSavingVac] = useState(false);

  useEffect(() => {
    if (!activePatient) return;
    setVitals(createEmptyStructuredVitals(activePatient.species, accessHelpers.activeOperatorName));
    const inferred = inferVaccineProtocolId('Polivalente', activePatient.species);
    setVacProtocol(inferred);
    const localDraft = loadConsultationDraft<ConsultationDraftForm>(userUid, activePatient.petId);
    if (localDraft) {
      setSavedDraftTimestamp(localDraft.savedAtIso);
      setRecoveryPending(true);
      setAutoSaveStatus('saved');
    } else {
      setSavedDraftTimestamp('');
      setRecoveryPending(false);
      setAutoSaveStatus('idle');
    }
    setConsultValidationError('');
    setPetBotSuggestion('');
  }, [activePatient?.petId, activePatient?.species, userUid, accessHelpers.activeOperatorName]);

  useEffect(() => {
    if (recoveryPending || mode !== 'consultas' || !activePatient || !accessHelpers.canPerform('edit_consultation_draft', activePatient, {requiresClinicalWrite:true, requiredCategory:'consultas'}).allowed) return;
    const hasDraftContent = Boolean(
      consultForm.title.trim() ||
        consultForm.chiefComplaint.trim() ||
        consultForm.subjectiveAnamnesis.trim() ||
        consultForm.objectiveExam.trim() ||
        consultForm.assessmentDiagnosis.trim() ||
        consultForm.planTreatment.trim() ||
        consultForm.weightKg.trim() || consultForm.followUpDate.trim()
    );
    if (!hasDraftContent) return;
    // A new local draft must not inherit the previous publication confirmation.
    setSavedConsultation(null);

    const saved = saveConsultationDraft(userUid, activePatient.petId, consultForm);
    if(saved) setSavedDraftTimestamp(new Date().toISOString());
    setAutoSaveStatus(saved?'saved':'error');
  }, [mode, activePatient, consultForm, userUid, recoveryPending]);

  useEffect(()=>{setReviewConfirmed(false);},[consultForm]);

  const sortedTriage = useMemo(() => sortTriageQueue(triageEntries), [triageEntries]);

  const activeEvents = useMemo(
    () => (activePatient ? timelineEventsByPet[activePatient.petId] || [] : []),
    [activePatient, timelineEventsByPet]
  );

  const activeWeightPoints = useMemo(
    () => (activePatient ? weightPointsByPet[activePatient.petId] || [] : []),
    [activePatient, weightPointsByPet]
  );

  const vitalsAnomalies = useMemo(() => evaluateVitalsAnomalies(vitals), [vitals]);

  const emrAccess = useMemo(
    () => accessHelpers.canPerform('access_patient_emr', activePatient),
    [accessHelpers, activePatient]
  );
  const clinicalWriteAccess = useMemo(
    () =>
      accessHelpers.canPerform('edit_consultation_draft', activePatient, {
        requiresClinicalWrite: true,
        requiredCategory: 'consultas',
      }),
    [accessHelpers, activePatient]
  );
  const finalizeAccess = useMemo(
    () =>
      accessHelpers.canPerform('finalize_consultation', activePatient, {
        requiresClinicalWrite: true,
        requiredCategory: 'consultas',
      }),
    [accessHelpers, activePatient]
  );

  // Patient selector bar helper
  const renderPatientPicker = () => (
    <div className="zv-vet-patient-context-bar">
      <label className="pp-label zv-vet-inline-select">
        Paciente activo en atención
        <select
          className="pp-select"
          value={activePatient?.petId || ''}
          onChange={(e) => onSelectPatient(e.target.value)}
        >
          {patients.length === 0 ? <option value="">Sin pacientes vinculados</option> : null}
          {patients.map((p) => (
            <option key={p.petId} value={p.petId}>
              {p.petName} ({p.species}) · {p.isProvisional ? 'Provisional' : p.zoovioId || 'Vinculado'}
            </option>
          ))}
        </select>
      </label>
      {activePatient?.allergies && activePatient.allergies.length > 0 ? (
        <div className="zv-vet-allergy-alert" role="status">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>
            <strong>Alerta clínica · Alergias:</strong> {activePatient.allergies.join(', ')}
          </span>
        </div>
      ) : null}
    </div>
  );

  // ============================================================================
  // MODE 1: TRIAJE (§6.4)
  // ============================================================================
  if (mode === 'triaje') {
    const canTriage = accessHelpers.canPerform('perform_triage', activePatient);

    const handleCreateTriage = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!canTriage.allowed || !activeClinic || !activePatient) {
        onStatusFeedback(canTriage.message || 'Selecciona un paciente para registrar triaje.');
        return;
      }
      if (!triageComplaint.trim()) {
        onStatusFeedback('Describe el motivo principal de ingreso en triaje.');
        return;
      }
      const id = sanitizeDocId('trj');
      const nowIso = new Date().toISOString();
      const entry: VeterinaryTriageEntry = {
        id,
        clinicId: activeClinic.id,
        clinicOwnerId: activeClinic.ownerId,
        branchId: accessHelpers.activeBranchId || 'main',
        petId: activePatient.petId,
        petName: activePatient.petName,
        species: activePatient.species,
        arrivalAtIso: nowIso,
        chiefComplaint: triageComplaint.trim().slice(0, 200),
        priority: triagePriority,
        temperatureC: triageTemp.trim(),
        heartRateBpm: triageHr.trim(),
        respiratoryRateRpm: triageRr.trim(),
        painFlag: triagePain,
        status: 'en_espera',
        assignedProfessionalName: accessHelpers.activeOperatorName,
        reassessments: [],
      };
      try {
        await onSaveVetOp({
          id,
          opType: 'triage',
          opDate: nowIso.slice(0, 10),
          title: `Triaje ${activePatient.petName}: ${entry.chiefComplaint}`,
          status: entry.status,
          branchId: entry.branchId,
          petId: activePatient.petId,
          ownerId: activePatient.ownerId,
          payload: entry,
        });
        if (onEmitAudit) {
          await onEmitAudit({
            petId: activePatient.petId,
            ownerId: activePatient.ownerId,
            action: 'registrar_triaje_vet',
            targetType: 'vet_op',
            targetId: id,
            summary: `Triaje (${TRIAGE_PRIORITY_META[triagePriority].label}) registrado para ${activePatient.petName}.`,
          });
        }
        setTriageComplaint('');
        setTriageTemp('');
        setTriageHr('');
        setTriageRr('');
        setTriagePain(false);
        onStatusFeedback(`Triaje registrado para ${activePatient.petName}.`);
      } catch (err) {
        onStatusFeedback(
          err instanceof Error ? err.message : 'No fue posible registrar el triaje en este momento.'
        );
      }
    };

    const handleUpdateTriageStatus = async (
      entry: VeterinaryTriageEntry,
      nextStatus: VeterinaryTriageEntry['status']
    ) => {
      if (!canTriage.allowed) {
        onStatusFeedback(canTriage.message);
        return;
      }
      const updated: VeterinaryTriageEntry = { ...entry, status: nextStatus };
      await onSaveVetOp({
        id: entry.id,
        opType: 'triage',
        opDate: entry.arrivalAtIso.slice(0, 10),
        title: `Triaje ${entry.petName}: ${entry.chiefComplaint}`,
        status: nextStatus,
        branchId: entry.branchId,
        petId: entry.petId,
        payload: updated,
      });
      onStatusFeedback(`Estado de triaje de ${entry.petName} actualizado a "${nextStatus}".`);
    };

    const handleAppendReassessment = async (entry: VeterinaryTriageEntry) => {
      if (!canTriage.allowed || !reassessNote.trim()) {
        onStatusFeedback('Ingresa la nota clínica de reevaluación.');
        return;
      }
      const updated: VeterinaryTriageEntry = {
        ...entry,
        priority: reassessPriority,
        reassessments: [
          ...entry.reassessments,
          {
            id: sanitizeDocId('re'),
            atIso: new Date().toISOString(),
            priority: reassessPriority,
            notes: reassessNote.trim().slice(0, 240),
            actorName: accessHelpers.activeOperatorName,
          },
        ],
      };
      await onSaveVetOp({
        id: entry.id,
        opType: 'triage',
        opDate: entry.arrivalAtIso.slice(0, 10),
        title: `Triaje ${entry.petName}: ${entry.chiefComplaint}`,
        status: entry.status,
        branchId: entry.branchId,
        petId: entry.petId,
        payload: updated,
      });
      setReassessTargetId(null);
      setReassessNote('');
      onStatusFeedback(`Reevaluación agregada al triaje de ${entry.petName}.`);
    };

    return (
      <div className="zv-vet-stack">
        <section className="card" aria-labelledby="zvTriageTitle">
          <div className="bar">
            <div>
              <h2 id="zvTriageTitle">
                <AlertTriangle size={18} aria-hidden="true" /> Triaje veterinario y sala de espera
              </h2>
              <p className="muted completeness-meta">
                Clasificación clínica por nivel de urgencia (I–IV), control de tiempos de espera y reevaluaciones con trazabilidad.
              </p>
            </div>
          </div>

          {renderPatientPicker()}

          {!canTriage.allowed ? (
            <div className="zv-vet-guard-banner" role="alert">
              <ShieldAlert size={16} aria-hidden="true" />
              <span>{canTriage.message}</span>
            </div>
          ) : activePatient ? (
            <form className="zv-vet-form-card" onSubmit={handleCreateTriage}>
              <h3>Nuevo ingreso a triaje · {activePatient.petName}</h3>
              <div className="wizard-two-col">
                <label className="pp-label">
                  Nivel de prioridad clínica
                  <select
                    className="pp-select"
                    value={triagePriority}
                    onChange={(e) => setTriagePriority(e.target.value as TriagePriorityLevel)}
                  >
                    {Object.entries(TRIAGE_PRIORITY_META).map(([k, m]) => (
                      <option key={k} value={k}>
                        {m.label} (meta &le; {m.targetWaitMin} min)
                      </option>
                    ))}
                  </select>
                </label>
                <label className="pp-label">
                  Motivo de ingreso / signos iniciales
                  <input
                    className="pp-input"
                    required
                    value={triageComplaint}
                    onChange={(e) => setTriageComplaint(e.target.value)}
                    placeholder="Ej. Disnea, vómito agudo, trauma..."
                  />
                </label>
              </div>
              <div className="wizard-three-col">
                <label className="pp-label">
                  Temp (°C)
                  <input
                    className="pp-input"
                    value={triageTemp}
                    onChange={(e) => setTriageTemp(e.target.value)}
                    placeholder="38.5"
                  />
                </label>
                <label className="pp-label">
                  FC (lpm)
                  <input
                    className="pp-input"
                    value={triageHr}
                    onChange={(e) => setTriageHr(e.target.value)}
                    placeholder="110"
                  />
                </label>
                <label className="pp-label">
                  FR (rpm)
                  <input
                    className="pp-input"
                    value={triageRr}
                    onChange={(e) => setTriageRr(e.target.value)}
                    placeholder="26"
                  />
                </label>
              </div>
              <div className="controls">
                <label className="zv-vet-check-inline">
                  <input
                    type="checkbox"
                    checked={triagePain}
                    onChange={(e) => setTriagePain(e.target.checked)}
                  />
                  <span>Signos evidentes de dolor agudo</span>
                </label>
                <button type="submit" className="pp-btn">
                  <Plus size={15} aria-hidden="true" /> Registrar en cola de triaje
                </button>
              </div>
            </form>
          ) : null}

          <div className="zv-vet-list">
            {sortedTriage.length === 0 ? (
              <p className="muted">No hay registros en cola de triaje.</p>
            ) : (
              sortedTriage.map((entry) => {
                const meta = TRIAGE_PRIORITY_META[entry.priority];
                const waitMin = calculateWaitMinutes(entry.arrivalAtIso);
                return (
                  <article key={entry.id} className={`zv-vet-triage-row is-${meta?.tone || 'standard'}`}>
                    <div className="zv-vet-row-main">
                      <div>
                        <strong>
                          {(meta?.tone === 'critical' || meta?.tone === 'urgent') && <AlertTriangle className="zpr-triage-icon" size={16} aria-hidden="true" />} {entry.petName} ({entry.species}) · {meta?.label || entry.priority}
                        </strong>
                        <small className="muted tabular-nums">
                          {entry.chiefComplaint} · Llegada: {entry.arrivalAtIso.slice(11, 16)} · Espera: {waitMin} min ·{' '}
                          {entry.temperatureC ? `T:${entry.temperatureC}°C ` : ''}
                          {entry.heartRateBpm ? `FC:${entry.heartRateBpm} ` : ''}
                          {entry.respiratoryRateRpm ? `FR:${entry.respiratoryRateRpm} ` : ''}
                          {entry.painFlag ? '· Dolor agudo' : ''}
                        </small>
                        {entry.reassessments.length > 0 ? (
                          <div className="zv-vet-subnotes">
                            {entry.reassessments.map((r) => (
                              <small key={r.id} className="muted">
                                Reevaluación {r.atIso.slice(11, 16)} ({TRIAGE_PRIORITY_META[r.priority]?.label}): {r.notes} · {r.actorName}
                              </small>
                            ))}
                          </div>
                        ) : null}
                      </div>
                      <div className="controls">
                        <span className="zv-vet-status-text">{entry.status.replace('_', ' ')}</span>
                        {entry.status === 'en_espera' ? (
                          <button
                            type="button"
                            className="pp-btn"
                            onClick={() => void handleUpdateTriageStatus(entry, 'en_atencion')}
                          >
                            Pasar a atención
                          </button>
                        ) : null}
                        {entry.status === 'en_atencion' ? (
                          <button
                            type="button"
                            className="pp-btn"
                            onClick={() => void handleUpdateTriageStatus(entry, 'atendido')}
                          >
                            Marcar atendido
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="pp-btn alt"
                          onClick={() => {
                            setReassessTargetId(reassessTargetId === entry.id ? null : entry.id);
                            setReassessPriority(entry.priority);
                          }}
                        >
                          Reevaluar
                        </button>
                      </div>
                    </div>

                    {reassessTargetId === entry.id ? (
                      <div className="zv-vet-inline-drawer">
                        <div className="wizard-two-col">
                          <label className="pp-label">
                            Nueva prioridad
                            <select
                              className="pp-select"
                              value={reassessPriority}
                              onChange={(e) => setReassessPriority(e.target.value as TriagePriorityLevel)}
                            >
                              {Object.entries(TRIAGE_PRIORITY_META).map(([k, m]) => (
                                <option key={k} value={k}>
                                  {m.label}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="pp-label">
                            Observación de reevaluación
                            <input
                              className="pp-input"
                              value={reassessNote}
                              onChange={(e) => setReassessNote(e.target.value)}
                              placeholder="Cambio en patrón respiratorio o respuesta analgésica..."
                            />
                          </label>
                        </div>
                        <div className="controls">
                          <button
                            type="button"
                            className="pp-btn"
                            onClick={() => void handleAppendReassessment(entry)}
                          >
                            Guardar reevaluación
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </article>
                );
              })
            )}
          </div>
        </section>
      </div>
    );
  }

  // ============================================================================
  // MODE 2: CONSULTAS Y EVOLUCIÓN (§6.5, §6.27)
  // ============================================================================
  if (mode === 'consultas') {
    const isDuplicate = activePatient
      ? detectConsultationDuplicate(
          {
            petId: activePatient.petId,
            date: consultForm.consultationDate,
            category: consultForm.consultationType,
            title: consultForm.title,
          },
          allMedicalRecords.map((r) => ({
            id: r.id,
            petId: r.petId,
            date: r.date,
            category: r.category,
            title: r.title,
          }))
        )
      : false;

    const handleSaveDraftLocally = () => {
      if (!activePatient) return;
      const saved = saveConsultationDraft(userUid, activePatient.petId, consultForm);
      if(saved) setSavedDraftTimestamp(new Date().toISOString());
      setAutoSaveStatus(saved?'saved':'error');
      onStatusFeedback(saved?`Borrador local guardado para ${activePatient.petName}.`:'No se pudo guardar el borrador en este dispositivo.');
      return saved;
    };

    const handleRestoreLocalDraft = () => {
      if (!activePatient) return;
      const loaded = loadConsultationDraft<ConsultationDraftForm>(userUid, activePatient.petId);
      if (loaded?.draft) {
        setConsultForm(loaded.draft);
        setRecoveryPending(false);
        setConsultValidationError('');
        setAutoSaveStatus('saved');
        onStatusFeedback(`Borrador recuperado (${loaded.savedAtIso.slice(0, 16)}).`);
      }
    };

    const handleDiscardLocalDraft = () => {
      if (!activePatient) return;
      if (!window.confirm('¿Descartar el borrador local de este paciente?')) return;
      clearConsultationDraft(userUid, activePatient.petId);
      setRecoveryPending(false);
      setSavedDraftTimestamp('');
      setRecoveryPending(false);
      setAutoSaveStatus('idle');
      setConsultValidationError('');
      setConsultForm(emptyConsultationForm(todayIso));
      setConsultStep(0);
      setTemplate('');
      setReviewConfirmed(false);
      onStatusFeedback(`Borrador local descartado para ${activePatient.petName}.`);
    };

    const handleGeneratePetBotAssist = (focusOverride?: ClinicalDraftFocus) => {
      if (!activePatient) return;
      const targetFocus = focusOverride || aiDraftFocus;
      setAiDraftFocus(targetFocus);
      const patientEvents = timelineEventsByPet[activePatient.petId] || [];
      const lastVerifiedConsult = patientEvents
        .filter(
          (ev) =>
            ['consulta', 'control'].includes(ev.category) &&
            !ev.sample &&
            ['registro_clinico_verificado', 'corregido_adenda'].includes(
              ev.verificationStatus || ''
            )
        )
        .sort((a, b) => b.date.localeCompare(a.date))[0];
      const activeMeds = medicationPlans
        .filter((m) => m.petId === activePatient.petId && m.status === 'activo')
        .map((m) => m.medicationName);
      const openLabsCount = labOrders.filter(
        (l) => l.petId === activePatient.petId && l.status !== 'completado'
      ).length;

      const generated = buildClinicalDocumentationDraft({
        petName: activePatient.petName,
        species: activePatient.species,
        breed: activePatient.breed,
        weightKg: consultForm.weightKg || activePatient.weightKg || null,
        allergies: activePatient.allergies,
        chiefComplaint: consultForm.chiefComplaint,
        currentSubjective: consultForm.subjectiveAnamnesis,
        currentObjective: consultForm.objectiveExam,
        currentAssessment: consultForm.assessmentDiagnosis,
        currentPlan: consultForm.planTreatment,
        focus: targetFocus,
        lastConsultation: lastVerifiedConsult
          ? {
              title: lastVerifiedConsult.title,
              date: lastVerifiedConsult.date,
              followUpDate: lastVerifiedConsult.followUpDate,
            }
          : undefined,
        activeMedications: activeMeds,
        openLabsCount,
      });
      setAiDocDraft(generated);
      setPetBotSuggestion(formatPetBotVetDraftSuggestion(generated.subjective));
    };

    const applyAiDraftField = (
      field:
        | 'subjectiveAnamnesis'
        | 'objectiveExam'
        | 'assessmentDiagnosis'
        | 'planTreatment',
      value: string,
      label: string
    ) => {
      setConsultForm((prev) => ({
        ...prev,
        [field]: prev[field].trim() ? `${prev[field].trim()}\n${value}` : value,
      }));
      setAiAssistApplied(true);
      onStatusFeedback(`Borrador añadido en ${label} para revisión y validación médica.`);
    };

    const applyAiDraftToEmptyFields = () => {
      if (!aiDocDraft) return;
      let count = 0;
      setConsultForm((prev) => {
        const next = { ...prev };
        if (!next.subjectiveAnamnesis.trim()) {
          next.subjectiveAnamnesis = aiDocDraft.subjective;
          count += 1;
        }
        if (!next.objectiveExam.trim()) {
          next.objectiveExam = aiDocDraft.objective;
          count += 1;
        }
        if (!next.assessmentDiagnosis.trim()) {
          next.assessmentDiagnosis = aiDocDraft.assessment;
          count += 1;
        }
        if (!next.planTreatment.trim()) {
          next.planTreatment = aiDocDraft.plan;
          count += 1;
        }
        return next;
      });
      if (count > 0) {
        setAiAssistApplied(true);
        onStatusFeedback(
          `Se completaron ${count} sección(es) vacía(s) con borrador de apoyo. Revísalas antes de validar.`
        );
      } else {
        onStatusFeedback(
          'Todas las secciones SOAP ya tienen contenido; usa los botones individuales si deseas añadir texto.'
        );
      }
    };

    const handleSubmitConsultation = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!activePatient || submitInProgress.current) return;
      setConsultValidationError('');
      if (consultForm.followUpDate && (!isValidCareDate(consultForm.followUpDate) || consultForm.followUpDate < consultForm.consultationDate)) {
        navigateConsultStep(2);
        setConsultValidationError('El próximo control no puede ser anterior a la fecha clínica.');
        return;
      }
      const weight = Number(consultForm.weightKg.replace(',', '.'));
      if (consultForm.weightKg.trim() && (!Number.isFinite(weight) || weight <= 0 || weight > 250)) {
        navigateConsultStep(2);
        setConsultValidationError('Registra un peso válido entre 0 y 250 kg o deja el campo vacío.');
        return;
      }
      if (consultForm.state === 'finalizado' && !finalizeAccess.allowed) {
        setConsultValidationError(finalizeAccess.message);
        onStatusFeedback(finalizeAccess.message);
        return;
      }
      if (!clinicalWriteAccess.allowed) {
        setConsultValidationError(clinicalWriteAccess.message);
        onStatusFeedback(clinicalWriteAccess.message);
        return;
      }
      if (!consultForm.title.trim()) {
        navigateConsultStep(0);
        const msg = 'Ingresa el título clínico de la consulta antes de guardar.';
        setConsultValidationError(msg);
        onStatusFeedback(msg);
        return;
      }
      if (isDuplicate) {
        const msg =
          'Posible consulta duplicada detectada (misma mascota, fecha, categoría y título). Modifica el título o revisa la historia.';
        setConsultValidationError(msg);
        onStatusFeedback(msg);
        return;
      }
      if (consultForm.state !== 'finalizado') {
        if (!handleSaveDraftLocally()) return;
        onStatusFeedback(
          `Borrador local guardado en estado "${CONSULTATION_STATE_LABELS[consultForm.state]}". No publicado en el expediente. Para publicar en Zoovio Health cambia el estado a Finalizado.`
        );
        return;
      }
      if (consultStep !== 3 || !reviewConfirmed) { navigateConsultStep(3); setConsultValidationError('Revisa la consulta y confirma los datos antes de publicar.'); return; }
      if (!onLogTimelineEvent) {
        const msg = 'El guardado clínico en línea no está disponible.';
        setConsultValidationError(msg);
        onStatusFeedback(msg);
        return;
      }
      const draftSavedLocally = handleSaveDraftLocally() === true;
      if (!isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
        const msg = draftSavedLocally
          ? 'Sin conexión. El borrador quedó guardado, pero no se publicó. Vuelve a intentarlo cuando se restablezca la conexión.'
          : 'Sin conexión. No se pudo guardar el borrador. Mantén esta pantalla abierta para no perder lo que escribiste.';
        setConsultValidationError(msg);
        onStatusFeedback(msg);
        return;
      }
      submitInProgress.current = true;
      setSavedConsultation(null);
      setSavingConsult(true);
      try {
        const compiledNotes = [
          consultForm.chiefComplaint ? `Motivo: ${consultForm.chiefComplaint}` : '',
          consultForm.subjectiveAnamnesis ? `Anamnesis (S): ${consultForm.subjectiveAnamnesis}` : '',
          consultForm.objectiveExam ? `Examen físico (O): ${consultForm.objectiveExam}` : '',
          consultForm.assessmentDiagnosis ? `Análisis / Diagnóstico (A): ${consultForm.assessmentDiagnosis}` : '',
          consultForm.planTreatment ? `Plan terapéutico (P): ${consultForm.planTreatment}` : '',
          aiAssistApplied
            ? `[Estado: Finalizado · Asistido por IA · Validado y firmado por ${accessHelpers.activeOperatorName}]`
            : `[Estado: Finalizado · Firmado por ${accessHelpers.activeOperatorName}]`,
        ]
          .filter(Boolean)
          .join(' | ');

        const draft: ClinicalEventDraft = {
          category: consultForm.consultationType,
          title: consultForm.title.trim(),
          date: consultForm.consultationDate,
          clinicName: activeClinic?.name || 'Establecimiento veterinario',
          facilityType: 'clinica',
          professionalName: accessHelpers.activeOperatorName,
          weightKg: consultForm.weightKg,
          weightInPrimaryRecord: true,
          severityOrDose: consultForm.assessmentDiagnosis.slice(0, 80),
          nextDueDate: consultForm.followUpDate,
          notes: compiledNotes,
        };
        await onLogTimelineEvent(activePatient.petId, draft);
        // Weight and follow-up are part of this event; no additional encounter is created.
        clearConsultationDraft(userUid, activePatient.petId);
        setSavedDraftTimestamp('');
        setRecoveryPending(false);
        setAutoSaveStatus('idle');
        setConsultForm(emptyConsultationForm(todayIso));
        setConsultStep(0);
        setTemplate('');
        setReviewConfirmed(false);
        setPetBotSuggestion('');
        setAiDocDraft(null);
        setAiAssistApplied(false);
        setSavedConsultation({petId:activePatient.petId,title:draft.title,followUpDate:draft.nextDueDate});
        onStatusFeedback(`Consulta guardada para ${activePatient.petName}. Cualquier corrección posterior requiere adenda.`);
      } catch (err) {
        const detail = err instanceof Error && err.message
          ? err.message
          : 'No fue posible confirmar la publicación de la consulta.';
        const msg = draftSavedLocally
          ? `${detail} El borrador local sigue disponible. Antes de reintentar, revisa si la consulta aparece en el expediente.`
          : `${detail} No se pudo guardar el borrador local. Mantén esta pantalla abierta para no perder lo que escribiste.`;
        setConsultValidationError(msg);
        onStatusFeedback(msg);
      } finally {
        submitInProgress.current = false;
        setSavingConsult(false);
      }
    };

    const finalizedRecords = activeEvents.filter(
      (ev) => ev.verificationStatus === 'registro_clinico_verificado' || ev.verificationStatus === 'corregido_adenda'
    );

    const referenceGroups = [
      { label: 'Consultas y controles', scope: 'consultas' as const, categories: ['consulta','control'] },
      { label: 'Antecedentes y diagnósticos', scope: 'alergias_antecedentes' as const, categories: ['alergia','diagnostico'] },
      { label: 'Tratamientos registrados', scope: 'tratamientos_medicamentos' as const, categories: ['medicamento','tratamiento'] },
      { label: 'Exámenes y resultados', scope: 'examenes_laboratorio' as const, categories: ['examen','resultado'] },
    ].filter(group => accessHelpers.canPerform('access_patient_emr', activePatient, { requiredCategory: group.scope }).allowed);
    const permittedBranch = (record:{branchId?:string}) =>
      ['admin_establecimiento','director_medico'].includes(accessHelpers.activeRole) ||
      !accessHelpers.allowedBranchIds?.length || Boolean(record.branchId && accessHelpers.allowedBranchIds.includes(record.branchId));
    const pendingReview = patientReviewTasks(buildProactiveCareTasks({
      clinicId:activeClinic?.id || '', branchId:accessHelpers.activeBranchId, today:localDateIso(new Date()),
      appointments:appointments.filter(permittedBranch), labs:labOrders.filter(permittedBranch),
      treatments:medicationPlans.filter(permittedBranch),
      canRead:(petId,kind)=>Boolean(activePatient && petId===activePatient.petId && accessHelpers.canPerform('access_patient_emr',activePatient,{
        requiredCategory:kind==='past-appointment'?'consultas':kind==='active-treatment'?'tratamientos_medicamentos':'examenes_laboratorio'
      }).allowed)
    }),activePatient?.petId || '');
    const reviewLabels:Record<CareKind,{label:string;section:string}> = {
      'past-appointment':{label:'Citas anteriores sin cerrar',section:'agenda'},
      'lab-open':{label:'Órdenes abiertas',section:'laboratorio'},
      'lab-uninterpreted':{label:'Resultados sin interpretación registrada',section:'laboratorio'},
      'active-treatment':{label:'Tratamientos registrados como activos',section:'prescripciones'}
    };
    const latestConsult = referenceGroups.some(g=>g.scope==='consultas') ? activeEvents.filter(ev=>['consulta','control'].includes(ev.category)&&!ev.sample&&['registro_clinico_verificado','corregido_adenda'].includes(ev.verificationStatus||'')).sort((a,b)=>b.date.localeCompare(a.date))[0] : undefined;
    const stages = [
      {title:'Datos básicos', detail:'Identifica el motivo y el tipo de atención.'},
      {title:'Evaluación SOAP', detail:'Documenta los hallazgos, el diagnóstico y el plan.'},
      {title:'Seguimiento', detail:'Registra el peso y el próximo control, si corresponde.'},
      {title:'Revisión', detail:'Comprueba los datos antes de guardar o finalizar.'},
    ];
    return (
      <div className="zv-vet-stack">
        <section className="card zws-consult-workspace" aria-labelledby="zvConsultTitle">
          <div className="bar zpw-workspace-heading">
            <div className="zpw-heading-copy">
              <span className="zpw-eyebrow">Atención clínica{activePatient ? ` · ${activePatient.petName}` : ''}</span>
              <h2 id="zvConsultTitle">
                <Stethoscope size={18} aria-hidden="true" /> Consulta veterinaria
              </h2>
              <p className="muted completeness-meta">
                Los registros finalizados solo se corrigen mediante adenda.
              </p>
            </div>
            <details className="zws-consult-utilities"><summary>Herramientas de consulta</summary>
            <div className="controls">
              <button
                type="button"
                className="pp-btn alt"
                onClick={() => handleGeneratePetBotAssist()}
                disabled={!activePatient}
              >
                <Bot size={15} aria-hidden="true" /> Asistente de documentación IA
              </button>
              {savedDraftTimestamp ? (
                <>
                  {!recoveryPending && (
                    <button type="button" className="pp-btn alt" onClick={handleRestoreLocalDraft}>
                      <RotateCcw size={15} aria-hidden="true" /> Recuperar borrador ({savedDraftTimestamp.slice(11, 16)})
                    </button>
                  )}
                  <button type="button" className="pp-btn alt" onClick={handleDiscardLocalDraft}>
                    Descartar borrador
                  </button>
                </>
              ) : null}
            </div>
            </details>
          </div>

          {activePatient && recoveryPending && clinicalWriteAccess.allowed && (
            <section className="zds-consult-recovery" aria-label="Borrador de consulta disponible">
              <h3>Continúa la consulta de {activePatient.petName}</h3>
              <p>{userUid === 'demo_vet_sintetico' ? 'Borrador simulado en esta sesión.' : 'Borrador guardado en este dispositivo.'} No publicado en el expediente.</p>
              {!isOnline && <p className="muted">Sin conexión. Puedes continuar en local.</p>}
              <button type="button" className="pp-btn" onClick={handleRestoreLocalDraft}>Continuar consulta</button>
            </section>
          )}

          {activePatient && consultStep===0 && savedConsultation?.petId !== activePatient.petId && (latestConsult || pendingReview.length>0) && (
            <section className="zws-consult-reference" aria-label="Antes de la consulta">
              <h3>Antes de la consulta · {activePatient.petName}</h3>
              <p className="muted">Información registrada para revisar. No establece urgencia ni modifica el plan clínico.</p>
              {latestConsult && <div className="zws-reference-row"><strong>Última consulta registrada: {latestConsult.title}</strong><small>{formatClinicalDate(latestConsult.date)}{latestConsult.followUpDate && isValidCareDate(latestConsult.followUpDate) && latestConsult.followUpDate >= latestConsult.date ? ' · Control indicado: '+formatClinicalDate(latestConsult.followUpDate) : ''}</small><button type="button" className="pp-btn alt" onClick={()=>onNavigateSection('historia')}>Ver historia clínica</button></div>}
              <div className="controls">{pendingReview.slice(0,3).map(task=><button key={task.kind} type="button" className="pp-btn alt" onClick={()=>onNavigateSection(reviewLabels[task.kind].section)}>{reviewLabels[task.kind].label} ({task.count})</button>)}</div>
              {pendingReview.length>3 && <p className="muted">Hay más grupos de seguimiento en el resumen clínico.</p>}
            </section>
          )}
          {activePatient && referenceGroups.length > 0 && (
            <details key={activePatient.petId} className="zws-consult-reference">
              <summary>Consultar antecedentes y tratamientos de {activePatient.petName}</summary>
              <p className="muted">Registros disponibles según los permisos de esta atención. No modifican el borrador. {consultStep===1?'Primero: antecedentes y resultados para revisar.':consultStep===2?'Primero: tratamientos y controles registrados.':'Ordenados para la etapa actual.'}</p>
              <div className="zws-reference-grid">
                {orderConsultationReferences(referenceGroups, consultStep).map(group => {
                  const rows = activeEvents.filter(ev => group.categories.includes(ev.category) && !ev.sample && (ev.verificationStatus === 'registro_clinico_verificado' || ev.verificationStatus === 'corregido_adenda')).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3);
                  return <section key={group.scope} aria-label={group.label}><h3>{group.label}</h3>{rows.length ? rows.map(ev=><div className="zws-reference-row" key={ev.id}><strong>{ev.title}</strong><small>{formatClinicalDate(ev.date)} · {ev.verificationLabel}</small>{group.scope === 'consultas' && ev.followUpDate && isValidCareDate(ev.followUpDate) && ev.followUpDate >= ev.date && <small>Control indicado: {formatClinicalDate(ev.followUpDate)} · No es una cita reservada.</small>}</div>) : <p className="muted">Sin registros verificados disponibles.</p>}</section>;
                })}
              </div>
            </details>
          )}

          {aiDocDraft || petBotSuggestion ? (
            <section
              className="zeco-ai-panel"
              role="region"
              aria-label="Asistente de documentación clínica asistida por IA"
            >
              <div className="zeco-ai-head">
                <div>
                  <h4>Asistente de documentación clínica (S/O/A/P)</h4>
                  <p className="zeco-ai-meta">
                    Síntesis estructurada con base en antecedentes autorizados. No sustituye el criterio ni la firma profesional.
                  </p>
                </div>
                <div className="controls">
                  {aiDocDraft ? (
                    <button
                      type="button"
                      className="pp-btn alt"
                      onClick={applyAiDraftToEmptyFields}
                    >
                      Aplicar a campos vacíos
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="pp-btn alt"
                    onClick={() => {
                      setAiDocDraft(null);
                      setPetBotSuggestion('');
                    }}
                  >
                    Cerrar asistente
                  </button>
                </div>
              </div>

              <div className="zeco-ai-focus-bar" role="tablist" aria-label="Enfoque del borrador clínico">
                {(
                  [
                    { id: 'general', label: 'Consulta general' },
                    { id: 'seguimiento', label: 'Seguimiento' },
                    { id: 'preventiva', label: 'Preventiva' },
                    { id: 'resumen_propietario', label: 'Resumen al propietario' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={aiDraftFocus === opt.id}
                    className={`zeco-ai-focus-btn ${aiDraftFocus === opt.id ? 'is-active' : ''}`}
                    onClick={() => handleGeneratePetBotAssist(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {aiDocDraft ? (
                <>
                  <ul className="zeco-antecedents" aria-label="Antecedentes consultados">
                    {aiDocDraft.antecedentsConsulted.map((line, idx) => (
                      <li key={idx}>{line}</li>
                    ))}
                  </ul>

                  {aiDraftFocus === 'resumen_propietario' ? (
                    <div className="zeco-soap-item">
                      <div className="zeco-soap-item-head">
                        <strong>Resumen comprensible para el propietario</strong>
                        <button
                          type="button"
                          className="zeco-text-link"
                          onClick={() =>
                            applyAiDraftField(
                              'planTreatment',
                              aiDocDraft.ownerSummary,
                              'Plan terapéutico (P)'
                            )
                          }
                        >
                          Añadir a Plan (P)
                        </button>
                      </div>
                      <p>{aiDocDraft.ownerSummary}</p>
                    </div>
                  ) : (
                    <div className="zeco-soap-preview">
                      <div className="zeco-soap-item">
                        <div className="zeco-soap-item-head">
                          <strong>S · Anamnesis / Subjetivo</strong>
                          <button
                            type="button"
                            className="zeco-text-link"
                            onClick={() =>
                              applyAiDraftField(
                                'subjectiveAnamnesis',
                                aiDocDraft.subjective,
                                'Anamnesis (S)'
                              )
                            }
                          >
                            Aplicar a S
                          </button>
                        </div>
                        <p>{aiDocDraft.subjective}</p>
                      </div>
                      <div className="zeco-soap-item">
                        <div className="zeco-soap-item-head">
                          <strong>O · Examen físico</strong>
                          <button
                            type="button"
                            className="zeco-text-link"
                            onClick={() =>
                              applyAiDraftField(
                                'objectiveExam',
                                aiDocDraft.objective,
                                'Examen físico (O)'
                              )
                            }
                          >
                            Aplicar a O
                          </button>
                        </div>
                        <p>{aiDocDraft.objective}</p>
                      </div>
                      <div className="zeco-soap-item">
                        <div className="zeco-soap-item-head">
                          <strong>A · Evaluación clínica</strong>
                          <button
                            type="button"
                            className="zeco-text-link"
                            onClick={() =>
                              applyAiDraftField(
                                'assessmentDiagnosis',
                                aiDocDraft.assessment,
                                'Evaluación (A)'
                              )
                            }
                          >
                            Aplicar a A
                          </button>
                        </div>
                        <p>{aiDocDraft.assessment}</p>
                      </div>
                      <div className="zeco-soap-item">
                        <div className="zeco-soap-item-head">
                          <strong>P · Plan e indicaciones</strong>
                          <button
                            type="button"
                            className="zeco-text-link"
                            onClick={() =>
                              applyAiDraftField(
                                'planTreatment',
                                aiDocDraft.plan,
                                'Plan terapéutico (P)'
                              )
                            }
                          >
                            Aplicar a P
                          </button>
                        </div>
                        <p>{aiDocDraft.plan}</p>
                      </div>
                    </div>
                  )}

                  <p className="zeco-ai-validation-note">{aiDocDraft.validationNotice}</p>
                </>
              ) : (
                <p className="zv-vet-ai-draft-text">{petBotSuggestion}</p>
              )}
            </section>
          ) : null}

          {savedConsultation && activePatient?.petId === savedConsultation.petId && clinicalWriteAccess.allowed && (
            <section className="zds-consult-recovery zsig-confirmation" aria-label="Continuidad de la atención">
              <h3>Consulta guardada · {activePatient.petName}</h3>
              <p>{savedConsultation.title}{savedConsultation.followUpDate ? ` · Control indicado: ${formatClinicalDate(savedConsultation.followUpDate)}` : ''}</p>
              <p className="muted">Continúa desde el registro existente. No se ha reservado una cita ni creado una prescripción automáticamente.</p>
              <div className="controls">
                <button type="button" className="pp-btn alt" onClick={()=>onNavigateSection('historia')}>Ver historia clínica</button>
                {accessHelpers.canPerform('access_patient_emr',activePatient,{requiredCategory:'tratamientos_medicamentos'}).allowed && <button type="button" className="pp-btn alt" onClick={()=>onNavigateSection('prescripciones')}>Ir a prescripciones</button>}
                <button type="button" className="pp-btn alt" onClick={()=>onNavigateSection('agenda')}>Ver agenda</button>
                <button type="button" className="pp-btn alt" onClick={()=>setSavedConsultation(null)}>Cerrar resumen</button>
              </div>
            </section>
          )}
          {!clinicalWriteAccess.allowed ? (
            <div className="zv-vet-guard-banner" role="alert">
              <ShieldAlert size={16} aria-hidden="true" />
              <span>{clinicalWriteAccess.message}</span>
            </div>
          ) : activePatient && !recoveryPending ? (
            <form className="zv-vet-form-card zws-consult-form zsig-consult-focus" onSubmit={handleSubmitConsultation} aria-busy={savingConsult} noValidate>
              <fieldset disabled={savingConsult} style={{display:'contents'}}>
              <div className="zsig-consult-context zpc-visit-context" aria-label="Paciente activo">
                <div><small>Paciente en atención</small><strong>{activePatient.petName}</strong></div>
                <div>
                  <span className="zsig-stage-indicator">Etapa {consultStep+1} de {stages.length}</span>
                  <span className={`zv-autosave-indicator is-${autoSaveStatus}`} role="status">
                    <Clock size={14} aria-hidden="true" />
                    {!isOnline && 'Sin conexión · '}
                    {savingConsult ? 'Publicando consulta…'
                      : autoSaveStatus === 'error' ? 'No se pudo guardar localmente'
                      : autoSaveStatus === 'saving' ? 'Guardando borrador local…'
                      : savedDraftTimestamp
                        ? userUid === 'demo_vet_sintetico' ? 'Borrador simulado · No publicado' : 'Borrador guardado en este dispositivo · No publicado'
                        : savedConsultation?.petId === activePatient.petId ? 'Consulta guardada en el expediente'
                        : 'Autoguardado local activo al escribir'}
                  </span>
                </div>
              </div>
              <p className="muted zpc-visit-required">Campos obligatorios marcados con *</p>

              {consultValidationError ? (
                <div className="zv-vet-alert-banner" role="alert">
                  <AlertTriangle size={16} aria-hidden="true" />
                  <span><strong>Revisión necesaria.</strong> {consultValidationError}</span>
                </div>
              ) : null}

              <nav className="zds-consult-steps zws-consult-stepper" aria-label="Etapas de consulta">{stages.map((stage,i)=><button type="button" key={stage.title} aria-current={consultStep===i?'step':undefined} className="zws-consult-step" onClick={()=>navigateConsultStep(i)}><span className="zws-step-number">{i+1}</span><span>{stage.title}</span></button>)}</nav>
              <div ref={stageHeadingRef} tabIndex={-1} className="zws-stage-heading zds-interaction-stage"><span className="zpw-stage-count">Etapa {consultStep+1} de {stages.length}</span><h3>{stages[consultStep].title}</h3><p className="muted">{stages[consultStep].detail}</p></div>
              <div hidden={consultStep!==0} className="zds-consult-stage">
              {journey && <section className="card" aria-label="Información de la cita de origen">
                <h3>Información de la cita de origen</h3>
                <p className="muted">{formatClinicalDate(journey.appointment.requestedDate)} · {journey.appointment.requestedTime} · {journey.appointment.clinicName}</p>
                <p><strong>Motivo registrado en la cita:</strong> {journey.appointment.reason}</p>
                {!consultForm.chiefComplaint.trim() && journey.appointment.reason.trim() && <button type="button" className="pp-btn alt" onClick={()=>setConsultForm(p=>p.chiefComplaint.trim()?p:{...p,chiefComplaint:journey.appointment.reason})}>Usar motivo registrado</button>}
                {journey.packet && <details><summary>Ficha compartida por el propietario</summary><p>{journey.packet.reason}</p><p>{journey.packet.summaryNotes}</p><small className="muted">Información aportada por el tutor; no representa diagnóstico clínico verificado.</small></details>}
              </section>}
              <label className="pp-label">Plantilla de estructura (sin datos clínicos automáticos)<select className="pp-select" value={template} onChange={e=>setTemplate(e.target.value)}><option value="">Personalizada</option><option value="general">Consulta general</option><option value="control">Control de seguimiento</option><option value="preventiva">Consulta preventiva</option></select></label>
              {template&&<button type="button" className="pp-btn alt" onClick={()=>setConsultForm(p=>({...p,title:p.title||(({general:'Consulta general',control:'Control de seguimiento',preventiva:'Consulta preventiva'} as Record<string,string>)[template]||''),consultationType:template==='control'?'control':'consulta'}))}>Aplicar estructura</button>}
              <div className="wizard-three-col">
                <label className="pp-label">
                  Estado de la consulta
                  <select
                    className="pp-select"
                    value={consultForm.state}
                    onChange={(e) =>
                      setConsultForm((p) => ({ ...p, state: e.target.value as ConsultationState }))
                    }
                  >
                    <option value="borrador">{CONSULTATION_STATE_LABELS.borrador}</option>
                    <option value="en_revision">{CONSULTATION_STATE_LABELS.en_revision}</option>
                    <option value="finalizado">{CONSULTATION_STATE_LABELS.finalizado}</option>
                  </select>
                </label>
                <label className="pp-label">
                  Fecha clínica
                  <input
                    type="date"
                    className="pp-input"
                    value={consultForm.consultationDate}
                    onChange={(e) => setConsultForm((p) => ({ ...p, consultationDate: e.target.value }))}
                  />
                </label>
                <label className="pp-label">
                  Tipo de registro
                  <select
                    className="pp-select"
                    value={consultForm.consultationType}
                    onChange={(e) =>
                      setConsultForm((p) => ({ ...p, consultationType: e.target.value as RecordCategory }))
                    }
                  >
                    <option value="consulta">Consulta</option>
                    <option value="control">Control</option>
                    <option value="tratamiento">Tratamiento</option>
                    <option value="hospitalizacion">Hospitalización</option>
                  </select>
                </label>
              </div>

              <div className="wizard-two-col">
                <label className="pp-label">
                  <span>
                    Título clínico de la consulta <span aria-hidden="true">*</span>
                  </span>
                  <input
                    className="pp-input"
                    required
                    aria-invalid={Boolean(consultValidationError && !consultForm.title.trim())}
                    value={consultForm.title}
                    onChange={(e) => {
                      if (consultValidationError) setConsultValidationError('');
                      setConsultForm((p) => ({ ...p, title: e.target.value }));
                    }}
                    placeholder="Ej. Consulta dermatológica por prurito estacional"
                  />
                </label>
                <label className="pp-label">
                  Motivo de consulta
                  <input
                    className="pp-input"
                    value={consultForm.chiefComplaint}
                    onChange={(e) => setConsultForm((p) => ({ ...p, chiefComplaint: e.target.value }))}
                    placeholder="Motivo reportado por el tutor"
                  />
                </label>
              </div>

              {isDuplicate ? (
                <div className="zv-vet-guard-banner" role="alert">
                  <AlertTriangle size={16} aria-hidden="true" />
                  <span>
                    Se detectó un registro existente con la misma fecha, categoría y título para {activePatient.petName}. Cambia el título para evitar duplicados clínicos.
                  </span>
                </div>
              ) : null}

              </div>
              <div hidden={consultStep!==1} className="zds-consult-stage">
              <div className="wizard-two-col">
                <label className="pp-label">
                  S · Anamnesis / Subjetivo
                  <textarea
                    className="pp-textarea"
                    rows={5}
                    value={consultForm.subjectiveAnamnesis}
                    onChange={(e) =>
                      setConsultForm((p) => ({ ...p, subjectiveAnamnesis: e.target.value }))
                    }
                  />
                </label>
                <label className="pp-label">
                  O · Hallazgos al examen físico
                  <textarea
                    className="pp-textarea"
                    rows={5}
                    value={consultForm.objectiveExam}
                    onChange={(e) => setConsultForm((p) => ({ ...p, objectiveExam: e.target.value }))}
                  />
                </label>
              </div>

              <div className="wizard-two-col">
                <label className="pp-label">
                  A · Evaluación y diagnóstico presuntivo/confirmado
                  <textarea
                    className="pp-textarea"
                    rows={5}
                    value={consultForm.assessmentDiagnosis}
                    onChange={(e) =>
                      setConsultForm((p) => ({ ...p, assessmentDiagnosis: e.target.value }))
                    }
                  />
                </label>
                <label className="pp-label">
                  P · Plan terapéutico e indicaciones
                  <textarea
                    className="pp-textarea"
                    rows={5}
                    value={consultForm.planTreatment}
                    onChange={(e) => setConsultForm((p) => ({ ...p, planTreatment: e.target.value }))}
                  />
                </label>
              </div>

              </div>
              <div hidden={consultStep!==2} className="zds-consult-stage">
              <div className="wizard-two-col">
                <label className="pp-label">
                  Peso registrado en consulta (kg, opcional)
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    className="pp-input"
                    value={consultForm.weightKg}
                    onChange={(e) => setConsultForm((p) => ({ ...p, weightKg: e.target.value }))}
                    placeholder="Ej. 14.2"
                  />
                </label>
                <label className="pp-label">
                  Próximo control sugerido
                  <input
                    type="date"
                    className="pp-input"
                    value={consultForm.followUpDate}
                    onChange={(e) => setConsultForm((p) => ({ ...p, followUpDate: e.target.value }))}
                  />
                </label>
              </div>

              </div>
              {consultStep===3&&<div className="zds-consult-review"><h3>Vista previa · {activePatient.petName}</h3><nav className="zds-review-edit" aria-label="Editar datos de consulta">{stages.slice(0,3).map((stage,i)=><button type="button" className="pp-btn alt" key={stage.title} onClick={()=>navigateConsultStep(i)}>Editar {stage.title.toLowerCase()}</button>)}</nav><dl>{[['Fecha',formatClinicalDate(consultForm.consultationDate)],['Tipo',consultForm.consultationType],['Título',consultForm.title],['Motivo',consultForm.chiefComplaint],['Anamnesis',consultForm.subjectiveAnamnesis],['Examen',consultForm.objectiveExam],['Diagnóstico',consultForm.assessmentDiagnosis],['Plan',consultForm.planTreatment],['Peso (kg)',consultForm.weightKg],['Control',consultForm.followUpDate],['Estado',CONSULTATION_STATE_LABELS[consultForm.state]],...(aiAssistApplied?[['Trazabilidad','Asistencia IA aplicada · Requiere validación médica']]:[])].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value||'Sin registrar'}</dd></div>)}</dl>{consultForm.state === 'finalizado' ? <label className="zds-review-confirmation"><input type="checkbox" checked={reviewConfirmed} onChange={e=>setReviewConfirmed(e.target.checked)}/> {aiAssistApplied ? 'Confirmo que revisé, edité y validé profesionalmente este registro (incluidos los borradores de apoyo IA) antes de firmarlo.' : 'Confirmo que revisé la información del paciente.'}</label> : <p className="zpr-draft-note"><Clock size={16} aria-hidden="true"/> <span><strong>Borrador local · No publicado.</strong> Para publicar, selecciona Finalizado en Datos básicos.</span></p>}</div>}
              <div className="zws-consult-actions zds-interaction-actions zpr-consult-actions" role="group" aria-label="Acciones de la etapa">
                {consultStep > 0 && <button type="button" className="pp-btn alt" onClick={()=>navigateConsultStep(consultStep-1)}>Anterior</button>}
                {(consultStep < 3 || consultForm.state === 'finalizado') && <button type="button" className="pp-btn alt" onClick={handleSaveDraftLocally}>Guardar borrador local</button>}
                {consultStep < 3 ? (
                  <button type="button" className="pp-btn zpr-stage-primary" onClick={()=>navigateConsultStep(consultStep+1)}>Continuar</button>
                ) : (
                  <button type="submit" className="pp-btn zpr-stage-primary" disabled={savingConsult || isDuplicate || (consultForm.state==='finalizado' && !reviewConfirmed)}>
                    {savingConsult ? 'Guardando consulta…' : consultForm.state === 'finalizado'
                      ? 'Finalizar y publicar en Zoovio Health'
                      : 'Guardar avance local'}
                  </button>
                )}
              </div>
              </fieldset>
            </form>
          ) : null}

          {finalizedRecords.length > 0 && onOpenAddendumModal ? (
            <details className="zv-vet-subpanel zws-disclosure">
              <summary><Lock size={15} aria-hidden="true" /> Registros finalizados (correcciones mediante adenda)</summary>
              <div className="zv-vet-list">
                {finalizedRecords.slice(0, 4).map((rec) => (
                  <article key={rec.id} className="row">
                    <div>
                      <strong>{rec.title}</strong>
                      <small className="muted tabular-nums">
                        {formatClinicalDate(rec.date)} · {rec.clinicName} · {addendaByRecordId[rec.id]?.length || 0} adenda(s)
                      </small>
                    </div>
                    <button
                      type="button"
                      className="pp-btn alt"
                      onClick={() => onOpenAddendumModal(rec)}
                    >
                      Añadir adenda clínica
                    </button>
                  </article>
                ))}
              </div>
            </details>
          ) : null}
        </section>
      </div>
    );
  }

  // ============================================================================
  // MODE 3: HISTORIA CLÍNICA Y SIGNOS VITALES (§6.6, §6.7, §6.13)
  // ============================================================================
  if (mode === 'historia') {
    const canWriteVitals = accessHelpers.canPerform('edit_vitals_clinical', activePatient, {
      requiresClinicalWrite: true,
      requiredCategory: 'consultas',
    });

    const handleSaveVitals = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!activePatient || !onLogTimelineEvent) return;
      if (!canWriteVitals.allowed) {
        onStatusFeedback(canWriteVitals.message);
        return;
      }
      const lines = [
        formatVitalSummaryLine('FC', vitals.heartRateBpm),
        formatVitalSummaryLine('FR', vitals.respiratoryRateRpm),
        formatVitalSummaryLine('Temp', vitals.temperatureC),
        formatVitalSummaryLine('TRC', vitals.capillaryRefillSec),
        formatVitalSummaryLine('Mucosas', vitals.mucousMembranes),
        formatVitalSummaryLine('Hidratación', vitals.hydrationStatus),
        formatVitalSummaryLine('PA', vitals.bloodPressureMmHg),
        formatVitalSummaryLine('Peso', vitals.weightKg),
        formatVitalSummaryLine('CC', vitals.bodyConditionScore),
        formatVitalSummaryLine('Dolor', vitals.painScore),
      ].filter(Boolean);

      if (lines.length === 0) {
        onStatusFeedback('Registra al menos un signo vital o márcalo como "No realizada".');
        return;
      }

      setSavingVitals(true);
      try {
        await onLogTimelineEvent(activePatient.petId, {
          category: 'control',
          title: `Signos vitales estructurados (${activePatient.species})`,
          date: todayIso,
          clinicName: activeClinic?.name || 'Establecimiento veterinario',
          facilityType: 'clinica',
          professionalName: accessHelpers.activeOperatorName,
          weightKg: vitals.weightKg.notPerformed ? '' : vitals.weightKg.value,
          severityOrDose: vitalsAnomalies.length > 0 ? `${vitalsAnomalies.length} alerta(s) fisiológicas` : 'Dentro de rango',
          nextDueDate: '',
          notes: lines.join(' · '),
        });
        if (!vitals.weightKg.notPerformed && vitals.weightKg.value.trim() && onAddManualWeightCheckpoint) {
          const w = Number(vitals.weightKg.value.replace(',', '.'));
          if (Number.isFinite(w) && w > 0) {
            await onAddManualWeightCheckpoint({
              petId: activePatient.petId,
              date: todayIso,
              weightKg: w,
              notes: 'Peso capturado en toma de signos vitales Zoovio Vet',
            });
          }
        }
        onStatusFeedback(`Signos vitales registrados en Zoovio Health para ${activePatient.petName}.`);
      } catch (err) {
        onStatusFeedback(
          err instanceof Error ? err.message : 'No fue posible guardar los signos vitales.'
        );
      } finally {
        setSavingVitals(false);
      }
    };

    const renderVitalInput = (
      label: string,
      fieldKey: keyof Pick<
        StructuredVitalsPayload,
        | 'heartRateBpm'
        | 'respiratoryRateRpm'
        | 'temperatureC'
        | 'capillaryRefillSec'
        | 'mucousMembranes'
        | 'hydrationStatus'
        | 'bloodPressureMmHg'
        | 'weightKg'
        | 'bodyConditionScore'
        | 'painScore'
      >,
      placeholder: string
    ) => {
      const f = vitals[fieldKey];
      return (
        <div className="zv-vet-vital-box" key={fieldKey}>
          <label className="pp-label">
            <span>
              {label} {f.unit ? `(${f.unit})` : ''}
            </span>
            <input
              className="pp-input"
              disabled={f.notPerformed}
              value={f.notPerformed ? 'No realizada' : f.value}
              onChange={(e) =>
                setVitals((prev) => ({
                  ...prev,
                  [fieldKey]: { ...prev[fieldKey], value: e.target.value },
                }))
              }
              placeholder={placeholder}
            />
          </label>
          <label className="zv-vet-check-inline">
            <input
              type="checkbox"
              checked={f.notPerformed}
              onChange={(e) =>
                setVitals((prev) => ({
                  ...prev,
                  [fieldKey]: {
                    ...prev[fieldKey],
                    notPerformed: e.target.checked,
                    value: e.target.checked ? '' : prev[fieldKey].value,
                  },
                }))
              }
            />
            <span>No realizada</span>
          </label>
        </div>
      );
    };

    return (
      <div className="zv-vet-stack">
        <section className="card" aria-labelledby="zvHistoryTitle">
          <div className="bar">
            <div>
              <h2 id="zvHistoryTitle">
                <HeartPulse size={18} aria-hidden="true" /> Historia clínica longitudinal y signos vitales
              </h2>
              <p className="muted completeness-meta">
                Expediente interoperable Zoovio Health con separación entre registros clínicos verificados, aportes del propietario y adendas.
              </p>
            </div>
          </div>

          {renderPatientPicker()}

          {!emrAccess.allowed ? (
            <div className="zv-vet-guard-banner" role="alert">
              <ShieldAlert size={16} aria-hidden="true" />
              <span>{emrAccess.message}</span>
            </div>
          ) : activePatient ? (
            <>
              <form className="zv-vet-form-card" onSubmit={handleSaveVitals}>
                <h3>Registro estructurado de signos vitales · {activePatient.species}</h3>
                <div className="zv-vet-vitals-grid">
                  {renderVitalInput('Frecuencia cardíaca', 'heartRateBpm', '90')}
                  {renderVitalInput('Frecuencia respiratoria', 'respiratoryRateRpm', '22')}
                  {renderVitalInput('Temperatura', 'temperatureC', '38.4')}
                  {renderVitalInput('TRC', 'capillaryRefillSec', '1.5')}
                  {renderVitalInput('Mucosas', 'mucousMembranes', 'Rosadas húmedas')}
                  {renderVitalInput('Hidratación', 'hydrationStatus', 'Normohidratado')}
                  {renderVitalInput('Presión arterial', 'bloodPressureMmHg', '120/80')}
                  {renderVitalInput('Peso', 'weightKg', '12.5')}
                  {renderVitalInput('Condición corporal', 'bodyConditionScore', '5')}
                  {renderVitalInput('Escala dolor', 'painScore', '2')}
                </div>

                {vitalsAnomalies.length > 0 ? (
                  <div className="zv-vet-allergy-alert" role="status">
                    <AlertTriangle size={16} aria-hidden="true" />
                    <div>
                      <strong>Alertas de rango fisiológico ({activePatient.species}):</strong>
                      <ul className="zv-vet-compact-list">
                        {vitalsAnomalies.map((a) => (
                          <li key={a.field}>{a.message}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ) : null}

                <div className="controls">
                  <button
                    type="submit"
                    className="pp-btn"
                    disabled={savingVitals || !canWriteVitals.allowed}
                  >
                    <Plus size={15} aria-hidden="true" /> Guardar signos vitales en historia
                  </button>
                </div>
              </form>

              <WeightEvolutionTimelineCard
                petName={activePatient.petName}
                points={activeWeightPoints}
                theme={clinicTheme}
                canEditWeight={canWriteVitals.allowed}
                onAddManualWeight={async (input) => {
                  if (!onAddManualWeightCheckpoint) return;
                  await onAddManualWeightCheckpoint({
                    petId: activePatient.petId,
                    date: input.date,
                    weightKg: input.weightKg,
                    notes: input.notes,
                  });
                }}
              />

              <PetTimelinePanel
                petName={activePatient.petName}
                petSpecies={activePatient.species}
                events={activeEvents}
                canManageClinicalProtected={clinicalWriteAccess.allowed}
                addendaByRecordId={addendaByRecordId}
                onOpenAddendumModal={onOpenAddendumModal}
                onVerifyPendingRecord={onVerifyPendingRecord}
                onLogEvent={async (draft) => {
                  if (onLogTimelineEvent) {
                    await onLogTimelineEvent(activePatient.petId, draft);
                  }
                }}
                onDownloadDocument={() => {
                  onStatusFeedback('Descarga los adjuntos desde el expediente del paciente o la sección de Imagenología/Laboratorio.');
                }}
              />
            </>
          ) : null}
        </section>
      </div>
    );
  }

  // ============================================================================
  // MODE 4: DIAGNÓSTICOS Y PLAN (§6.8)
  // ============================================================================
  if (mode === 'diagnosticos') {
    const handleSaveDiagnosis = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!activePatient || !onLogTimelineEvent) return;
      if (!clinicalWriteAccess.allowed) {
        onStatusFeedback(clinicalWriteAccess.message);
        return;
      }
      if (!diagTitle.trim()) {
        onStatusFeedback('Ingresa el diagnóstico clínico.');
        return;
      }
      setSavingDiag(true);
      try {
        await onLogTimelineEvent(activePatient.petId, {
          category: 'consulta',
          title: `Diagnóstico (${diagCertainty}): ${diagTitle.trim()}`,
          date: diagDate,
          clinicName: activeClinic?.name || 'Establecimiento veterinario',
          facilityType: 'clinica',
          professionalName: accessHelpers.activeOperatorName,
          weightKg: '',
          severityOrDose: diagCode.trim() ? `Código: ${diagCode.trim()}` : diagCertainty,
          nextDueDate: diagFollowUp,
          notes: `Certeza diagnóstica: ${diagCertainty}. Plan de manejo: ${diagPlan.trim() || 'Seguimiento clínico indicado.'}`,
        });
        setDiagTitle('');
        setDiagCode('');
        setDiagPlan('');
        onStatusFeedback(`Diagnóstico y plan registrados para ${activePatient.petName}.`);
      } catch (err) {
        onStatusFeedback(
          err instanceof Error ? err.message : 'No fue posible guardar el diagnóstico clínico.'
        );
      } finally {
        setSavingDiag(false);
      }
    };

    const diagEvents = activeEvents.filter(
      (e) => e.title.toLowerCase().includes('diagnóstico') || e.category === 'consulta'
    );

    return (
      <div className="zv-vet-stack">
        <section className="card" aria-labelledby="zvDiagTitle">
          <div className="bar">
            <div>
              <h2 id="zvDiagTitle">
                <ClipboardCheck size={18} aria-hidden="true" /> Diagnósticos clínicos y plan de manejo
              </h2>
              <p className="muted completeness-meta">
                Registro de diagnósticos presuntivos, diferenciales o confirmados vinculados al plan terapéutico compartido con el tutor.
              </p>
            </div>
          </div>

          {renderPatientPicker()}

          {activePatient && clinicalWriteAccess.allowed ? (
            <form className="zv-vet-form-card" onSubmit={handleSaveDiagnosis}>
              <div className="wizard-three-col">
                <label className="pp-label">
                  Certeza diagnóstica
                  <select
                    className="pp-select"
                    value={diagCertainty}
                    onChange={(e) =>
                      setDiagCertainty(e.target.value as 'presuntivo' | 'confirmado' | 'diferencial')
                    }
                  >
                    <option value="presuntivo">Presuntivo</option>
                    <option value="confirmado">Confirmado</option>
                    <option value="diferencial">Diferencial</option>
                  </select>
                </label>
                <label className="pp-label">
                  Fecha
                  <input
                    type="date"
                    className="pp-input"
                    value={diagDate}
                    onChange={(e) => setDiagDate(e.target.value)}
                  />
                </label>
                <label className="pp-label">
                  Código / Referencia clínica (opcional)
                  <input
                    className="pp-input"
                    value={diagCode}
                    onChange={(e) => setDiagCode(e.target.value)}
                    placeholder="Ej. DERM-04"
                  />
                </label>
              </div>
              <div className="wizard-two-col">
                <label className="pp-label">
                  Diagnóstico clínico
                  <input
                    className="pp-input"
                    required
                    value={diagTitle}
                    onChange={(e) => setDiagTitle(e.target.value)}
                    placeholder="Ej. Dermatitis alérgica por pulgas"
                  />
                </label>
                <label className="pp-label">
                  Control sugerido
                  <input
                    type="date"
                    className="pp-input"
                    value={diagFollowUp}
                    onChange={(e) => setDiagFollowUp(e.target.value)}
                  />
                </label>
              </div>
              <label className="pp-label">
                Plan de manejo clínico e instrucciones para el propietario
                <textarea
                  className="pp-textarea"
                  rows={3}
                  value={diagPlan}
                  onChange={(e) => setDiagPlan(e.target.value)}
                  placeholder="Estudios solicitados, medidas en casa, signos de alarma..."
                />
              </label>
              <div className="controls">
                <button type="submit" className="pp-btn" disabled={savingDiag}>
                  <Plus size={15} aria-hidden="true" /> Registrar diagnóstico en Zoovio Health
                </button>
              </div>
            </form>
          ) : (
            <div className="zv-vet-guard-banner" role="alert">
              <ShieldAlert size={16} aria-hidden="true" />
              <span>{clinicalWriteAccess.message}</span>
            </div>
          )}

          <div className="zv-vet-list">
            {diagEvents.slice(0, 8).map((ev) => (
              <article key={ev.id} className="row">
                <div>
                  <strong>{ev.title}</strong>
                  <small className="muted tabular-nums">
                    {formatClinicalDate(ev.date)} · {ev.clinicName} · {ev.description}
                  </small>
                </div>
                <CheckCircle2 size={16} aria-hidden="true" />
              </article>
            ))}
          </div>
        </section>
      </div>
    );
  }

  // ============================================================================
  // MODE 5: VACUNACIÓN Y DESPARASITACIÓN (§6.10)
  // ============================================================================
  const prevAccess = accessHelpers.canPerform('edit_consultation_draft', activePatient, {
    requiresClinicalWrite: true,
    requiredCategory: 'vacunas',
  });

  const handleSavePreventive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePatient || !onLogTimelineEvent) return;
    if (!prevAccess.allowed) {
      onStatusFeedback(prevAccess.message);
      return;
    }
    setSavingVac(true);
    try {
      const lotInfo = [
        vacLot ? `Lote: ${vacLot}` : '',
        vacManufacturer ? `Lab: ${vacManufacturer}` : '',
        vacRoute ? `Vía: ${vacRoute}` : '',
      ]
        .filter(Boolean)
        .join(' · ');

      await onLogTimelineEvent(activePatient.petId, {
        category: vacKind,
        title: vacTitle.trim(),
        date: vacDate,
        clinicName: activeClinic?.name || 'Establecimiento veterinario',
        facilityType: 'clinica',
        professionalName: accessHelpers.activeOperatorName,
        weightKg: '',
        severityOrDose: lotInfo || 'Esquema verificado',
        nextDueDate: vacNextDue,
        notes: vacNotes.trim() || `Aplicación clínica registrada en Zoovio Vet (${lotInfo || 'sin lote especificado'}).`,
      });
      setVacLot('');
      setVacNotes('');
      onStatusFeedback(
        `${vacKind === 'vacuna' ? 'Vacuna' : 'Desparasitación'} verificada para ${activePatient.petName}. Próximo refuerzo visible en Zoovio Pet.`
      );
      } catch (err) {
        onStatusFeedback(
          err instanceof Error ? err.message : 'No fue posible registrar la aplicación preventiva.'
        );
      } finally {
        setSavingVac(false);
      }
    };

  const prevHistory = activeEvents.filter(
    (e) => e.category === 'vacuna' || e.category === 'desparasitacion'
  );

  return (
    <div className="zv-vet-stack">
      <section className="card" aria-labelledby="zvPrevTitle">
        <div className="bar">
          <div>
            <h2 id="zvPrevTitle">
              <Syringe size={18} aria-hidden="true" /> Vacunación y desparasitación clínica
            </h2>
            <p className="muted completeness-meta">
              Registro verificado con lote, fabricante, vía y cálculo sugerido de próximo refuerzo sincronizado con el pasaporte y calendario de Zoovio Pet.
            </p>
          </div>
        </div>

        {renderPatientPicker()}

        {activePatient && prevAccess.allowed ? (
          <form className="zv-vet-form-card" onSubmit={handleSavePreventive}>
            <div className="wizard-three-col">
              <label className="pp-label">
                Tipo de inmunización / prevención
                <select
                  className="pp-select"
                  value={vacKind}
                  onChange={(e) => {
                    const next = e.target.value as 'vacuna' | 'desparasitacion';
                    setVacKind(next);
                    setVacTitle(next === 'vacuna' ? 'Vacuna Polivalente' : 'Desparasitación interna y externa');
                  }}
                >
                  <option value="vacuna">Vacuna clínica</option>
                  <option value="desparasitacion">Desparasitación clínica</option>
                </select>
              </label>
              <label className="pp-label">
                Biológico / Producto aplicado
                <input
                  className="pp-input"
                  required
                  value={vacTitle}
                  onChange={(e) => setVacTitle(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Fecha de aplicación
                <input
                  type="date"
                  className="pp-input"
                  value={vacDate}
                  onChange={(e) => setVacDate(e.target.value)}
                />
              </label>
            </div>

            {vacKind === 'vacuna' ? (
              <VaccineSuggestionPanel
                species={activePatient.species}
                protocolId={vacProtocol}
                regimen={vacRegimen}
                applicationDate={vacDate}
                currentNextDueDate={vacNextDue}
                titleValue={vacTitle}
                onSelectProtocol={(pid, nextTitle, sugDate) => {
                  setVacProtocol(pid);
                  if (nextTitle) setVacTitle(nextTitle);
                  if (sugDate) setVacNextDue(sugDate);
                }}
                onChangeRegimen={(reg, sugDate) => {
                  setVacRegimen(reg);
                  if (sugDate) setVacNextDue(sugDate);
                }}
                onApplySuggestedDate={(d) => setVacNextDue(d)}
              />
            ) : null}

            <div className="wizard-three-col">
              <label className="pp-label">
                Lote
                <input
                  className="pp-input"
                  value={vacLot}
                  onChange={(e) => setVacLot(e.target.value)}
                  placeholder="Ej. LOT-2026-A8"
                />
              </label>
              <label className="pp-label">
                Laboratorio / Fabricante
                <input
                  className="pp-input"
                  value={vacManufacturer}
                  onChange={(e) => setVacManufacturer(e.target.value)}
                  placeholder="Ej. Zoetis / MSD / Boehringer"
                />
              </label>
              <label className="pp-label">
                Vía de administración
                <input
                  className="pp-input"
                  value={vacRoute}
                  onChange={(e) => setVacRoute(e.target.value)}
                />
              </label>
            </div>

            <div className="wizard-two-col">
              <label className="pp-label">
                Próxima fecha sugerida / refuerzo
                <input
                  type="date"
                  className="pp-input"
                  value={vacNextDue}
                  onChange={(e) => setVacNextDue(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Observaciones clínicas
                <input
                  className="pp-input"
                  value={vacNotes}
                  onChange={(e) => setVacNotes(e.target.value)}
                  placeholder="Tolerancia, zona de aplicación..."
                />
              </label>
            </div>

            <div className="controls">
              <button type="submit" className="pp-btn" disabled={savingVac}>
                <Clock size={15} aria-hidden="true" /> Registrar y verificar en Zoovio Health
              </button>
            </div>
          </form>
        ) : (
          <div className="zv-vet-guard-banner" role="alert">
            <ShieldAlert size={16} aria-hidden="true" />
            <span>{prevAccess.message}</span>
          </div>
        )}

        <div className="zv-vet-list">
          {prevHistory.length === 0 ? (
            <p className="muted">No hay vacunas ni desparasitaciones previas visibles para este paciente.</p>
          ) : (
            prevHistory.map((ev) => (
              <article key={ev.id} className="row">
                <div>
                  <strong>{ev.title}</strong>
                  <small className="muted tabular-nums">
                    {formatClinicalDate(ev.date)} · {ev.clinicName} · {ev.rawRecord?.severityOrDose || 'Sin lote'}
                    {ev.followUpDate ? ` · Próxima: ${formatClinicalDate(ev.followUpDate)}` : ''}
                  </small>
                </div>
                <span className="zv-vet-status-text">{ev.verificationStatus || 'registrado'}</span>
              </article>
            ))
          )}
        </div>
      </section>
    </div>
  );
};


