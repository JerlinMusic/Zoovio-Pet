import { DocumentPreviewAction } from '../DocumentPreviewAction';
import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileEdit,
  Lock,
  Pill,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import {
  buildVeterinaryRxPdfBlob,
  checkMedicationAllergyConflicts,
  CLINICAL_STANDARDS_DVM_REVIEW_NOTICE,
} from '../../lib/zoovioVet';
import { defaultDailyTimesForFrequency } from '../../lib/careHub';
import { buildHomeAdherenceSummary } from '../../lib/treatmentTracking';
import { TreatmentsRemindersSection } from '../TreatmentsRemindersSection';
import type { MedicationPlan } from '../../types/zoovioPet';
import type { VetWorkspaceSharedProps } from './vetWorkspaceTypes';

export const VetPrescriptionsSection: React.FC<VetWorkspaceSharedProps> = ({
  clinics,
  activeClinic,
  branches,
  patients,
  activePatient,
  onSelectPatient,
  accessHelpers,
  medicationPlans,
  doseLogs,
  ownerAdherenceLogs,
  onCreateMedicationPlan,
  onRectifyMedicationPlan,
  onUpdateMedicationPlanStatus,
  onToggleDoseTaken,
  onStatusFeedback,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [medicationName, setMedicationName] = useState('');
  const [activeIngredient, setActiveIngredient] = useState('');
  const [presentation, setPresentation] = useState('Tabletas');
  const [concentration, setConcentration] = useState('');
  const [route, setRoute] = useState('Oral');
  const [dosage, setDosage] = useState('');
  const [timesPerDay, setTimesPerDay] = useState(2);
  const [startDate, setStartDate] = useState(todayIso);
  const [durationDays, setDurationDays] = useState(7);
  const [instructions, setInstructions] = useState('');
  const [saving, setSaving] = useState(false);

  // Rectification state (preserves old signed Rx as pausado and creates new Rx with rectifiesPlanId)
  const [rectifyTarget, setRectifyTarget] = useState<MedicationPlan | null>(null);
  const [rectifyMedName, setRectifyMedName] = useState('');
  const [rectifyDosage, setRectifyDosage] = useState('');
  const [rectifyTimesPerDay, setRectifyTimesPerDay] = useState(2);
  const [rectifyDurationDays, setRectifyDurationDays] = useState(7);
  const [rectifyReason, setRectifyReason] = useState('');
  const [rectifying, setRectifying] = useState(false);

  const rxAccess = useMemo(
    () =>
      accessHelpers.canPerform('prescribe_medication', activePatient, {
        requiresClinicalWrite: true,
        requiredCategory: 'tratamientos_medicamentos',
      }),
    [accessHelpers, activePatient]
  );

  const allergyAlerts = useMemo(
    () =>
      checkMedicationAllergyConflicts(
        medicationName,
        activeIngredient,
        activePatient?.allergies || []
      ),
    [medicationName, activeIngredient, activePatient?.allergies]
  );

  const activePetPlans = useMemo(
    () =>
      activePatient
        ? medicationPlans.filter((p) => p.petId === activePatient.petId)
        : medicationPlans,
    [medicationPlans, activePatient]
  );

  const activePetPlanIds = useMemo(
    () => new Set(activePetPlans.map((p) => p.id)),
    [activePetPlans]
  );

  const buildPrescriptionPdf = (plan: MedicationPlan) => {
    const branch = branches.find((b) => b.id === accessHelpers.activeBranchId);
    return buildVeterinaryRxPdfBlob({
      clinicName: activeClinic?.name || 'Establecimiento veterinario',
      branchName: branch?.name,
      clinicAddress: branch?.address || activeClinic?.address,
      clinicPhone: branch?.phone || activeClinic?.phone,
      prescribedBy: plan.prescribedBy || accessHelpers.activeOperatorName,
      petName: plan.petName,
      petSpecies: activePatient?.species || 'Mascota',
      petBreed: activePatient?.breed,
      weightKg: activePatient?.weightKg,
      zoovioId: activePatient?.zoovioId,
      ownerName: activePatient?.ownerName || 'Propietario titular',
      medicationName: plan.medicationName,
      activeIngredient: plan.medicationMeta?.activeIngredient,
      presentation: plan.medicationMeta?.presentation,
      concentration: plan.medicationMeta?.concentration,
      route: plan.medicationMeta?.route,
      dosage: plan.dosage,
      timesPerDay: plan.timesPerDay,
      dailyTimes: plan.dailyTimes,
      startDate: plan.startDate,
      durationDays: plan.durationDays,
      instructions: plan.instructions,
      allergiesWarning: activePatient?.allergies,
    });
  };

  const handleDownloadRx = (plan: MedicationPlan) => {
    const { blob, filename } = buildPrescriptionPdf(plan);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onStatusFeedback(`Fórmula médica PDF descargada (${filename}).`);
  };

  const handlePrescribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePatient || !onCreateMedicationPlan) return;
    if (!rxAccess.allowed) {
      onStatusFeedback(rxAccess.message);
      return;
    }
    if (!medicationName.trim() || !dosage.trim()) {
      onStatusFeedback('Completa el nombre del medicamento y la dosis.');
      return;
    }
    setSaving(true);
    try {
      await onCreateMedicationPlan({
        petId: activePatient.petId,
        petName: activePatient.petName,
        ownerId: activePatient.ownerId,
        clinicOwnerId: activeClinic?.ownerId,
        clinicId: activeClinic?.id,
        branchId: accessHelpers.activeBranchId || undefined,
        medicationName: medicationName.trim(),
        dosage: dosage.trim(),
        timesPerDay,
        dailyTimes: defaultDailyTimesForFrequency(timesPerDay),
        startDate,
        durationDays,
        instructions: instructions.trim() || 'Administrar según pauta médica.',
        prescribedBy: accessHelpers.activeOperatorName,
        medicationMeta: {
          activeIngredient: activeIngredient.trim() || undefined,
          presentation: presentation.trim() || undefined,
          concentration: concentration.trim() || undefined,
          route: route.trim() || undefined,
        },
      });
      setMedicationName('');
      setActiveIngredient('');
      setConcentration('');
      setDosage('');
      setInstructions('');
      onStatusFeedback(`Fórmula médica emitida para ${activePatient.petName} y sincronizada con Zoovio Pet.`);
    } catch (err) {
      onStatusFeedback(
        err instanceof Error ? err.message : 'No fue posible emitir la fórmula médica.'
      );
    } finally {
      setSaving(false);
    }
  };

  const openRectify = (plan: MedicationPlan) => {
    setRectifyTarget(plan);
    setRectifyMedName(plan.medicationName);
    setRectifyDosage(plan.dosage);
    setRectifyTimesPerDay(plan.timesPerDay);
    setRectifyDurationDays(plan.durationDays);
    setRectifyReason('');
  };

  const handleSubmitRectification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rectifyTarget || !onRectifyMedicationPlan || !rxAccess.allowed) return;
    if (!rectifyMedName.trim() || !rectifyDosage.trim() || !rectifyReason.trim()) {
      onStatusFeedback('Completa el medicamento, dosis y motivo clínico de rectificación.');
      return;
    }
    setRectifying(true);
    try {
      await onRectifyMedicationPlan(rectifyTarget, {
        medicationName: rectifyMedName.trim(),
        dosage: rectifyDosage.trim(),
        timesPerDay: rectifyTimesPerDay,
        dailyTimes: defaultDailyTimesForFrequency(rectifyTimesPerDay),
        startDate: todayIso,
        durationDays: rectifyDurationDays,
        instructions: `[Rectificación de Rx ${rectifyTarget.id}: ${rectifyReason.trim()}] ${rectifyTarget.instructions}`,
        prescribedBy: accessHelpers.activeOperatorName,
        medicationMeta: rectifyTarget.medicationMeta,
      });
      setRectifyTarget(null);
      setRectifyReason('');
    } finally {
      setRectifying(false);
    }
  };

  const clinicalLogsForPet = useMemo(
    () => doseLogs.filter((d) => activePetPlanIds.has(d.planId)),
    [doseLogs, activePetPlanIds]
  );
  const ownerLogsForPet = useMemo(
    () => ownerAdherenceLogs.filter((l) => activePetPlanIds.has(l.planId)),
    [ownerAdherenceLogs, activePetPlanIds]
  );
  const homeAdherenceSummary = useMemo(
    () => buildHomeAdherenceSummary(activePetPlans, ownerLogsForPet),
    [activePetPlans, ownerLogsForPet]
  );

  return (
    <div className="zv-vet-stack">
      <section className="card" aria-labelledby="zvRxTitle">
        <div className="bar">
          <div>
            <h2 id="zvRxTitle">
              <Pill size={18} aria-hidden="true" /> Prescripciones veterinarias y adherencia comparada
            </h2>
            <p className="muted completeness-meta">
              Emisión clínica con verificación cruzada de alergias, fórmula médica PDF e inmutabilidad médico-legal (las modificaciones se realizan por rectificación trazable, nunca sobreescribiendo la fórmula original).
            </p>
          </div>
        </div>

        <div className="zv-vet-patient-context-bar">
          <label className="pp-label zv-vet-inline-select">
            Paciente para prescripción
            <select
              className="pp-select"
              value={activePatient?.petId || ''}
              onChange={(e) => onSelectPatient(e.target.value)}
            >
              {patients.length === 0 ? <option value="">Sin pacientes</option> : null}
              {patients.map((p) => (
                <option key={p.petId} value={p.petId}>
                  {p.petName} ({p.species}) · {p.weightKg ? `${p.weightKg} kg` : 'Sin peso'}
                </option>
              ))}
            </select>
          </label>
          {activePatient?.allergies && activePatient.allergies.length > 0 ? (
            <div className="zv-vet-allergy-alert" role="status">
              <AlertTriangle size={15} aria-hidden="true" />
              <span>
                <strong>Alergias registradas:</strong> {activePatient.allergies.join(', ')}
              </span>
            </div>
          ) : null}
        </div>

        {!rxAccess.allowed ? (
          <div className="zv-vet-guard-banner" role="alert">
            <ShieldAlert size={16} aria-hidden="true" />
            <span>{rxAccess.message}</span>
          </div>
        ) : activePatient ? (
          <form className="zv-vet-form-card" onSubmit={handlePrescribe}>
            <h3>Nueva fórmula médica · {activePatient.petName}</h3>
            <div className="wizard-three-col">
              <label className="pp-label">
                Medicamento comercial o genérico
                <input
                  className="pp-input"
                  required
                  value={medicationName}
                  onChange={(e) => setMedicationName(e.target.value)}
                  placeholder="Ej. Amoxicilina + Ácido clavulánico"
                />
              </label>
              <label className="pp-label">
                Principio activo
                <input
                  className="pp-input"
                  value={activeIngredient}
                  onChange={(e) => setActiveIngredient(e.target.value)}
                  placeholder="Ej. Amoxicilina"
                />
              </label>
              <label className="pp-label">
                Presentación
                <input
                  className="pp-input"
                  value={presentation}
                  onChange={(e) => setPresentation(e.target.value)}
                />
              </label>
            </div>

            {allergyAlerts.length > 0 ? (
              <div className="zv-vet-allergy-alert" role="alert">
                <AlertTriangle size={17} aria-hidden="true" />
                <div>
                  <strong>Alerta farmacológica por alergia registrada:</strong>
                  <ul className="zv-vet-compact-list">
                    {allergyAlerts.map((a, idx) => (
                      <li key={idx}>{a.reason}</li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : null}

            <div className="wizard-three-col">
              <label className="pp-label">
                Concentración
                <input
                  className="pp-input"
                  value={concentration}
                  onChange={(e) => setConcentration(e.target.value)}
                  placeholder="Ej. 250 mg"
                />
              </label>
              <label className="pp-label">
                Vía de administración
                <select
                  className="pp-select"
                  value={route}
                  onChange={(e) => setRoute(e.target.value)}
                >
                  <option value="Oral">Oral</option>
                  <option value="Tópica">Tópica</option>
                  <option value="Oftálmica">Oftálmica</option>
                  <option value="Ótica">Ótica</option>
                  <option value="Subcutánea">Subcutánea</option>
                  <option value="Intramuscular">Intramuscular</option>
                </select>
              </label>
              <label className="pp-label">
                Dosis indicada
                <input
                  className="pp-input"
                  required
                  value={dosage}
                  onChange={(e) => setDosage(e.target.value)}
                  placeholder="Ej. 1 tableta (12.5 mg/kg)"
                />
              </label>
            </div>

            <div className="wizard-three-col">
              <label className="pp-label">
                Frecuencia (tomas/día)
                <select
                  className="pp-select"
                  value={timesPerDay}
                  onChange={(e) => setTimesPerDay(Number(e.target.value))}
                >
                  <option value={1}>Cada 24h (1/día)</option>
                  <option value={2}>Cada 12h (2/día)</option>
                  <option value={3}>Cada 8h (3/día)</option>
                  <option value={4}>Cada 6h (4/día)</option>
                </select>
              </label>
              <label className="pp-label">
                Fecha inicio
                <input
                  type="date"
                  className="pp-input"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Duración (días)
                <input
                  type="number"
                  min={1}
                  max={180}
                  className="pp-input"
                  value={durationDays}
                  onChange={(e) => setDurationDays(Number(e.target.value))}
                />
              </label>
            </div>

            <label className="pp-label">
              Indicaciones clínicas para el propietario
              <textarea
                className="pp-textarea"
                rows={2}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Administrar después de alimentos y completar ciclo..."
              />
            </label>

            <div className="controls">
              <button type="submit" className="pp-btn" disabled={saving}>
                <Plus size={15} aria-hidden="true" /> Emitir fórmula médica
              </button>
            </div>
          </form>
        ) : null}

        {rectifyTarget ? (
          <form className="zv-vet-inline-drawer" onSubmit={handleSubmitRectification}>
            <h3>Rectificar fórmula médica ({rectifyTarget.medicationName})</h3>
            <p className="muted completeness-meta">
              La prescripción original ({rectifyTarget.id}) pasará a estado pausado sin alterar su contenido firmado, y se emitirá una nueva fórmula con vínculo `rectifiesPlanId`.
            </p>
            <div className="wizard-two-col">
              <label className="pp-label">
                Nuevo medicamento / ajuste *
                <input
                  className="pp-input"
                  required
                  value={rectifyMedName}
                  onChange={(e) => setRectifyMedName(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Nueva dosis indicada *
                <input
                  className="pp-input"
                  required
                  value={rectifyDosage}
                  onChange={(e) => setRectifyDosage(e.target.value)}
                />
              </label>
            </div>
            <div className="wizard-three-col">
              <label className="pp-label">
                Frecuencia (tomas/día)
                <select
                  className="pp-select"
                  value={rectifyTimesPerDay}
                  onChange={(e) => setRectifyTimesPerDay(Number(e.target.value))}
                >
                  <option value={1}>Cada 24h (1/día)</option>
                  <option value={2}>Cada 12h (2/día)</option>
                  <option value={3}>Cada 8h (3/día)</option>
                  <option value={4}>Cada 6h (4/día)</option>
                </select>
              </label>
              <label className="pp-label">
                Duración (días)
                <input
                  type="number"
                  min={1}
                  max={180}
                  className="pp-input"
                  value={rectifyDurationDays}
                  onChange={(e) => setRectifyDurationDays(Number(e.target.value))}
                />
              </label>
              <label className="pp-label">
                Motivo clínico de rectificación *
                <input
                  className="pp-input"
                  required
                  value={rectifyReason}
                  onChange={(e) => setRectifyReason(e.target.value)}
                  placeholder="Ej. Ajuste por peso actual / intolerancia GI"
                />
              </label>
            </div>
            <div className="controls">
              <button type="submit" className="pp-btn" disabled={rectifying}>
                Emitir rectificación trazable
              </button>
              <button
                type="button"
                className="pp-btn alt"
                onClick={() => setRectifyTarget(null)}
              >
                Cancelar
              </button>
            </div>
          </form>
        ) : null}

        <div className="zv-vet-list">
          {activePetPlans.length === 0 ? (
            <p className="muted">No hay prescripciones activas para este paciente.</p>
          ) : (
            activePetPlans.map((plan) => (
              <article key={plan.id} className="row">
                <div>
                  <strong>
                    {plan.medicationName} · {plan.dosage}
                  </strong>
                  <small className="muted tabular-nums">
                    {plan.timesPerDay}/día ({plan.dailyTimes.join(', ')}) · {plan.durationDays} días desde {plan.startDate} · Estado: {plan.status}
                    {plan.rectifiesPlanId ? ` · Rectifica a Rx: ${plan.rectifiesPlanId}` : ''}
                  </small>
                </div>
                <div className="controls">
                  <span className="zv-vet-lock-badge" title="Fórmula firmada inmutable (solo cambio de estado o rectificación)">
                    <Lock size={13} aria-hidden="true" /> Inmutable
                  </span>
                  {rxAccess.allowed && onRectifyMedicationPlan && plan.status === 'activo' ? (
                    <button
                      type="button"
                      className="pp-btn alt"
                      onClick={() => openRectify(plan)}
                    >
                      <FileEdit size={14} aria-hidden="true" /> Rectificar fórmula
                    </button>
                  ) : null}
                  <DocumentPreviewAction label="Ver fórmula PDF" title={plan.medicationName}
                    source={{ createPdf: () => buildPrescriptionPdf(plan), fileName: plan.medicationName, scope: JSON.stringify([plan.id, activePatient?.petId]) }} />
                  <button
                    type="button"
                    className="pp-btn alt"
                    onClick={() => handleDownloadRx(plan)}
                  >
                    <Download size={14} aria-hidden="true" /> Descargar Rx PDF
                  </button>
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
        <TreatmentsRemindersSection
          activePetId={activePatient.petId}
          activePetName={activePatient.petName}
          events={[]}
          medicationPlans={activePetPlans}
          doseLogs={clinicalLogsForPet}
          ownerAdherenceLogs={ownerLogsForPet}
          clinics={clinics}
          canEdit={rxAccess.allowed}
          showPushSection={false}
          showCalendarSection={false}
          onUpdateMedicationPlanStatus={onUpdateMedicationPlanStatus}
          onToggleDoseTaken={onToggleDoseTaken}
        />
      ) : null}

      <section className="card" aria-labelledby="zvAdherenceCompareTitle">
        <h3 id="zvAdherenceCompareTitle">
          <CheckCircle2 size={17} aria-hidden="true" /> Comparativa: prescripción clínica vs. adherencia reportada en casa
        </h3>
        <p className="muted completeness-meta">
          Los reportes diarios y novedades del propietario en Zoovio Pet se muestran en modo de lectura informativa y no alteran la prescripción médica firmada.
        </p>

        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 my-3 border-y border-slate-200/80 dark:border-slate-800">
          <div>
            <dt className="text-[11px] text-slate-500 dark:text-slate-400">Adherencia en casa</dt>
            <dd className="text-lg font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
              {homeAdherenceSummary.compliancePct !== null ? `${homeAdherenceSummary.compliancePct}%` : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-slate-500 dark:text-slate-400">Tomas confirmadas</dt>
            <dd className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {homeAdherenceSummary.reportedTaken}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-slate-500 dark:text-slate-400">Tomas omitidas</dt>
            <dd className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {homeAdherenceSummary.reportedOmitted}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-slate-500 dark:text-slate-400">Novedades con alerta</dt>
            <dd className={`text-lg font-semibold tabular-nums ${homeAdherenceSummary.alertNotesCount > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-slate-900 dark:text-slate-100'}`}>
              {homeAdherenceSummary.alertNotesCount} / {homeAdherenceSummary.notesCount}
            </dd>
          </div>
        </dl>

        {homeAdherenceSummary.recentNotes.length > 0 ? (
          <div className="mb-4 space-y-1.5">
            <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Novedades recientes reportadas por el propietario
            </h4>
            <ul className="divide-y divide-slate-200/70 dark:divide-slate-800 border-y border-slate-200/70 dark:border-slate-800 text-xs">
              {homeAdherenceSummary.recentNotes.slice(0, 6).map((note) => (
                <li key={note.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-slate-700 dark:text-slate-200">
                    <strong className="font-medium">{note.medicationName}</strong>{' '}
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                      ({note.doseDate} {note.scheduledTime})
                    </span>
                    : {note.note}
                  </span>
                  {note.isAlert ? (
                    <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-300 whitespace-nowrap shrink-0">
                      <AlertTriangle size={12} aria-hidden="true" />
                      Revisar novedad
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="vet-two-col">
          <div className="zv-vet-subpanel">
            <h4>Registros clínicos de dosis ({clinicalLogsForPet.length})</h4>
            {clinicalLogsForPet.length === 0 ? (
              <p className="muted">Sin registros clínicos directos en esta vista.</p>
            ) : (
              <ul className="zv-vet-compact-list">
                {clinicalLogsForPet.slice(0, 8).map((l) => (
                  <li key={l.id} className="tabular-nums">
                    {l.doseDate} {l.scheduledTime} · {l.taken ? 'Administrada' : 'Pendiente'}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="zv-vet-subpanel">
            <h4>Aportes reportados por propietario ({ownerLogsForPet.length})</h4>
            {ownerLogsForPet.length === 0 ? (
              <p className="muted">El tutor aún no reporta tomas en casa.</p>
            ) : (
              <ul className="zv-vet-compact-list">
                {ownerLogsForPet.slice(0, 8).map((l) => (
                  <li key={l.id} className="tabular-nums">
                    {l.doseDate} {l.scheduledTime} ·{' '}
                    {l.adherenceStatus === 'omitida'
                      ? 'Omitida por tutor'
                      : l.takenByOwnerReport
                      ? 'Reportada como tomada'
                      : 'Pendiente'}
                    {l.notes ? ` (${l.notes})` : ''}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};

