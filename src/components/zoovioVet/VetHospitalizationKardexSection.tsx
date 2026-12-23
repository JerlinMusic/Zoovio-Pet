import React, { useMemo, useState } from 'react';
import {
  BedDouble,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import { sanitizeDocId } from '../../lib/files';
import {
  buildIdempotencyLockId,
  validateKardexAdministration,
} from '../../lib/zoovioVet';
import type { HospitalizationCase, KardexOrder } from '../../types/zoovioPet';
import type { VetWorkspaceSharedProps } from './vetWorkspaceTypes';

export const VetHospitalizationKardexSection: React.FC<VetWorkspaceSharedProps> = ({
  activeClinic,
  patients,
  activePatient,
  onSelectPatient,
  accessHelpers,
  hospitalizations,
  onSaveVetOp,
  onRecordKardexAdmin,
  onLogTimelineEvent,
  onStatusFeedback,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [selectedCaseId, setSelectedCaseId] = useState(hospitalizations[0]?.id || '');
  const [shiftFilter, setShiftFilter] = useState<'manana' | 'tarde' | 'noche'>('manana');
  const [kardexDate, setKardexDate] = useState(todayIso);

  // Admission state
  const [wardOrCage, setWardOrCage] = useState('Hospitalización Caninos · Jaula C-02');
  const [reason, setReason] = useState('');
  const [workingDiagnosis, setWorkingDiagnosis] = useState('');
  const [fluidTherapy, setFluidTherapy] = useState('Ringer Lactato 2 ml/kg/h');
  const [firstOrderMed, setFirstOrderMed] = useState('');
  const [firstOrderDose, setFirstOrderDose] = useState('');
  const [firstOrderSlots, setFirstOrderSlots] = useState('08:00, 16:00, 23:00');

  // New order inside existing case
  const [newOrdMed, setNewOrdMed] = useState('');
  const [newOrdDose, setNewOrdDose] = useState('');
  const [newOrdSlots, setNewOrdSlots] = useState('08:00, 20:00');

  // Discharge state
  const [dischargeSummary, setDischargeSummary] = useState('');
  const [homeCare, setHomeCare] = useState('');
  const [busySlotKey, setBusySlotKey] = useState('');

  const activeCase = useMemo(
    () => hospitalizations.find((h) => h.id === selectedCaseId) || hospitalizations[0] || null,
    [hospitalizations, selectedCaseId]
  );

  const hospAccess = useMemo(
    () =>
      accessHelpers.canPerform('manage_hospitalization_discharge', activePatient, {
        requiresClinicalWrite: true,
        requiredCategory: 'procedimientos_hospitalizaciones',
      }),
    [accessHelpers, activePatient]
  );

  const kardexAccess = useMemo(
    () =>
      accessHelpers.canPerform('administer_kardex', activePatient, {
        requiresClinicalWrite: true,
        requiredCategory: 'procedimientos_hospitalizaciones',
      }),
    [accessHelpers, activePatient]
  );

  const handleAdmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClinic || !activePatient || !hospAccess.allowed) {
      onStatusFeedback(hospAccess.message);
      return;
    }
    const id = sanitizeDocId('hosp');
    const orders: KardexOrder[] = firstOrderMed.trim()
      ? [
          {
            id: sanitizeDocId('ord'),
            medicationOrCare: firstOrderMed.trim(),
            doseAndRoute: firstOrderDose.trim() || 'IV según orden',
            frequencyLabel: `${firstOrderSlots.split(',').filter((x) => x.trim()).length} tomas/día`,
            scheduledSlots: firstOrderSlots
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            active: true,
          },
        ]
      : [];
    const payload: HospitalizationCase = {
      id,
      clinicId: activeClinic.id,
      clinicOwnerId: activeClinic.ownerId,
      branchId: accessHelpers.activeBranchId || 'main',
      petId: activePatient.petId,
      petName: activePatient.petName,
      species: activePatient.species,
      admissionDate: todayIso,
      admissionTime: new Date().toISOString().slice(11, 16),
      wardOrCage: wardOrCage.trim(),
      reason: reason.trim(),
      workingDiagnosis: workingDiagnosis.trim(),
      fluidTherapyPlan: fluidTherapy.trim(),
      attendingVetName: accessHelpers.activeOperatorName,
      status: 'hospitalizado',
      orders,
      administrations: [],
    };
    await onSaveVetOp({
      id,
      opType: 'hospitalization',
      opDate: todayIso,
      title: `Hosp ${activePatient.petName}: ${payload.wardOrCage}`,
      status: payload.status,
      branchId: payload.branchId,
      petId: activePatient.petId,
      ownerId: activePatient.ownerId,
      payload,
    });
    setSelectedCaseId(id);
    setReason('');
    setWorkingDiagnosis('');
    setFirstOrderMed('');
    setFirstOrderDose('');
    onStatusFeedback(`Ingreso hospitalario creado para ${activePatient.petName}.`);
  };

  const handleAddOrderToCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCase || !hospAccess.allowed || !newOrdMed.trim()) return;
    if (activeCase.status === 'alta_clinica') {
      onStatusFeedback('No se pueden añadir órdenes de Kardex a un paciente ya dado de alta.');
      return;
    }
    const nextOrder: KardexOrder = {
      id: sanitizeDocId('ord'),
      medicationOrCare: newOrdMed.trim(),
      doseAndRoute: newOrdDose.trim() || 'Según protocolo',
      frequencyLabel: `${newOrdSlots.split(',').filter((s) => s.trim()).length} veces/día`,
      scheduledSlots: newOrdSlots
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      active: true,
    };
    const updated: HospitalizationCase = {
      ...activeCase,
      orders: [...activeCase.orders, nextOrder],
    };
    await onSaveVetOp({
      id: activeCase.id,
      opType: 'hospitalization',
      opDate: activeCase.admissionDate,
      title: `Hosp ${activeCase.petName}: ${activeCase.wardOrCage}`,
      status: activeCase.status,
      branchId: activeCase.branchId,
      petId: activeCase.petId,
      payload: updated,
    });
    setNewOrdMed('');
    setNewOrdDose('');
    onStatusFeedback('Orden añadida al Kardex intrahospitalario.');
  };

  const handleAdministerSlot = async (order: KardexOrder, slot: string) => {
    if (!activeCase) return;
    if (!kardexAccess.allowed) {
      onStatusFeedback(kardexAccess.message);
      return;
    }
    const guard = validateKardexAdministration(activeCase, order.id, kardexDate, slot);
    if (!guard.allowed) {
      onStatusFeedback(guard.reason);
      return;
    }
    const slotKey = `${order.id}_${kardexDate}_${slot}`;
    setBusySlotKey(slotKey);
    try {
      if (onRecordKardexAdmin) {
        await onRecordKardexAdmin({
          hospCase: activeCase,
          orderId: order.id,
          doseDate: kardexDate,
          scheduledSlot: slot,
          shift: shiftFilter,
          notes: `Administrado turno ${shiftFilter}`,
        });
      }
    } catch (err) {
      onStatusFeedback(
        err instanceof Error ? err.message : 'No fue posible registrar la administración en Kardex.'
      );
    } finally {
      setBusySlotKey('');
    }
  };

  const handleDischarge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCase || !hospAccess.allowed) return;
    if (activeCase.status === 'alta_clinica') {
      onStatusFeedback('Este caso hospitalario ya tiene alta clínica registrada.');
      return;
    }
    const updated: HospitalizationCase = {
      ...activeCase,
      status: 'alta_clinica',
      dischargeDate: todayIso,
      dischargeSummary: dischargeSummary.trim(),
      homeCareRecommendations: homeCare.trim(),
    };
    const patientOwnerId =
      patients.find((p) => p.petId === activeCase.petId)?.ownerId || activeCase.clinicOwnerId;
    await onSaveVetOp({
      id: activeCase.id,
      opType: 'hospitalization',
      opDate: activeCase.admissionDate,
      title: `Hosp ${activeCase.petName}: Alta clínica`,
      status: 'alta_clinica',
      branchId: activeCase.branchId,
      petId: activeCase.petId,
      ownerId: patientOwnerId,
      immutable: true,
      idempotencyLock: {
        operationType: 'hospitalization_discharge',
        lockKey: buildIdempotencyLockId('hospitalization_discharge', [activeCase.id]),
        targetId: activeCase.id,
      },
      payload: updated,
    });
    if (onLogTimelineEvent) {
      await onLogTimelineEvent(activeCase.petId, {
        category: 'hospitalizacion',
        title: `Epicrisis / Alta hospitalaria (${activeCase.wardOrCage})`,
        date: todayIso,
        clinicName: activeClinic?.name || 'Establecimiento veterinario',
        facilityType: 'clinica',
        professionalName: accessHelpers.activeOperatorName,
        weightKg: '',
        severityOrDose: activeCase.workingDiagnosis,
        nextDueDate: '',
        notes: `Resumen de alta: ${dischargeSummary.trim()}. Cuidados en casa: ${homeCare.trim()}.`,
      });
    }
    setDischargeSummary('');
    setHomeCare('');
    onStatusFeedback(`Alta clínica emitida y sincronizada con Zoovio Health para ${activeCase.petName}.`);
  };

  return (
    <div className="zv-vet-stack">
      <section className="card" aria-labelledby="zvHospTitle">
        <div className="bar">
          <div>
            <h2 id="zvHospTitle">
              <BedDouble size={18} aria-hidden="true" /> Hospitalización y Kardex intrahospitalario
            </h2>
            <p className="muted completeness-meta">
              Control de camas/jaulas, fluidoterapia, turnos, Kardex con bloqueo transaccional anti-doble dosis y epicrisis de alta.
            </p>
          </div>
        </div>

        <div className="zv-vet-patient-context-bar">
          <label className="pp-label zv-vet-inline-select">
            Paciente para nuevo ingreso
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
          {hospitalizations.length > 0 ? (
            <label className="pp-label zv-vet-inline-select">
              Caso hospitalario activo
              <select
                className="pp-select"
                value={activeCase?.id || ''}
                onChange={(e) => setSelectedCaseId(e.target.value)}
              >
                {hospitalizations.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.petName} · {h.wardOrCage} ({h.status})
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>

        {activeCase ? (
          <div className="zv-vet-form-card">
            <div className="bar">
              <div>
                <h3>
                  <ClipboardCheck size={16} aria-hidden="true" /> Kardex · {activeCase.petName} ({activeCase.wardOrCage})
                </h3>
                <small className="muted">
                  Diagnóstico de trabajo: {activeCase.workingDiagnosis || activeCase.reason} · Fluidoterapia: {activeCase.fluidTherapyPlan} · Estado: {activeCase.status}
                </small>
              </div>
              <div className="controls">
                <input
                  type="date"
                  className="pp-input"
                  value={kardexDate}
                  onChange={(e) => setKardexDate(e.target.value)}
                />
                <select
                  className="pp-select"
                  value={shiftFilter}
                  onChange={(e) => setShiftFilter(e.target.value as 'manana' | 'tarde' | 'noche')}
                >
                  <option value="manana">Turno Mañana</option>
                  <option value="tarde">Turno Tarde</option>
                  <option value="noche">Turno Noche</option>
                </select>
              </div>
            </div>

            {activeCase.status === 'alta_clinica' ? (
              <div className="zv-vet-guard-banner" role="status">
                <Lock size={15} aria-hidden="true" />
                <span>
                  Caso cerrado con alta clínica ({activeCase.dischargeDate}). Kardex bloqueado contra nuevas administraciones.
                </span>
              </div>
            ) : null}

            <div className="zv-vet-list">
              {activeCase.orders.length === 0 ? (
                <p className="muted">Sin órdenes terapéuticas cargadas en Kardex.</p>
              ) : (
                activeCase.orders.map((ord) => (
                  <article key={ord.id} className="zv-vet-kardex-row">
                    <div>
                      <strong>
                        {ord.medicationOrCare} · {ord.doseAndRoute}
                      </strong>
                      <small className="muted">{ord.frequencyLabel}</small>
                    </div>
                    <div className="controls">
                      {ord.scheduledSlots.map((slot) => {
                        const given = activeCase.administrations.find(
                          (a) =>
                            a.orderId === ord.id &&
                            a.doseDate === kardexDate &&
                            a.scheduledSlot === slot
                        );
                        const slotKey = `${ord.id}_${kardexDate}_${slot}`;
                        return given ? (
                          <span key={slot} className="zv-vet-slot-done tabular-nums">
                            <CheckCircle2 size={14} aria-hidden="true" /> {slot} · {given.administeredByName}
                          </span>
                        ) : (
                          <button
                            key={slot}
                            type="button"
                            className="pp-btn alt tabular-nums"
                            disabled={
                              activeCase.status === 'alta_clinica' ||
                              !ord.active ||
                              busySlotKey === slotKey
                            }
                            onClick={() => void handleAdministerSlot(ord, slot)}
                          >
                            Aplicar {slot}
                          </button>
                        );
                      })}
                    </div>
                  </article>
                ))
              )}
            </div>

            {activeCase.status !== 'alta_clinica' && hospAccess.allowed ? (
              <div className="vet-two-col">
                <form className="zv-vet-subpanel" onSubmit={handleAddOrderToCase}>
                  <h4>Añadir orden al Kardex</h4>
                  <label className="pp-label">
                    Medicamento o cuidado
                    <input
                      className="pp-input"
                      required
                      value={newOrdMed}
                      onChange={(e) => setNewOrdMed(e.target.value)}
                      placeholder="Ej. Maropitant / Limpieza herida"
                    />
                  </label>
                  <label className="pp-label">
                    Dosis y vía
                    <input
                      className="pp-input"
                      value={newOrdDose}
                      onChange={(e) => setNewOrdDose(e.target.value)}
                      placeholder="1 mg/kg SC"
                    />
                  </label>
                  <label className="pp-label">
                    Horarios (separados por coma)
                    <input
                      className="pp-input"
                      value={newOrdSlots}
                      onChange={(e) => setNewOrdSlots(e.target.value)}
                    />
                  </label>
                  <button type="submit" className="pp-btn alt">
                    <Plus size={14} aria-hidden="true" /> Añadir orden
                  </button>
                </form>

                <form className="zv-vet-subpanel" onSubmit={handleDischarge}>
                  <h4>Epicrisis y alta clínica</h4>
                  <label className="pp-label">
                    Resumen evolutivo y condición al egreso
                    <textarea
                      className="pp-textarea"
                      rows={2}
                      required
                      value={dischargeSummary}
                      onChange={(e) => setDischargeSummary(e.target.value)}
                    />
                  </label>
                  <label className="pp-label">
                    Recomendaciones en casa
                    <textarea
                      className="pp-textarea"
                      rows={2}
                      value={homeCare}
                      onChange={(e) => setHomeCare(e.target.value)}
                    />
                  </label>
                  <button type="submit" className="pp-btn">
                    Emitir alta clínica a Zoovio Health
                  </button>
                </form>
              </div>
            ) : null}
          </div>
        ) : null}

        {hospAccess.allowed && activePatient ? (
          <form className="zv-vet-form-card" onSubmit={handleAdmit}>
            <h3>Nuevo ingreso hospitalario · {activePatient.petName}</h3>
            <div className="wizard-three-col">
              <label className="pp-label">
                Sala / Jaula / Cama
                <input
                  className="pp-input"
                  required
                  value={wardOrCage}
                  onChange={(e) => setWardOrCage(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Motivo de ingreso
                <input
                  className="pp-input"
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Diagnóstico de trabajo
                <input
                  className="pp-input"
                  value={workingDiagnosis}
                  onChange={(e) => setWorkingDiagnosis(e.target.value)}
                />
              </label>
            </div>
            <div className="wizard-three-col">
              <label className="pp-label">
                Plan de fluidoterapia
                <input
                  className="pp-input"
                  value={fluidTherapy}
                  onChange={(e) => setFluidTherapy(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Orden inicial Kardex (opcional)
                <input
                  className="pp-input"
                  value={firstOrderMed}
                  onChange={(e) => setFirstOrderMed(e.target.value)}
                  placeholder="Ej. Ampicilina Sulbactam"
                />
              </label>
              <label className="pp-label">
                Dosis / Horarios
                <div className="controls">
                  <input
                    className="pp-input"
                    value={firstOrderDose}
                    onChange={(e) => setFirstOrderDose(e.target.value)}
                    placeholder="20 mg/kg IV"
                  />
                  <input
                    className="pp-input"
                    value={firstOrderSlots}
                    onChange={(e) => setFirstOrderSlots(e.target.value)}
                  />
                </div>
              </label>
            </div>
            <button type="submit" className="pp-btn">
              <Plus size={15} aria-hidden="true" /> Ingresar paciente a hospitalización
            </button>
          </form>
        ) : (
          <div className="zv-vet-guard-banner" role="alert">
            <ShieldAlert size={16} aria-hidden="true" />
            <span>{hospAccess.message}</span>
          </div>
        )}
      </section>
    </div>
  );
};
