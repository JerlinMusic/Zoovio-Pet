import { AGENDA_BLOCK_TYPE_LABELS, AgendaBlockStatusBadge, AppointmentStatusBadge } from '../AppointmentStatusBadge';
import { clinicAgendaDate, clinicAgendaWeek } from '../../lib/clinicAgendaDate';
import { resolveClinicAgendaDirectory } from '../../lib/clinicAgendaDirectory';
import { formatClinicalDate } from '../../lib/zoovioDesign';
import React, { useDeferredValue, useMemo, useRef, useState } from 'react';
import { CalendarCheck2, CalendarDays, CalendarOff, Clock, Plus, ShieldAlert } from 'lucide-react';
import { sanitizeDocId } from '../../lib/files';
import { detectScheduleConflict } from '../../lib/zoovioVet';
import type { AgendaWaitlistEntry, Appointment, ScheduleBlockEntry } from '../../types/zoovioPet';
import type { VetWorkspaceSharedProps } from './vetWorkspaceTypes';
import { SmartSchedulePanel } from './SmartSchedulePanel';
import './clinic-agenda-polish.css';

const EMPTY_MEMBERSHIPS: NonNullable<VetWorkspaceSharedProps['clinicMemberships']> = [];

type AgendaViewMode = 'dia' | 'semana' | 'mes';

const AGENDA_STATUS_ORDER = ['solicitada', 'confirmada', 'reprogramada', 'completada', 'cancelada'] as const satisfies readonly Appointment['status'][];

export const VetScheduleSection: React.FC<VetWorkspaceSharedProps> = ({
  appointments,
  clinicServices,
  scheduleBlocks,
  waitlistEntries,
  branches,
  staffMembers,
  clinicMemberships = EMPTY_MEMBERSHIPS,
  activeClinic,
  patients,
  accessHelpers,
  onConfirmAppointment,
  onRescheduleAppointment,
  onCancelAppointment,
  onCompleteAppointment,
  onSaveVetOp,
  onDeleteVetOp,
  openClinicalLogDialog,
  onSelectPatient,
  onNavigateSection,
  onStatusFeedback,
}) => {
  const directory = useMemo(() => resolveClinicAgendaDirectory({
    clinic: activeClinic, branches, staff: staffMembers, memberships: clinicMemberships,
    allowedBranchIds: accessHelpers.allowedBranchIds,
  }), [activeClinic, branches, staffMembers, clinicMemberships, accessHelpers.allowedBranchIds]);
  const currentBranchId = accessHelpers.activeBranchId ? directory.normalizeBranch(accessHelpers.activeBranchId) : '';
  const initialTimezone = directory.branches.find(branch => branch.id === currentBranchId)?.timezone;
  const [viewMode, setViewMode] = useState<AgendaViewMode>('semana');
  const [anchorDate, setAnchorDate] = useState(() => clinicAgendaDate(initialTimezone));
  const [selectedBranch, setFilterBranchId] = useState(accessHelpers.activeBranchId || '');
  const [selectedVet, setFilterVetId] = useState('');
  const normalizedSelection = selectedBranch ? directory.normalizeBranch(selectedBranch) : '';
  const filterBranchId = directory.branches.some(branch => branch.id === normalizedSelection) ? normalizedSelection : '';
  const agendaProfessionals = useMemo(() => directory.professionals.filter(professional =>
    !filterBranchId || !professional.branchIds.length || professional.branchIds.includes(filterBranchId)
  ), [directory, filterBranchId]);
  const filterProfessional = agendaProfessionals.find(professional => professional.id === selectedVet);
  const filterVetId = filterProfessional?.id || '';
  const [filterSpecialty, setFilterSpecialty] = useState('');
  const deferredSpecialty = useDeferredValue(filterSpecialty);
  const [updatingId, setUpdatingId] = useState('');
  const filtersSummaryRef = useRef<HTMLElement>(null);
  const activeFilterCount = [filterBranchId, filterVetId, filterSpecialty.trim()].filter(Boolean).length;
  const emptyPeriodLabel = viewMode === 'dia' ? 'esta fecha' : viewMode === 'semana' ? 'esta semana' : 'este mes';

  const clearFilters = () => {
    filtersSummaryRef.current?.focus({ preventScroll: true });
    setFilterBranchId('');
    setFilterVetId('');
    setFilterSpecialty('');
  };

  // Reschedule state
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [rescheduleNote, setRescheduleNote] = useState('');
  const savingReschedule = useRef(false);
  const [conflictAlert, setConflictAlert] = useState('');

  // Block form
  const [showBlockForm, setShowBlockForm] = useState(false);
  const [blkDate, setBlkDate] = useState(() => clinicAgendaDate(initialTimezone));
  const [blkStart, setBlkStart] = useState('12:00');
  const [blkEnd, setBlkEnd] = useState('13:00');
  const [blkType, setBlkType] = useState<ScheduleBlockEntry['blockType']>('bloqueo');
  const [blkReason, setBlkReason] = useState('Bloqueo operativo / almuerzo');
  const [blkProfId, setBlkProfId] = useState('');

  // Waitlist form
  const [showWaitForm, setShowWaitForm] = useState(false);
  const [wlPetId, setWlPetId] = useState(patients[0]?.petId || '');
  const [wlDate, setWlDate] = useState(() => clinicAgendaDate(initialTimezone));
  const [wlTime, setWlTime] = useState('10:00');
  const [wlSpecialty, setWlSpecialty] = useState('Consulta general');
  const [wlPriority, setWlPriority] = useState<'normal' | 'prioritaria'>('normal');
  const [wlNotes, setWlNotes] = useState('');

  const activeTimezone =
    directory.branches.find((b) => b.id === (filterBranchId || currentBranchId))?.timezone ||
    'America/Bogota (UTC-5)';

  const filteredAppointments = useMemo(() => {
    const week = viewMode === 'semana' ? clinicAgendaWeek(anchorDate) : null;
    const specQuery = deferredSpecialty.trim().toLowerCase();
    return appointments
      .filter((a) => {
        if (!activeClinic || a.clinicId !== activeClinic.id || a.clinicOwnerId !== activeClinic.ownerId) return false;
        const branchId = directory.normalizeBranch(a.branchId);
        if (directory.allowedBranchIds.size && !directory.allowedBranchIds.has(branchId)) return false;
        if (filterBranchId && branchId !== filterBranchId) return false;
        if (filterProfessional && !filterProfessional.ids.includes(a.assignedProfessionalId || '')) return false;
        if (specQuery && a.specialty && !a.specialty.toLowerCase().includes(specQuery)) {
          return false;
        }
        if (viewMode === 'dia') {
          return a.requestedDate === anchorDate;
        }
        if (viewMode === 'semana') {
          return week !== null && a.requestedDate >= week.start && a.requestedDate <= week.end;
        }
        if (viewMode === 'mes') {
          return a.requestedDate.slice(0, 7) === anchorDate.slice(0, 7);
        }
        return true;
      })
      .sort((a, b) =>
        `${a.requestedDate} ${a.requestedTime}`.localeCompare(`${b.requestedDate} ${b.requestedTime}`)
      );
  }, [appointments, anchorDate, viewMode, filterBranchId, filterProfessional, deferredSpecialty, activeClinic, directory]);

  const statusCounts = useMemo(() => {
    const counts = new Map<Appointment['status'], number>();
    for (const appointment of filteredAppointments) {
      counts.set(appointment.status, (counts.get(appointment.status) ?? 0) + 1);
    }
    return counts;
  }, [filteredAppointments]);

  const canManageSchedule = accessHelpers.canPerform('manage_schedule', null);

  const handleSaveBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageSchedule.allowed || !activeClinic) {
      onStatusFeedback(canManageSchedule.message);
      return;
    }
    const id = sanitizeDocId('blk');
    const prof = staffMembers.find((s) => s.id === blkProfId);
    const payload: ScheduleBlockEntry = {
      id,
      clinicId: activeClinic.id,
      clinicOwnerId: activeClinic.ownerId,
      branchId: filterBranchId || accessHelpers.activeBranchId || 'main',
      professionalId: prof?.id || '',
      professionalName: prof?.fullName || 'Toda la sede',
      date: blkDate,
      startTime: blkStart,
      endTime: blkEnd,
      reason: blkReason.trim().slice(0, 120),
      blockType: blkType,
    };
    await onSaveVetOp({
      id,
      opType: 'schedule_block',
      opDate: blkDate,
      title: `Bloqueo ${blkStart}-${blkEnd} (${payload.professionalName})`,
      status: blkType,
      branchId: payload.branchId,
      payload,
    });
    setShowBlockForm(false);
    onStatusFeedback(`Bloqueo guardado para ${blkDate} (${blkStart}–${blkEnd}).`);
  };

  const handleAddWaitlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageSchedule.allowed || !activeClinic) {
      onStatusFeedback(canManageSchedule.message);
      return;
    }
    const patient = patients.find((p) => p.petId === wlPetId) || patients[0];
    if (!patient) return;
    const id = sanitizeDocId('wl');
    const nowIso = new Date().toISOString();
    const payload: AgendaWaitlistEntry = {
      id,
      clinicId: activeClinic.id,
      clinicOwnerId: activeClinic.ownerId,
      branchId: filterBranchId || accessHelpers.activeBranchId || 'main',
      petId: patient.petId,
      petName: patient.petName,
      ownerName: patient.ownerName,
      preferredDate: wlDate,
      preferredTime: wlTime,
      specialty: wlSpecialty.trim() || 'Consulta general',
      priority: wlPriority,
      status: 'en_espera',
      notes: wlNotes.trim().slice(0, 200),
      createdAtIso: nowIso,
    };
    await onSaveVetOp({
      id,
      opType: 'waitlist',
      opDate: wlDate,
      title: `Lista de espera: ${patient.petName}`,
      status: 'en_espera',
      branchId: payload.branchId,
      petId: patient.petId,
      ownerId: patient.ownerId,
      payload,
    });
    setWlNotes('');
    setShowWaitForm(false);
    onStatusFeedback(`${patient.petName} agregado a lista de espera.`);
  };

  return (
    <div className="zv-vet-stack zws-agenda">
      <section className="card" aria-labelledby="zvAgendaTitle">
        <div className="bar">
          <div>
            <h2 id="zvAgendaTitle">
              <CalendarCheck2 size={18} aria-hidden="true" /> Agenda profesional
            </h2>
            <p className="muted completeness-meta">
              Zona horaria activa: <strong className="tabular-nums">{activeTimezone}</strong> · Validación automática de choques contra citas confirmadas y bloqueos.
            </p>
          </div>
          <div className="controls">
            <div className="zv-vet-segmented" role="group" aria-label="Vista de calendario">
              {(['dia', 'semana', 'mes'] as AgendaViewMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={viewMode === mode ? 'pp-btn' : 'pp-btn alt'}
                  aria-pressed={viewMode === mode}
                  onClick={() => setViewMode(mode)}
                >
                  {mode === 'dia' ? 'Día' : mode === 'semana' ? 'Semana' : 'Mes'}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="pp-btn alt"
              disabled={!canManageSchedule.allowed}
              onClick={() => setShowBlockForm((v) => !v)}
            >
              <Clock size={15} aria-hidden="true" /> Bloquear horario
            </button>
            <button
              type="button"
              className="pp-btn alt"
              disabled={!canManageSchedule.allowed}
              onClick={() => setShowWaitForm((v) => !v)}
            >
              <Plus size={15} aria-hidden="true" /> Lista de espera
            </button>
          </div>
        </div>

        <div className="zws-agenda-filterbar">
          <label className="pp-label">
            Fecha referencia
            <input
              type="date"
              className="pp-input"
              value={anchorDate}
              onChange={(e) => setAnchorDate(e.target.value)}
            />
          </label>
          <details className="zws-agenda-filters"><summary ref={filtersSummaryRef}>Filtros de agenda{activeFilterCount > 0 && ` · ${activeFilterCount} ${activeFilterCount === 1 ? 'activo' : 'activos'}`}</summary><div className="zv-vet-filters-grid">
          <label className="pp-label">
            Sede
            <select
              className="pp-select"
              value={filterBranchId}
              onChange={(e) => { setFilterBranchId(e.target.value); setFilterVetId(''); }}
            >
              <option value="">Todas las sedes</option>
              {directory.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}{b.city ? ` (${b.city})` : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="pp-label">
            Profesional
            <select
              className="pp-select"
              value={filterVetId}
              onChange={(e) => setFilterVetId(e.target.value)}
            >
              <option value="">Todos los profesionales</option>
              {agendaProfessionals.map((professional) => (
                <option key={professional.id} value={professional.id}>
                  {professional.name}{professional.specialty ? ` (${professional.specialty})` : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="pp-label">
            Especialidad
            <input
              type="text"
              className="pp-input"
              placeholder="Filtrar especialidad..."
              value={filterSpecialty}
              onChange={(e) => setFilterSpecialty(e.target.value)}
            />
          </label>
          </div></details>
        </div>
        <p className="zws-results-count" role="status">
          {filteredAppointments.length === 1
            ? '1 cita en el período seleccionado'
            : `${filteredAppointments.length} citas en el período seleccionado`}
        </p>
        {filteredAppointments.length > 0 && (
          <ul className="zvp-agenda-status-summary" aria-label="Citas por estado en el período seleccionado">
            {AGENDA_STATUS_ORDER.filter(status => statusCounts.has(status)).map(status => (
              <li key={status}><AppointmentStatusBadge status={status} /> <strong className="tabular-nums">{statusCounts.get(status)}</strong></li>
            ))}
          </ul>
        )}

        {conflictAlert ? (
          <div className="zv-vet-alert-banner" role="alert">
            <ShieldAlert size={16} aria-hidden="true" />
            <span>{conflictAlert}</span>
          </div>
        ) : null}

        {showBlockForm ? (
          <form className="card zv-vet-subcard" onSubmit={handleSaveBlock}>
            <h3>Nuevo bloqueo o turno de urgencias</h3>
            <div className="wizard-two-col">
              <label className="pp-label">
                Fecha
                <input
                  type="date"
                  className="pp-input"
                  required
                  value={blkDate}
                  onChange={(e) => setBlkDate(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Tipo de bloqueo
                <select
                  className="pp-select"
                  value={blkType}
                  onChange={(e) => setBlkType(e.target.value as ScheduleBlockEntry['blockType'])}
                >
                  {Object.entries(AGENDA_BLOCK_TYPE_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="wizard-two-col">
              <label className="pp-label">
                Hora inicio
                <input
                  type="time"
                  className="pp-input"
                  required
                  value={blkStart}
                  onChange={(e) => setBlkStart(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Hora fin
                <input
                  type="time"
                  className="pp-input"
                  required
                  value={blkEnd}
                  onChange={(e) => setBlkEnd(e.target.value)}
                />
              </label>
            </div>
            <div className="wizard-two-col">
              <label className="pp-label">
                Profesional (opcional)
                <select
                  className="pp-select"
                  value={blkProfId}
                  onChange={(e) => setBlkProfId(e.target.value)}
                >
                  <option value="">Toda la sede</option>
                  {staffMembers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName}
                    </option>
                  ))}
                </select>
              </label>
              <label className="pp-label">
                Motivo
                <input
                  type="text"
                  className="pp-input"
                  required
                  maxLength={120}
                  value={blkReason}
                  onChange={(e) => setBlkReason(e.target.value)}
                />
              </label>
            </div>
            <button type="submit" className="pp-btn">
              Guardar bloqueo
            </button>
          </form>
        ) : null}

        {showWaitForm ? (
          <form className="card zv-vet-subcard" onSubmit={handleAddWaitlist}>
            <h3>Agregar paciente a lista de espera</h3>
            <div className="wizard-two-col">
              <label className="pp-label">
                Paciente
                <select
                  className="pp-select"
                  value={wlPetId}
                  onChange={(e) => setWlPetId(e.target.value)}
                >
                  {patients.map((p) => (
                    <option key={p.petId} value={p.petId}>
                      {p.petName} ({p.ownerName})
                    </option>
                  ))}
                </select>
              </label>
              <label className="pp-label">
                Prioridad
                <select
                  className="pp-select"
                  value={wlPriority}
                  onChange={(e) => setWlPriority(e.target.value as 'normal' | 'prioritaria')}
                >
                  <option value="normal">Normal</option>
                  <option value="prioritaria">Prioritaria</option>
                </select>
              </label>
            </div>
            <div className="wizard-two-col">
              <label className="pp-label">
                Fecha deseada
                <input
                  type="date"
                  className="pp-input"
                  value={wlDate}
                  onChange={(e) => setWlDate(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Hora preferida
                <input
                  type="time"
                  className="pp-input"
                  value={wlTime}
                  onChange={(e) => setWlTime(e.target.value)}
                />
              </label>
            </div>
            <div className="wizard-two-col">
              <label className="pp-label">
                Especialidad / Servicio
                <input
                  type="text"
                  className="pp-input"
                  value={wlSpecialty}
                  onChange={(e) => setWlSpecialty(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Notas
                <input
                  type="text"
                  className="pp-input"
                  value={wlNotes}
                  onChange={(e) => setWlNotes(e.target.value)}
                />
              </label>
            </div>
            <button type="submit" className="pp-btn">
              Añadir a lista de espera
            </button>
          </form>
        ) : null}

        {filteredAppointments.length === 0 ? (
          <div className="zv-empty-state zvp-agenda-empty">
            <strong className="zvp-agenda-empty-title"><CalendarDays size={17} aria-hidden="true" />
              {filterBranchId
                ? `No hay citas para esta sede en ${emptyPeriodLabel}.`
                : `No hay citas en ${emptyPeriodLabel}.`}
            </strong>
            {activeFilterCount > 0
              ? <p className="muted">Quita los filtros para consultar el mismo período.</p>
              : <p className="muted">Cambia la fecha de referencia o amplía el período para ver otras citas.</p>}
            <div className="controls zvp-agenda-empty-actions">
              {activeFilterCount > 0 && (
                <button type="button" className="pp-btn alt" onClick={clearFilters}>Quitar filtros</button>
              )}
              {viewMode !== 'mes' && (
                <button type="button" className="pp-btn alt" onClick={() => setViewMode('mes')}>Ver mes completo</button>
              )}
            </div>
          </div>
        ) : (
          <div className="zv-vet-list">
            {filteredAppointments.map((appt, index) => {
              const startsDay = index === 0 || filteredAppointments[index - 1].requestedDate !== appt.requestedDate;
              const showAppointmentZone = Boolean(appt.timezone && appt.timezone !== activeTimezone.split(' ')[0]);
              const isFinal = appt.status === 'completada' || appt.status === 'cancelada';
              const isRescheduling = rescheduleId === appt.id;
              const isSavingReschedule = isRescheduling && updatingId === appt.id;
              const hasNewSchedule = Boolean(rescheduleDate && rescheduleTime)
                && (rescheduleDate !== appt.requestedDate || rescheduleTime !== appt.requestedTime);
              return (
                <React.Fragment key={appt.id}>
                {startsDay && <h3 className="zpc-agenda-date"><time dateTime={appt.requestedDate}>{formatClinicalDate(appt.requestedDate)}</time></h3>}
                <article className={`care-appt-row premium-appointment zws-agenda-row is-${appt.status}`}>
                  <div className="zws-agenda-info">
                    <div className="zpc-agenda-time-status">
                      <time className="zws-agenda-time tabular-nums" dateTime={`${appt.requestedDate}T${appt.requestedTime}`}>{appt.requestedTime}</time>
                      <AppointmentStatusBadge appointmentId={appt.id} status={appt.status} />
                      {showAppointmentZone && <small className="muted">{appt.timezone}</small>}
                    </div>
                    <div className="zv-vet-row-headline"><strong>{appt.petName}</strong>{appt.petSpecies && <small className="muted">{appt.petSpecies}</small>}</div>
                    <p className="zpc-agenda-reason">{appt.reason}</p>
                    <small className="muted">Tutor: {appt.ownerName}{appt.assignedProfessionalName ? ` · Profesional: ${appt.assignedProfessionalName}` : ''}</small>
                    {appt.clinicNotes ? <p className="visit-notes">{appt.clinicNotes}</p> : null}
                  </div>
                  <div className="controls">
                    {!isFinal && appt.status !== 'confirmada' ? (
                      <button
                        type="button"
                        className="pp-btn"
                        disabled={updatingId === appt.id || !canManageSchedule.allowed}
                        onClick={async () => {
                          const conflict = detectScheduleConflict(
                            {
                              appointmentIdToIgnore: appt.id,
                              clinicId: appt.clinicId,
                              branchId: appt.branchId,
                              professionalId: appt.assignedProfessionalId,
                              date: appt.requestedDate,
                              startTime: appt.requestedTime,
                              durationMinutes: appt.durationMinutes || 30,
                            },
                            appointments,
                            scheduleBlocks
                          );
                          if (conflict.hasConflict) {
                            setConflictAlert(conflict.reason);
                            onStatusFeedback(conflict.reason);
                            return;
                          }
                          setConflictAlert('');
                          setUpdatingId(appt.id);
                          try {
                            await onConfirmAppointment(appt);
                            onStatusFeedback(`Cita de ${appt.petName} confirmada.`);
                          } catch (err) {
                            const msg =
                              err instanceof Error
                                ? err.message
                                : 'No fue posible confirmar la cita por conflicto de horario.';
                            setConflictAlert(msg);
                            onStatusFeedback(msg);
                          } finally {
                            setUpdatingId('');
                          }
                        }}
                      >
                        Confirmar
                      </button>
                    ) : null}

                    <button
                      type="button"
                      className={appt.status === 'confirmada' ? 'pp-btn' : 'pp-btn alt'}
                      onClick={() => {
                        onSelectPatient(appt.petId);
                        if (openClinicalLogDialog) {
                          openClinicalLogDialog(appt);
                        } else {
                          onNavigateSection('consultas');
                        }
                      }}
                    >
                      Consulta
                    </button>

                    {!isFinal ? (
                      <button
                        type="button"
                        className="pp-btn alt"
                        disabled={Boolean(updatingId) || !canManageSchedule.allowed}
                        aria-expanded={isRescheduling}
                        onClick={() => {
                          if (isRescheduling) {
                            setRescheduleId(null);
                          } else {
                            setRescheduleId(appt.id);
                            setRescheduleDate(appt.requestedDate);
                            setRescheduleTime(appt.requestedTime);
                            setRescheduleNote(appt.clinicNotes || '');
                            setConflictAlert('');
                          }
                        }}
                      >
                        Reprogramar
                      </button>
                    ) : null}

                    {!isFinal ? (
                      <>
                        <button
                          type="button"
                          className="pp-btn alt"
                          disabled={updatingId === appt.id || !canManageSchedule.allowed}
                          onClick={async () => {
                            setUpdatingId(appt.id);
                            try {
                              await onCompleteAppointment(appt, appt.clinicNotes || 'Atención completada.');
                              onStatusFeedback(`Cita de ${appt.petName} completada.`);
                            } finally {
                              setUpdatingId('');
                            }
                          }}
                        >
                          Completar
                        </button>
                        <button
                          type="button"
                          className="pp-btn alt"
                          disabled={updatingId === appt.id || !canManageSchedule.allowed}
                          onClick={async () => {
                            setUpdatingId(appt.id);
                            try {
                              await onCancelAppointment(appt, 'Cancelada por la clínica.');
                              onStatusFeedback(`Cita de ${appt.petName} cancelada.`);
                            } catch (error) {
                              const message = error instanceof Error ? error.message : 'No fue posible cancelar la cita.';
                              setConflictAlert(message);
                              onStatusFeedback(message);
                            } finally {
                              setUpdatingId('');
                            }
                          }}
                        >
                          Cancelar
                        </button>
                      </>
                    ) : null}
                  </div>

                  {isRescheduling ? (
                    <div className="care-reschedule-box" role="group" aria-label="Reprogramar cita" aria-busy={isSavingReschedule}>
                      <p className="visit-notes">Elige una fecha u hora distinta para reprogramar la cita.</p>
                      <div className="wizard-two-col">
                        <label className="pp-label">
                          Nueva fecha
                          <input
                            type="date"
                            className="pp-input"
                            disabled={isSavingReschedule}
                            value={rescheduleDate}
                            onChange={(e) => setRescheduleDate(e.target.value)}
                          />
                        </label>
                        <label className="pp-label">
                          Nueva hora
                          <input
                            type="time"
                            className="pp-input"
                            disabled={isSavingReschedule}
                            value={rescheduleTime}
                            onChange={(e) => setRescheduleTime(e.target.value)}
                          />
                        </label>
                      </div>
                      <label className="pp-label">
                        Mensaje para el propietario
                        <input
                          type="text"
                          className="pp-input"
                          maxLength={250}
                          disabled={isSavingReschedule}
                          value={rescheduleNote}
                          onChange={(e) => setRescheduleNote(e.target.value)}
                        />
                      </label>
                      <div className="controls">
                        <button
                          type="button"
                          className="pp-btn"
                          disabled={!hasNewSchedule || Boolean(updatingId) || !canManageSchedule.allowed}
                          onClick={async () => {
                            if (!hasNewSchedule || updatingId || savingReschedule.current || !canManageSchedule.allowed) return;
                            const conflict = detectScheduleConflict(
                              {
                                appointmentIdToIgnore: appt.id,
                                clinicId: appt.clinicId,
                                branchId: appt.branchId,
                                professionalId: appt.assignedProfessionalId,
                                date: rescheduleDate,
                                startTime: rescheduleTime,
                                durationMinutes: appt.durationMinutes || 30,
                              },
                              appointments,
                              scheduleBlocks
                            );
                            if (conflict.hasConflict) {
                              setConflictAlert(conflict.reason);
                              onStatusFeedback(conflict.reason);
                              return;
                            }
                            setConflictAlert('');
                            savingReschedule.current = true;
                            setUpdatingId(appt.id);
                            try {
                              await onRescheduleAppointment(
                                appt,
                                rescheduleDate,
                                rescheduleTime,
                                rescheduleNote.trim()
                              );
                              setRescheduleId(null);
                              onStatusFeedback(`Cita reprogramada a ${rescheduleDate} ${rescheduleTime}.`);
                            } catch (err) {
                              const msg =
                                err instanceof Error
                                  ? err.message
                                  : 'No fue posible reprogramar la cita por conflicto de horario.';
                              setConflictAlert(msg);
                              onStatusFeedback(msg);
                            } finally {
                              savingReschedule.current = false;
                              setUpdatingId('');
                            }
                          }}
                        >
                          {isSavingReschedule ? 'Guardando…' : 'Guardar reprogramación'}
                        </button>
                        <button
                          type="button"
                          className="pp-btn alt"
                          disabled={isSavingReschedule}
                          onClick={() => setRescheduleId(null)}
                        >
                          Cerrar sin guardar
                        </button>
                      </div>
                    </div>
                  ) : null}
                </article>
                </React.Fragment>
              );
            })}
          </div>
        )}
      </section>

      <SmartSchedulePanel
        appointments={appointments}
        scheduleBlocks={scheduleBlocks}
        services={clinicServices}
        targetDate={anchorDate}
        canManageSchedule={canManageSchedule.allowed}
        onRescheduleAppointment={onRescheduleAppointment}
        onFeedback={onStatusFeedback}
      />

      <div className="vet-two-col">
        <section className="card" aria-labelledby="zvBlocksTitle">
          <h3 id="zvBlocksTitle">Bloqueos de agenda activos ({scheduleBlocks.length})</h3>
          {scheduleBlocks.length === 0 ? (
            <div className="zv-empty-state zvp-agenda-empty">
              <strong className="zvp-agenda-empty-title"><CalendarOff size={17} aria-hidden="true" /> No hay bloqueos registrados.</strong>
              <p className="muted">Las franjas reservadas y las ausencias aparecerán aquí.</p>
            </div>
          ) : (
            <div className="zv-vet-list">
              {scheduleBlocks.map((b) => (
                <article key={b.id} className="row">
                  <div>
                    <div className="zvp-agenda-block-line">
                      <strong>{formatClinicalDate(b.date)} · {b.startTime}–{b.endTime}</strong>
                      <AgendaBlockStatusBadge blockType={b.blockType} />
                    </div>
                    <small className="muted">
                      {b.professionalName} · {b.reason}
                    </small>
                  </div>
                  {onDeleteVetOp && canManageSchedule.allowed ? (
                    <button
                      type="button"
                      className="pp-btn alt"
                      onClick={() => void onDeleteVetOp(b.id)}
                    >
                      Quitar
                    </button>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="card" aria-labelledby="zvWaitlistTitle">
          <h3 id="zvWaitlistTitle">Lista de espera ({waitlistEntries.length})</h3>
          {waitlistEntries.length === 0 ? (
            <div className="zv-empty-state zvp-agenda-empty">
              <strong className="zvp-agenda-empty-title"><Clock size={17} aria-hidden="true" /> No hay pacientes en lista de espera.</strong>
              <p className="muted">Los pacientes que esperan una franja aparecerán aquí.</p>
            </div>
          ) : (
            <div className="zv-vet-list">
              {waitlistEntries.map((w) => (
                <article key={w.id} className="row">
                  <div>
                    <strong>
                      {w.petName} · {w.specialty} ({w.priority})
                    </strong>
                    <small className="muted tabular-nums">
                      Tutor: {w.ownerName} · Deseado: {w.preferredDate} {w.preferredTime} · Estado: {w.status}
                    </small>
                  </div>
                  {w.status === 'en_espera' && canManageSchedule.allowed ? (
                    <button
                      type="button"
                      className="pp-btn alt"
                      onClick={() =>
                        void onSaveVetOp({
                          id: w.id,
                          opType: 'waitlist',
                          opDate: w.preferredDate,
                          title: `Lista de espera: ${w.petName}`,
                          status: 'asignada',
                          branchId: w.branchId,
                          petId: w.petId,
                          payload: { ...w, status: 'asignada' },
                        })
                      }
                    >
                      Marcar asignada
                    </button>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
