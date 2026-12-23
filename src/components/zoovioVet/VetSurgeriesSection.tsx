import React, { useMemo, useState } from 'react';
import { Activity, CheckCircle2, Lock, Plus, ShieldAlert } from 'lucide-react';
import { sanitizeDocId } from '../../lib/files';
import { CLINICAL_STANDARDS_DVM_REVIEW_NOTICE } from '../../lib/zoovioVet';
import type { SurgicalRecord } from '../../types/zoovioPet';
import type { VetWorkspaceSharedProps } from './vetWorkspaceTypes';

export const VetSurgeriesSection: React.FC<VetWorkspaceSharedProps> = ({
  activeClinic,
  patients,
  activePatient,
  onSelectPatient,
  accessHelpers,
  surgeries,
  onSaveVetOp,
  onLogTimelineEvent,
  onStatusFeedback,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [procedureName, setProcedureName] = useState('');
  const [surgeryDate, setSurgeryDate] = useState(todayIso);
  const [asaClass, setAsaClass] = useState<SurgicalRecord['asaClass']>('II');
  const [anesthetistName, setAnesthetistName] = useState('');
  const [assistantName, setAssistantName] = useState('');
  const [fastingConfirmed, setFastingConfirmed] = useState(true);
  const [preAnestheticLabsReviewed, setPreAnestheticLabsReviewed] = useState(true);
  const [informedConsentSigned, setInformedConsentSigned] = useState(true);
  const [ivAccessReady, setIvAccessReady] = useState(true);
  const [anesthesiaProtocol, setAnesthesiaProtocol] = useState('');
  const [intraOpFindings, setIntraOpFindings] = useState('');
  const [complications, setComplications] = useState('Ninguna');
  const [postOpPainScore, setPostOpPainScore] = useState('1/10 (controlado)');
  const [woundCarePlan, setWoundCarePlan] = useState('Limpieza antiséptica cada 12h + collar isabelino');
  const [homeRecovery, setHomeRecovery] = useState('Reposo relativo 10 días y retiro de puntos en control.');
  const [followUpDate, setFollowUpDate] = useState('');

  const surgAccess = useMemo(
    () =>
      accessHelpers.canPerform('record_surgery', activePatient, {
        requiresClinicalWrite: true,
        requiredCategory: 'procedimientos_hospitalizaciones',
      }),
    [accessHelpers, activePatient]
  );

  const handleSaveSurgery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClinic || !activePatient || !surgAccess.allowed) {
      onStatusFeedback(surgAccess.message);
      return;
    }
    const id = sanitizeDocId('surg');
    const isFinalized = Boolean(intraOpFindings.trim() && anesthesiaProtocol.trim());
    const status: SurgicalRecord['status'] = isFinalized ? 'finalizada' : 'programada';
    const payload: SurgicalRecord = {
      id,
      clinicId: activeClinic.id,
      clinicOwnerId: activeClinic.ownerId,
      branchId: accessHelpers.activeBranchId || 'main',
      petId: activePatient.petId,
      petName: activePatient.petName,
      species: activePatient.species,
      procedureName: procedureName.trim(),
      surgeryDate,
      surgeonName: accessHelpers.activeOperatorName,
      anesthetistName: anesthetistName.trim() || accessHelpers.activeOperatorName,
      assistantName: assistantName.trim(),
      asaClass,
      preOpChecklist: {
        fastingConfirmed,
        preAnestheticLabsReviewed,
        informedConsentSigned,
        ivAccessReady,
      },
      anesthesiaProtocol: anesthesiaProtocol.trim(),
      intraOpFindings: intraOpFindings.trim(),
      complications: complications.trim() || 'Ninguna',
      postOpPainScore: postOpPainScore.trim(),
      woundCarePlan: woundCarePlan.trim(),
      homeRecoveryInstructions: homeRecovery.trim(),
      followUpDate,
      status,
    };

    await onSaveVetOp({
      id,
      opType: 'surgery',
      opDate: surgeryDate,
      title: `Cirugía ${activePatient.petName}: ${payload.procedureName}`,
      status,
      branchId: payload.branchId,
      petId: activePatient.petId,
      ownerId: activePatient.ownerId,
      immutable: status === 'finalizada',
      payload,
    });

    if (status === 'finalizada' && onLogTimelineEvent) {
      await onLogTimelineEvent(activePatient.petId, {
        category: 'cirugia',
        title: `Procedimiento quirúrgico: ${payload.procedureName}`,
        date: surgeryDate,
        clinicName: activeClinic.name,
        facilityType: 'clinica',
        professionalName: payload.surgeonName,
        weightKg: '',
        severityOrDose: `ASA ${asaClass}`,
        nextDueDate: followUpDate,
        notes: `Anestesia: ${payload.anesthesiaProtocol}. Hallazgos: ${payload.intraOpFindings}. Curaciones: ${payload.woundCarePlan}. Recuperación en casa: ${payload.homeRecoveryInstructions}.`,
      });
    }

    setProcedureName('');
    setAnesthesiaProtocol('');
    setIntraOpFindings('');
    onStatusFeedback(`Registro quirúrgico "${payload.procedureName}" guardado (${status}).`);
  };

  return (
    <div className="zv-vet-stack">
      <section className="card" aria-labelledby="zvSurgTitle">
        <div className="bar">
          <div>
            <h2 id="zvSurgTitle">
              <Activity size={18} aria-hidden="true" /> Cirugías, anestesia y cuidado postoperatorio
            </h2>
            <p className="muted completeness-meta">
              Checklist prequirúrgico de seguridad, clasificación ASA, protocolo anestésico, hallazgos intraoperatorios y plan de curaciones en Zoovio Health.
            </p>
          </div>
        </div>

        <div className="zv-vet-patient-context-bar">
          <label className="pp-label zv-vet-inline-select">
            Paciente quirúrgico
            <select
              className="pp-select"
              value={activePatient?.petId || ''}
              onChange={(e) => onSelectPatient(e.target.value)}
            >
              {patients.map((p) => (
                <option key={p.petId} value={p.petId}>
                  {p.petName} ({p.species})
                </option>
              ))}
            </select>
          </label>
        </div>

        {!surgAccess.allowed ? (
          <div className="zv-vet-guard-banner" role="alert">
            <ShieldAlert size={16} aria-hidden="true" />
            <span>{surgAccess.message}</span>
          </div>
        ) : activePatient ? (
          <form className="zv-vet-form-card" onSubmit={handleSaveSurgery}>
            <div className="wizard-three-col">
              <label className="pp-label">
                Procedimiento quirúrgico
                <input
                  className="pp-input"
                  required
                  value={procedureName}
                  onChange={(e) => setProcedureName(e.target.value)}
                  placeholder="Ej. Ovariohisterectomía electiva"
                />
              </label>
              <label className="pp-label">
                Fecha quirúrgica
                <input
                  type="date"
                  className="pp-input"
                  value={surgeryDate}
                  onChange={(e) => setSurgeryDate(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Clasificación ASA
                <select
                  className="pp-select"
                  value={asaClass}
                  onChange={(e) => setAsaClass(e.target.value as SurgicalRecord['asaClass'])}
                >
                  <option value="I">ASA I · Paciente sano</option>
                  <option value="II">ASA II · Enfermedad sistémica leve</option>
                  <option value="III">ASA III · Enfermedad sistémica grave</option>
                  <option value="IV">ASA IV · Riesgo vital constante</option>
                  <option value="V">ASA V · Moribundo / salvamento</option>
                </select>
              </label>
            </div>

            <div className="zv-vet-subpanel">
              <h4>Checklist prequirúrgico obligatorio</h4>
              <div className="zv-vet-check-grid">
                <label className="zv-vet-check-inline">
                  <input
                    type="checkbox"
                    checked={fastingConfirmed}
                    onChange={(e) => setFastingConfirmed(e.target.checked)}
                  />
                  <span>Ayuno verificado</span>
                </label>
                <label className="zv-vet-check-inline">
                  <input
                    type="checkbox"
                    checked={preAnestheticLabsReviewed}
                    onChange={(e) => setPreAnestheticLabsReviewed(e.target.checked)}
                  />
                  <span>Paraclínicos preanestésicos revisados</span>
                </label>
                <label className="zv-vet-check-inline">
                  <input
                    type="checkbox"
                    checked={informedConsentSigned}
                    onChange={(e) => setInformedConsentSigned(e.target.checked)}
                  />
                  <span>Consentimiento quirúrgico/anestésico firmado</span>
                </label>
                <label className="zv-vet-check-inline">
                  <input
                    type="checkbox"
                    checked={ivAccessReady}
                    onChange={(e) => setIvAccessReady(e.target.checked)}
                  />
                  <span>Acceso venoso y monitoreo listos</span>
                </label>
              </div>
            </div>

            <div className="wizard-two-col">
              <label className="pp-label">
                Anestesiólogo
                <input
                  className="pp-input"
                  value={anesthetistName}
                  onChange={(e) => setAnesthetistName(e.target.value)}
                  placeholder="Nombre del profesional"
                />
              </label>
              <label className="pp-label">
                Auxiliar quirúrgico
                <input
                  className="pp-input"
                  value={assistantName}
                  onChange={(e) => setAssistantName(e.target.value)}
                  placeholder="Instrumentador / auxiliar"
                />
              </label>
            </div>

            <div className="wizard-two-col">
              <label className="pp-label">
                Protocolo anestésico (premedicación, inducción, mantenimiento)
                <textarea
                  className="pp-textarea"
                  rows={2}
                  value={anesthesiaProtocol}
                  onChange={(e) => setAnesthesiaProtocol(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Hallazgos intraoperatorios y técnica
                <textarea
                  className="pp-textarea"
                  rows={2}
                  value={intraOpFindings}
                  onChange={(e) => setIntraOpFindings(e.target.value)}
                />
              </label>
            </div>

            <div className="wizard-three-col">
              <label className="pp-label">
                Complicaciones
                <input
                  className="pp-input"
                  value={complications}
                  onChange={(e) => setComplications(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Escala de dolor post-op
                <input
                  className="pp-input"
                  value={postOpPainScore}
                  onChange={(e) => setPostOpPainScore(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Control / retiro de puntos
                <input
                  type="date"
                  className="pp-input"
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                />
              </label>
            </div>

            <div className="wizard-two-col">
              <label className="pp-label">
                Plan de curación de herida
                <input
                  className="pp-input"
                  value={woundCarePlan}
                  onChange={(e) => setWoundCarePlan(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Indicaciones de recuperación en casa
                <input
                  className="pp-input"
                  value={homeRecovery}
                  onChange={(e) => setHomeRecovery(e.target.value)}
                />
              </label>
            </div>

            <button type="submit" className="pp-btn">
              <Plus size={15} aria-hidden="true" /> Guardar protocolo quirúrgico
            </button>
          </form>
        ) : null}

        <div className="zv-vet-list">
          {surgeries.length === 0 ? (
            <p className="muted">No hay procedimientos quirúrgicos registrados.</p>
          ) : (
            surgeries.map((s) => (
              <article key={s.id} className="row">
                <div>
                  <strong>
                    {s.petName} · {s.procedureName} (ASA {s.asaClass})
                  </strong>
                  <small className="muted tabular-nums">
                    {s.surgeryDate} · Cirujano: {s.surgeonName} · Estado: {s.status} · Complicaciones: {s.complications}
                  </small>
                </div>
                <div className="controls">
                  {s.status === 'finalizada' ? (
                    <span className="zv-vet-lock-badge" title="Protocolo quirúrgico finalizado e inmutable">
                      <Lock size={13} aria-hidden="true" /> Sellada
                    </span>
                  ) : (
                    <CheckCircle2 size={16} aria-hidden="true" />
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
    </div>
  );
};
