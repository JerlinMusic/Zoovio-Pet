import { useEffect, useId, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardList,
  Download,
  FileUp,
  Mic,
  MicOff,
  Search,
  Send,
  Stethoscope,
  X,
} from 'lucide-react';
import { usePetBotVoice } from '../../hooks/usePetBotVoice';
import {
  advancePetBotTask,
  detectPetBotTaskIntent,
  formatTaskSummaryLines,
  PETBOT_PHASE_LABELS,
  startPetBotTask,
  type PetBotActiveTask,
  type PetBotAgentContext,
} from '../../lib/petbotAgent';
import {
  appendPetBotAuditEntry,
  buildOperationIdempotencyKey,
  buildProactiveInsights,
  getToolAutonomyLevel,
  PETBOT_AUTONOMY_LABELS,
  PetBotIdempotencyGuard,
} from '../../lib/petbotCore';
import {
  buildRealPetBotReport,
  detectReportIntent,
  triggerReportDownload,
  type PetBotGeneratedReport,
} from '../../lib/petbotReports';
import {
  createPetBotTrackedTask,
  isActiveTrackedTaskStatus,
  loadPetBotTrackedTasks,
  parseCreateTaskIntent,
  PETBOT_TRACKED_TASK_STATUS_LABELS,
  savePetBotTrackedTasks,
  updatePetBotTrackedTaskStatus,
  type PetBotTrackedTask,
} from '../../lib/petbotTasks';
import { retrievePetBotKnowledge } from '../../lib/petbotKnowledge';
import { formatClinicalDate } from '../../lib/zoovioDesign';
import type { TimelineCategory, TimelineEvent } from '../../lib/timeline';
import type { ZoovioVetSectionId } from '../../lib/workspaceNavigation';
import type { HealthAccessCategory, ServiceCategory } from '../../types/zoovioPet';
import type { VetClinicalAccessHelpers, VetClinicPatientSummary } from './vetWorkspaceTypes';

const summaries: Array<{ label: string; permission: HealthAccessCategory; categories: TimelineCategory[] }> = [
  { label: 'Consultas', permission: 'consultas', categories: ['consulta', 'control'] },
  { label: 'Vacunas', permission: 'vacunas', categories: ['vacuna'] },
  { label: 'Exámenes', permission: 'examenes_laboratorio', categories: ['examen', 'resultado'] },
];

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim();

function mapVetServiceCategory(raw: string): ServiceCategory {
  if (raw === 'vacunacion' || raw === 'desparasitacion' || raw === 'laboratorio' || raw === 'control') return raw;
  if (raw === 'estetica') return 'peluqueria';
  if (raw === 'consulta' || raw === 'urgencias' || raw === 'cirugia') return 'consulta';
  return 'otro';
}

interface Props {
  patients: VetClinicPatientSummary[];
  activePatientId?: string;
  clinicId?: string;
  clinicName?: string;
  access: VetClinicalAccessHelpers;
  timeline: Record<string, TimelineEvent[]>;
  onOpen: (target: ZoovioVetSectionId, petId?: string) => void;
  onCreateClinicService?: (draft: {
    category: ServiceCategory;
    name: string;
    description: string;
    durationMinutes: number;
    priceCop: number;
  }) => Promise<void>;
}

export function VetPetBotTools({
  patients,
  activePatientId,
  clinicId,
  clinicName,
  access,
  timeline,
  onOpen,
  onCreateClinicService,
}: Props) {
  const titleId = useId();
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [commandInput, setCommandInput] = useState('');
  const [activeTask, setActiveTask] = useState<PetBotActiveTask | null>(null);
  const [taskBusy, setTaskBusy] = useState(false);
  const [assistantNotes, setAssistantNotes] = useState<Array<{ id: string; text: string }>>([]);
  const [latestReport, setLatestReport] = useState<PetBotGeneratedReport | null>(null);
  const [showTasks, setShowTasks] = useState(false);
  const idempotencyGuardRef = useRef(new PetBotIdempotencyGuard(120_000));
  const vetStorageKey = clinicId || 'clinic';
  const [trackedTasks, setTrackedTasks] = useState<PetBotTrackedTask[]>(() =>
    loadPetBotTrackedTasks(vetStorageKey, 'vet')
  );
  useEffect(() => {
    setTrackedTasks(loadPetBotTrackedTasks(vetStorageKey, 'vet'));
  }, [vetStorageKey]);
  const persistTrackedTasks = (updater: (prev: PetBotTrackedTask[]) => PetBotTrackedTask[]) => {
    setTrackedTasks((prev) => {
      const next = updater(prev);
      savePetBotTrackedTasks(vetStorageKey, 'vet', next);
      return next;
    });
  };
  const voice = usePetBotVoice({
    language: 'es',
    allowRemoteTranscription: false,
    onTranscriptReady: (text) =>
      setCommandInput((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text)),
  });

  const canRead = (patient: VetClinicPatientSummary, requiredCategory: HealthAccessCategory) =>
    access.canPerform('access_patient_emr', patient, { requiredCategory }).allowed;
  // Having a reservation alone does not grant access to the patient's file.
  const allowed = patients.filter(patient => summaries.some(({ permission }) => canRead(patient, permission)));
  const selected = selectedIds.flatMap(id => allowed.find(patient => patient.petId === id) || []);
  const active = allowed.find(patient => patient.petId === activePatientId);
  const tokens = normalize(search).split(/\s+/).filter(Boolean);
  const visible = allowed.filter(patient => {
    const searchable = normalize([patient.petName, patient.species, patient.zoovioId || ''].join(' '));
    return tokens.every(token => searchable.includes(token));
  }).sort((a, b) => a.petName.localeCompare(b.petName, 'es'));
  const toggle = (id: string) => {
    const current = selected.map(patient => patient.petId);
    setSelectedIds(current.includes(id) ? current.filter(item => item !== id) : current.length < 4 ? [...current, id] : current);
  };

  const canManageClinicServices =
    Boolean(onCreateClinicService) && access.canPerform('manage_schedule').allowed;

  const buildVetAgentContext = (): PetBotAgentContext => ({
    roleMode: 'vet',
    vet: {
      clinicId,
      clinicName,
      activePatientId,
      canCreateService: canManageClinicServices,
      canManageSchedule: access.canPerform('manage_schedule').allowed,
      patients: allowed.map((patient) => ({
        petId: patient.petId,
        petName: patient.petName,
        species: patient.species,
        breed: patient.breed,
        weightKg: patient.weightKg,
        zoovioId: patient.zoovioId,
        allergies: canRead(patient, 'alergias_antecedentes') ? patient.allergies : [],
        canReadEmr: true,
        canWriteConsultation: access.canPerform('edit_consultation_draft', patient, {
          requiredCategory: 'consultas',
          requiresClinicalWrite: true,
        }).allowed,
        canUploadLab: access.canPerform('manage_lab_orders', patient, {
          requiredCategory: 'examenes_laboratorio',
          requiresClinicalWrite: true,
        }).allowed,
        missingClinicalFields: [
          ...(!patient.weightKg ? ['Peso registrado'] : []),
          ...(!patient.zoovioId ? ['Código Zoovio'] : []),
        ],
      })),
    },
  });

  const pushNote = (text: string) => {
    setAssistantNotes((prev) => [...prev.slice(-4), { id: `vn_${Date.now()}_${prev.length}`, text }]);
  };

  const executeVetTask = async (task: PetBotActiveTask) => {
    const autonomyLevel = getToolAutonomyLevel(task.kind);
    const idempotencyKey = buildOperationIdempotencyKey('vet', task.kind, task.values);
    if (idempotencyGuardRef.current.hasExecuted(idempotencyKey)) {
      appendPetBotAuditEntry({
        userId: vetStorageKey,
        roleMode: 'vet',
        toolId: task.kind,
        autonomyLevel,
        idempotencyKey,
        outcome: 'blocked',
        summary: `Ejecución duplicada bloqueada: ${task.title}`,
      });
      pushNote(`Ya ejecutaste "${task.title}" hace un momento con los mismos datos.`);
      setActiveTask(null);
      return;
    }

    setTaskBusy(true);
    try {
      const v = task.values;
      if (task.kind === 'vet_draft_consultation') {
        const targetPetId = v.petId || activePatientId || allowed[0]?.petId;
        if (!targetPetId) {
          pushNote('Selecciona un paciente autorizado para abrir el formulario de consulta.');
          setActiveTask(null);
          return;
        }
        const summaryText = formatTaskSummaryLines(task).map((l) => l.replace(/\*\*/g, '')).join(' · ');
        idempotencyGuardRef.current.markExecuted(idempotencyKey);
        appendPetBotAuditEntry({
          userId: vetStorageKey,
          roleMode: 'vet',
          toolId: task.kind,
          autonomyLevel,
          idempotencyKey,
          outcome: 'ok',
          summary: `Borrador de consulta preparado: ${summaryText}`,
        });
        persistTrackedTasks((prev) => [
          createPetBotTrackedTask({
            userId: vetStorageKey,
            roleMode: 'vet',
            title: task.title,
            detail: summaryText,
            status: 'requiere_aprobacion',
            linkedKind: task.kind,
          }),
          ...prev,
        ]);
        pushNote(
          `Borrador clínico preparado y sujeto a revisión y firma veterinaria (${summaryText}). Abriendo formulario de Consulta…`
        );
        setActiveTask(null);
        onOpen('consultas', targetPetId);
        return;
      }
      if (task.kind === 'vet_create_service' && onCreateClinicService) {
        await onCreateClinicService({
          category: mapVetServiceCategory(v.category || 'consulta'),
          name: (v.name || '').trim(),
          description: (v.description || '').trim() || `${(v.name || '').trim()} disponible en clínica.`,
          durationMinutes: Math.max(10, Math.min(480, Math.round(Number(v.durationMinutes) || 30))),
          priceCop: Math.max(0, Math.round(Number(v.priceCop) || 0)),
        });
        idempotencyGuardRef.current.markExecuted(idempotencyKey);
        appendPetBotAuditEntry({
          userId: vetStorageKey,
          roleMode: 'vet',
          toolId: task.kind,
          autonomyLevel,
          idempotencyKey,
          outcome: 'ok',
          summary: `Servicio veterinario creado: ${v.name}`,
        });
        persistTrackedTasks((prev) => [
          createPetBotTrackedTask({
            userId: vetStorageKey,
            roleMode: 'vet',
            title: `Servicio: ${v.name}`,
            detail: `$${Number(v.priceCop).toLocaleString('es-CO')} COP`,
            status: 'completada',
            linkedKind: task.kind,
          }),
          ...prev,
        ]);
        pushNote(`Servicio veterinario creado: ${v.name} ($${Number(v.priceCop).toLocaleString('es-CO')} COP).`);
        setActiveTask(null);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo completar la acción.';
      appendPetBotAuditEntry({
        userId: vetStorageKey,
        roleMode: 'vet',
        toolId: task.kind,
        autonomyLevel,
        idempotencyKey,
        outcome: 'error',
        summary: `${task.title}: ${msg}`,
      });
      pushNote(`Error al ejecutar: ${msg}`);
      setActiveTask((prev) => (prev ? { ...prev, phase: 'validar', validationErrors: [msg] } : null));
    } finally {
      setTaskBusy(false);
    }
  };

  const handleGenerateLocalReport = () => {
    const report = buildRealPetBotReport('vet', { portalMode: 'vet' }, buildVetAgentContext());
    setLatestReport(report);
    appendPetBotAuditEntry({
      userId: vetStorageKey,
      roleMode: 'vet',
      toolId: 'report_export',
      autonomyLevel: 'nivel_1_directo',
      outcome: 'ok',
      summary: `Informe local generado: ${report.title}`,
    });
    pushNote(report.summaryText.replace(/\*\*/g, ''));
  };

  const handleAssistantCommand = async (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed || taskBusy) return;
    setCommandInput('');

    if (activeTask && activeTask.phase !== 'completado' && activeTask.phase !== 'cancelado') {
      const step = advancePetBotTask(activeTask, trimmed);
      pushNote(step.reply.replace(/\*\*/g, ''));
      if (step.cancelled) {
        setActiveTask(null);
        return;
      }
      if (step.readyToExecute) {
        setActiveTask(step.task);
        await executeVetTask(step.task);
        return;
      }
      setActiveTask(step.task);
      return;
    }

    const parsedTask = parseCreateTaskIntent(trimmed);
    if (parsedTask) {
      const created = createPetBotTrackedTask({
        userId: vetStorageKey,
        roleMode: 'vet',
        title: parsedTask.title,
        dueDate: parsedTask.dueDate,
        status: 'pendiente',
      });
      persistTrackedTasks((prev) => [created, ...prev]);
      pushNote(`Tarea local guardada: ${created.title}${created.dueDate ? ` (${created.dueDate})` : ''}.`);
      return;
    }

    if (detectReportIntent(trimmed)) {
      handleGenerateLocalReport();
      return;
    }

    if (/^(abrir|ver|ir a)?\s*(agenda|citas)$/.test(normalize(trimmed)) && access.canPerform('manage_schedule').allowed) {
      pushNote('Abriendo la agenda de la clínica.');
      onOpen('agenda');
      return;
    }

    if (/^(ver|abrir|mostrar)?\s*(tareas|mis tareas)$/.test(normalize(trimmed))) {
      setShowTasks(true);
      pushNote(`Mostrando tareas locales de la clínica (${trackedTasks.filter((t) => isActiveTrackedTaskStatus(t.status)).length} activa(s)).`);
      return;
    }

    const kb = retrievePetBotKnowledge(trimmed, 'vet');
    if (kb) {
      pushNote(`${kb.answer.replace(/\*\*/g, '')} (${kb.sourceLabel})`);
      return;
    }

    const intent = detectPetBotTaskIntent(trimmed, 'vet', buildVetAgentContext());
    if (intent) {
      const res = startPetBotTask(intent, trimmed, buildVetAgentContext());
      pushNote(res.reply.replace(/\*\*/g, ''));
      if (res.openAttachmentPicker) {
        const target = active || allowed[0];
        if (target) onOpen('laboratorio', target.petId);
        setActiveTask(null);
        return;
      }
      if (res.cancelled || res.task.phase === 'completado') {
        setActiveTask(null);
        return;
      }
      setActiveTask(res.task);
      return;
    }

    const normCmd = normalize(trimmed);
    const matchedPatient = allowed.find((p) => normCmd.includes(normalize(p.petName)));
    if (matchedPatient || /\b(paciente|pacientes|alergia|vacuna|examen|consulta|historial)\b/.test(normCmd)) {
      const targetList = matchedPatient ? [matchedPatient] : allowed.slice(0, 5);
      if (targetList.length === 0) {
        pushNote('Aún no hay pacientes con acceso autorizado en esta clínica.');
        return;
      }
      if (matchedPatient && !selectedIds.includes(matchedPatient.petId)) {
        setSelectedIds((prev) => [...prev, matchedPatient.petId]);
      }
      const lines = targetList.map((p) => {
        const events = (timeline[p.petId] || []).filter((ev) => !ev.sample);
        const visibleCount = events.length;
        const lastDate = events.reduce<string>((latest, ev) => (ev.date > latest ? ev.date : latest), '');
        return `• ${p.petName} (${p.species}): ${visibleCount} registro(s) visible(s)${lastDate ? `, último ${formatClinicalDate(lastDate)}` : ''}`;
      });
      pushNote(
        `Consulta local de paciente(s) autorizado(s) (${allowed.length} total):\n${lines.join('\n')}\nPuedes pedir: "Preparar consulta", "Revisar pendientes" o "Generar informe".`
      );
      return;
    }

    if (/\b(agenda|cita|citas|tramite|trámites|plataforma|modulo|modulos|servicio|servicios|privacidad|qr)\b/.test(normCmd)) {
      pushNote(
        `En Zoovio Vet puedes consultar pacientes autorizados, abrir la agenda, registrar consultas/borradores SOAP, cargar resultados de laboratorio, gestionar servicios y descargar informes. Escríbeme por ejemplo "abrir agenda", "crear servicio", "revisar pendientes" o "generar informe".`
      );
      return;
    }

    pushNote('Puedo ayudarte localmente con consultas sobre pacientes autorizados, trámites de la plataforma, "abrir agenda", "preparar consulta", "revisar pendientes", "crear servicio", "ver tareas" o "generar informe".');
  };

  const proactiveInsights = buildProactiveInsights(buildVetAgentContext());

  return (
    <section className="petbot-vet-tools" aria-labelledby={titleId}>
      {/* Unified scrollable workspace thread */}
      <div className="petbot-thread petbot-vet-tools-body">
        <div className="petbot-msg petbot-msg-model petbot-vet-intro">
          <h3 id={titleId} className="petbot-vet-intro-title">PetBot Clínico</h3>
          <p className="muted petbot-vet-intro-copy">
            Consulta pacientes autorizados, resuelve preguntas generales de la plataforma y gestiona borradores desde un solo chat. Todo se procesa localmente sin enviar expedientes a IA externa ni guardar cambios definitivos por ti.
          </p>
          {proactiveInsights.length > 0 ? (
            <small className="petbot-vet-alert-line" role="status">
              <strong>Alerta local:</strong> {proactiveInsights[0].title} — {proactiveInsights[0].detail}
            </small>
          ) : null}
        </div>

        {showTasks ? (
          <article className="petbot-msg petbot-msg-model" role="region" aria-label="Tareas locales de clínica">
            <div className="flex items-center justify-between gap-2 mb-1">
              <strong>Tareas de clínica (local)</strong>
              <button type="button" className="petbot-subpanel-close" aria-label="Cerrar tareas" onClick={() => setShowTasks(false)}>
                <X size={12} aria-hidden="true" />
              </button>
            </div>
            {trackedTasks.length === 0 ? (
              <small className="muted">Sin tareas registradas. Escribe: «crea una tarea para revisar controles hoy».</small>
            ) : (
              <ul className="zv-vet-compact-list">
                {trackedTasks.slice(0, 12).map((t) => (
                  <li key={t.id}>
                    <strong>{t.title}</strong> · {PETBOT_TRACKED_TASK_STATUS_LABELS[t.status]}
                    {t.dueDate ? ` · ${t.dueDate}` : ''}
                    {isActiveTrackedTaskStatus(t.status) ? (
                      <span className="inline-flex gap-1 ml-2">
                        <button
                          type="button"
                          className="petbot-tool-btn"
                          onClick={() => persistTrackedTasks((prev) => updatePetBotTrackedTaskStatus(prev, t.id, 'completada'))}
                        >
                          <Check size={11} aria-hidden="true" /> Hecha
                        </button>
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </article>
        ) : null}

        {latestReport ? (
          <article className="petbot-msg petbot-msg-model" role="region" aria-label={latestReport.title}>
            <div className="flex items-center justify-between gap-2 mb-1">
              <strong>{latestReport.title}</strong>
              <button type="button" className="petbot-subpanel-close" aria-label="Cerrar informe" onClick={() => setLatestReport(null)}>
                <X size={12} aria-hidden="true" />
              </button>
            </div>
            <small className="muted block mb-1">{latestReport.periodLabel} · {latestReport.sourceLabel}</small>
            <ul className="zv-vet-compact-list">
              {latestReport.rows.map((r, i) => (
                <li key={`${r.label}_${i}`}><strong>{r.label}:</strong> {r.value}</li>
              ))}
            </ul>
            <div className="controls mt-1.5">
              <button type="button" className="petbot-tool-btn" onClick={() => triggerReportDownload(latestReport, 'csv')}>
                <Download size={12} aria-hidden="true" /> CSV
              </button>
              <button type="button" className="petbot-tool-btn" onClick={() => triggerReportDownload(latestReport, 'markdown')}>
                <Download size={12} aria-hidden="true" /> Markdown
              </button>
              <button type="button" className="petbot-tool-btn" onClick={() => triggerReportDownload(latestReport, 'json')}>
                <Download size={12} aria-hidden="true" /> JSON
              </button>
            </div>
          </article>
        ) : null}

        {activeTask && activeTask.phase !== 'completado' && activeTask.phase !== 'cancelado' ? (
          <article className="petbot-msg petbot-msg-model" role="region" aria-label={`Flujo clínico guiado: ${activeTask.title}`}>
            <div className="flex items-center justify-between gap-2 mb-1">
              <strong>{activeTask.title}</strong>
              <small className="muted">Paso: {PETBOT_PHASE_LABELS[activeTask.phase]}</small>
            </div>
            <small className="muted block mb-1">
              {PETBOT_AUTONOMY_LABELS[getToolAutonomyLevel(activeTask.kind)]}
            </small>
            {activeTask.requiresClinicalReview ? (
              <small className="muted block mb-1">Borrador sujeto a revisión y confirmación del veterinario.</small>
            ) : null}
            <div className="controls">
              {activeTask.phase === 'validar' ? (
                <>
                  <button type="button" className="petbot-tool-btn active" disabled={taskBusy} onClick={() => void handleAssistantCommand('confirmar')}>
                    <CheckCircle2 size={13} aria-hidden="true" /> Confirmar
                  </button>
                  <button type="button" className="petbot-tool-btn" disabled={taskBusy} onClick={() => void handleAssistantCommand('editar')}>
                    Editar
                  </button>
                </>
              ) : (
                <>
                  {activeTask.fields.find((f) => f.key === activeTask.currentFieldKey)?.options?.slice(0, 4).map((opt) => (
                    <button key={opt.value} type="button" className="petbot-tool-btn" disabled={taskBusy}
                      onClick={() => void handleAssistantCommand(opt.label)}>
                      {opt.label}
                    </button>
                  ))}
                  {activeTask.fields.find((f) => f.key === activeTask.currentFieldKey)?.required === false ? (
                    <button type="button" className="petbot-tool-btn" disabled={taskBusy} onClick={() => void handleAssistantCommand('omitir')}>
                      Omitir
                    </button>
                  ) : null}
                </>
              )}
              <button type="button" className="petbot-tool-btn" disabled={taskBusy} onClick={() => void handleAssistantCommand('cancelar')}>
                <X size={13} aria-hidden="true" /> Cancelar
              </button>
            </div>
          </article>
        ) : null}

        {assistantNotes.length > 0 ? (
          <div className="space-y-1.5" aria-live="polite">
            {assistantNotes.slice(-2).map((note) => (
              <article key={note.id} className="petbot-msg petbot-msg-model">
                <p className="petbot-msg-para">{note.text}</p>
              </article>
            ))}
          </div>
        ) : null}

        <div className="petbot-vet-patients-card">
          <label className="pp-label">
            Buscar pacientes autorizados
            <span className="care-input-icon-wrap">
              <Search className="care-input-icon" size={15} aria-hidden="true" />
              <input className="pp-input care-input-with-icon" type="search" value={search} placeholder="Nombre, especie o identificación"
                onChange={event => setSearch(event.target.value)} />
            </span>
          </label>
          {!allowed.length ? <p className="muted">No hay pacientes con permisos de expediente para este perfil y sede.</p> : (
            <>
              <div className="controls">
                {active && !selected.some(patient => patient.petId === active.petId) && selected.length < 4 ? (
                  <button type="button" className="petbot-tool-btn" onClick={() => toggle(active.petId)}>Añadir paciente activo</button>
                ) : null}
                {selected.length ? <button type="button" className="petbot-tool-btn" onClick={() => setSelectedIds([])}>Limpiar selección</button> : null}
              </div>
              <p className="muted tabular-nums" aria-live="polite">{selected.length} de 4 pacientes seleccionados</p>
              {!visible.length ? <p className="muted">No encontramos pacientes autorizados con esa búsqueda.</p> : (
                <div className="controls" role="group" aria-label="Seleccionar pacientes para revisar">
                  {visible.slice(0, 8).map(patient => {
                    const isSelected = selected.some(item => item.petId === patient.petId);
                    return <button key={patient.petId} type="button" className={`petbot-tool-btn${isSelected ? ' active' : ''}`}
                      aria-pressed={isSelected} disabled={selected.length >= 4 && !isSelected} onClick={() => toggle(patient.petId)}>
                      <span>{patient.petName} · {patient.species}{patient.zoovioId ? ` · ${patient.zoovioId}` : ''}</span>
                    </button>;
                  })}
                </div>
              )}
              {visible.length > 8 ? <small className="muted">Mostrando 8 de {visible.length}. Escribe un nombre o identificación para acotar la búsqueda.</small> : null}
            </>
          )}
        </div>

        {selected.map(patient => {
          const canUpload = access.canPerform('manage_lab_orders', patient, { requiredCategory: 'examenes_laboratorio', requiresClinicalWrite: true }).allowed;
          const canRegister = access.canPerform('edit_consultation_draft', patient, { requiredCategory: 'consultas', requiresClinicalWrite: true }).allowed;
          return (
            <article className="petbot-msg petbot-msg-model" key={patient.petId}>
              <h4>{patient.petName} · {patient.species}</h4>
              <ul className="zv-vet-compact-list">
                {summaries.filter(({ permission }) => canRead(patient, permission)).map(({ label, categories }) => {
                  const records = (timeline[patient.petId] || []).filter(event => !event.sample && categories.includes(event.category));
                  const last = records.reduce<string>((latest, event) => event.date > latest ? event.date : latest, '');
                  return <li key={label}><strong>{label}:</strong> {last ? `${records.length} visibles · último ${formatClinicalDate(last)}` : 'Sin registros visibles'}</li>;
                })}
              </ul>
              <div className="controls">
                <button type="button" className="petbot-tool-btn" onClick={() => onOpen('historia', patient.petId)}><ClipboardList size={14} aria-hidden="true" /> Abrir historial</button>
                {canUpload ? <button type="button" className="petbot-tool-btn" onClick={() => onOpen('laboratorio', patient.petId)}><FileUp size={14} aria-hidden="true" /> Cargar informe</button> : null}
                {canRegister ? <button type="button" className="petbot-tool-btn" onClick={() => onOpen('consultas', patient.petId)}><Stethoscope size={14} aria-hidden="true" /> Registrar consulta</button> : null}
              </div>
            </article>
          );
        })}
        {selected.length ? <small className="muted">El resumen muestra solo registros visibles. No confirma que el expediente esté completo.</small> : null}
      </div>

      {/* Bottom-pinned composer matching Store PetBot visual style */}
      <form
        className="petbot-composer"
        onSubmit={(e) => {
          e.preventDefault();
          void handleAssistantCommand(commandInput);
        }}
      >
        <div className="petbot-composer-meta">
          <span className="petbot-clinical-micro">
            Procesamiento local · sin enviar expedientes a IA externa ni guardar cambios definitivos.
          </span>
        </div>
        {voice.voiceError ? (
          <p role="alert" className="petbot-error-text mb-1">
            {voice.voiceError}
          </p>
        ) : null}
        <div className="petbot-input-row">
          {voice.canDictate ? (
            <button
              type="button"
              className={`petbot-attach-btn ${voice.listening ? 'text-rose-600 dark:text-rose-400' : ''}`}
              disabled={taskBusy}
              aria-label={voice.listening ? 'Detener dictado local' : 'Dictado de voz local'}
              title="Dictado de voz local del navegador (sin enviar audio externo)"
              onClick={voice.toggleListening}
            >
              {voice.listening ? <MicOff size={16} aria-hidden="true" /> : <Mic size={16} aria-hidden="true" />}
            </button>
          ) : null}
          <textarea
            rows={1}
            className="petbot-textarea"
            aria-label="Instrucción local para PetBot clínico"
            placeholder="Pregunta sobre pacientes, trámites o tareas clínicas…"
            value={commandInput}
            disabled={taskBusy}
            onChange={(e) => setCommandInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (commandInput.trim() && !taskBusy) {
                  void handleAssistantCommand(commandInput);
                }
              }
            }}
          />
          <button
            type="submit"
            className="petbot-send-btn"
            disabled={taskBusy || !commandInput.trim()}
            aria-label="Ejecutar instrucción local"
            title="Ejecutar instrucción local"
          >
            <Send size={17} aria-hidden="true" />
          </button>
        </div>
      </form>
    </section>
  );
}
