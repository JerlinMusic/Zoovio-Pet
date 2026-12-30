import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  PawPrint, Pill, ArrowRight,
  AlertTriangle,
  BedDouble,
  CalendarCheck2,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  FileClock,
  FileSpreadsheet,
  Stethoscope,
} from 'lucide-react';
import {
  calculateWaitMinutes,
  computeClinicKpiMetrics,
  loadConsultationDraft,
  sortTriageQueue,
  TRIAGE_PRIORITY_META,
} from '../../lib/zoovioVet';
import { formatClinicalDate, localDateIso } from '../../lib/zoovioDesign';
import { contextualCareTasks } from '../../lib/contextualIntelligence';
import { buildProactiveCareTasks, type CareKind } from '../../lib/proactiveCare';
import type { VetWorkspaceSharedProps } from './vetWorkspaceTypes';

import { AppointmentStatusBadge } from '../AppointmentStatusBadge';
import { ZoovioTeleVetPanel } from '../ZoovioTeleVetPanel';
import { ZoovioAnalyticsPanel } from './ZoovioAnalyticsPanel';
import { ZoovioIntelligenceEnginePanel } from './ZoovioIntelligenceEnginePanel';
import { PredictiveAlertsPanel } from '../zoovioPet/PredictiveAlertsPanel';
import { EcosystemPillarsPanel } from '../EcosystemPillarsPanel';
import './clinic-agenda-polish.css';

const TRIAGE_STATUS_LABELS: Record<string, string> = {
  en_espera: 'En espera',
  en_atencion: 'En atención',
  atendido: 'Atendido',
};

const VetClinicalDashboardBase: React.FC<VetWorkspaceSharedProps> = ({
  userUid,
  appointments,
  triageEntries,
  hospitalizations,
  labOrders,
  imagingStudies,
  medicationPlans,
  doseLogs,
  ownerAdherenceLogs,
  getIdToken,
  timelineEventsByPet,
  patients,
  activePatient,
  activeClinic,
  branches,
  accessHelpers,
  onConfirmAppointment,
  onOpenAppointmentConsultation,
  onSelectPatient,
  onNavigateSection,
  onStatusFeedback,
}) => {
  const [showFormulas, setShowFormulas] = useState(false);
  const [busyApptId, setBusyApptId] = useState('');

  const [queueFilter, setQueueFilter] = useState<'hoy' | 'pendientes' | 'todas'>('hoy');
  const todayIso = localDateIso(new Date());

  const syntheticRecords = useMemo(() => {
    const out: Array<{
      id: string;
      petId: string;
      ownerId: string;
      category: 'consulta';
      title: string;
      date: string;
      clinicOrVet: string;
      severityOrDose: string;
      nextDueDate: string;
      status: 'vigente';
      notes: string;
      verificationStatus?: 'registro_clinico_verificado' | 'corregido_adenda' | 'aportado_propietario';
      createdAt: never;
      updatedAt: never;
    }> = [];
    for (const [petId, evts] of Object.entries(timelineEventsByPet)) {
      for (const ev of evts) {
        out.push({
          id: ev.id,
          petId,
          ownerId: '',
          category: 'consulta',
          title: ev.title,
          date: ev.date,
          clinicOrVet: ev.clinicName,
          severityOrDose: ev.rawRecord?.severityOrDose || '',
          nextDueDate: ev.followUpDate || '',
          status: 'vigente',
          notes: ev.description || '',
          verificationStatus:
            ev.verificationStatus === 'registro_clinico_verificado' ||
            ev.verificationStatus === 'corregido_adenda'
              ? ev.verificationStatus
              : 'aportado_propietario',
          createdAt: undefined as never,
          updatedAt: undefined as never,
        });
      }
    }
    return out;
  }, [timelineEventsByPet]);

  const kpis = useMemo(
    () =>
      computeClinicKpiMetrics({
        appointments,
        triageEntries,
        hospitalizations,
        labOrders,
        medicationPlans,
        doseLogs,
        ownerAdherenceLogs,
        medicalRecords: syntheticRecords,
      }),
    [
      appointments,
      triageEntries,
      hospitalizations,
      labOrders,
      medicationPlans,
      doseLogs,
      ownerAdherenceLogs,
      syntheticRecords,
    ]
  );

  const activeQueue = useMemo(() => {
    return appointments
      .filter((a) => a.status !== 'cancelada' && a.status !== 'completada')
      .filter((a) => !accessHelpers.activeBranchId || !a.branchId || a.branchId === accessHelpers.activeBranchId)
      .sort((a, b) => `${a.requestedDate} ${a.requestedTime}`.localeCompare(`${b.requestedDate} ${b.requestedTime}`));
  }, [appointments, accessHelpers.activeBranchId]);

  const todayQueue = activeQueue.filter(a => a.requestedDate === todayIso);
  const pendingQueue = activeQueue.filter(a => ['solicitada','en_espera','en_atencion'].includes(a.status) || a.requestedDate < todayIso);
  const visibleQueue = queueFilter === 'hoy' ? todayQueue : queueFilter === 'pendientes' ? pendingQueue : activeQueue;
  const queueFilters = [
    { id: 'hoy' as const, label: 'Hoy', count: todayQueue.length },
    { id: 'pendientes' as const, label: 'Pendientes', count: pendingQueue.length },
    { id: 'todas' as const, label: 'Todas', count: activeQueue.length },
  ];

  const sortedTriage = useMemo(
    () =>
      sortTriageQueue(triageEntries).filter(
        (t) => t.status === 'en_espera' || t.status === 'en_atencion'
      ),
    [triageEntries]
  );

  const activeHosp = useMemo(
    () => hospitalizations.filter((h) => h.status !== 'alta_clinica'),
    [hospitalizations]
  );

  const permittedBranch = (record:{branchId?:string}) =>
    accessHelpers.activeRole === 'admin_establecimiento' || accessHelpers.activeRole === 'director_medico' ||
    !accessHelpers.allowedBranchIds?.length || Boolean(record.branchId && accessHelpers.allowedBranchIds.includes(record.branchId));
  const careTasks = buildProactiveCareTasks({
    clinicId:activeClinic?.id || '', branchId:accessHelpers.activeBranchId, today:todayIso,
    appointments:appointments.filter(permittedBranch), labs:labOrders.filter(permittedBranch),
    treatments:medicationPlans.filter(permittedBranch),
    canRead:(petId,kind)=>{
      const patient=patients.find(p=>p.petId===petId);
      if(!patient) return false;
      return accessHelpers.canPerform('access_patient_emr',patient,{
        requiredCategory:kind==='past-appointment'?'consultas':kind==='active-treatment'?'tratamientos_medicamentos':'examenes_laboratorio'
      }).allowed;
    }
  });
  const careLabels:Record<CareKind,{label:string;section:'agenda'|'laboratorio'|'prescripciones'}> = {
    'past-appointment':{label:'Citas anteriores sin cerrar',section:'agenda'},
    'lab-open':{label:'Órdenes de laboratorio abiertas',section:'laboratorio'},
    'lab-uninterpreted':{label:'Resultados sin interpretación registrada',section:'laboratorio'},
    'active-treatment':{label:'Tratamientos registrados como activos',section:'prescripciones'},
  };
  const [showAllCare,setShowAllCare]=useState(false);
  const [careFilter,setCareFilter]=useState<'all'|CareKind>('all');
  // Only operational follow-up is contextualized. The clinic-wide triage order remains unchanged.
  const patientCare = activePatient ? careTasks.filter(task => task.petId === activePatient.petId) : [];
  const [clinicWideForPet,setClinicWideForPet]=useState('');
  useEffect(()=>{setClinicWideForPet('');setShowAllCare(false);setCareFilter('all');},[activePatient?.petId]);
  const clinicWide = !activePatient || clinicWideForPet===activePatient.petId;
  const orderedCare = contextualCareTasks(careTasks,activePatient?.petId || '',clinicWide);
  const careCountsByKind = useMemo(() => {
    const counts: Record<CareKind, number> = {
      'past-appointment': 0,
      'lab-open': 0,
      'lab-uninterpreted': 0,
      'active-treatment': 0,
    };
    for (const task of orderedCare) counts[task.kind] = (counts[task.kind] || 0) + 1;
    return counts;
  }, [orderedCare]);
  const filteredCare = careFilter === 'all' ? orderedCare : orderedCare.filter(task => task.kind === careFilter);
  const openPatientSection = (petId: string, section: 'consultas' | 'triaje' | 'hospitalizacion' | 'agenda' | 'laboratorio' | 'prescripciones') => {
    if (!patients.some(patient => patient.petId === petId)) {
      onStatusFeedback('El paciente no está disponible en el directorio de esta clínica. Revisa sus permisos antes de atender.');
      onNavigateSection('pacientes');
      return;
    }
    onSelectPatient(petId);
    onNavigateSection(section);
  };

  // Only existing, authorized consultation information is presented here.
  // No draft content, new storage write, query, or navigation is introduced.
  const canReadConsultations = Boolean(activePatient &&
    accessHelpers.canPerform('access_patient_emr', activePatient, {requiredCategory:'consultas'}).allowed);
  const hasLocalDraft = Boolean(activePatient &&
    accessHelpers.canPerform('edit_consultation_draft', activePatient, {requiresClinicalWrite:true, requiredCategory:'consultas'}).allowed &&
    loadConsultationDraft<unknown>(userUid, activePatient.petId));
  const publishedConsultation = canReadConsultations && activePatient
    ? (timelineEventsByPet[activePatient.petId] || []).filter(event =>
        event.sourceType === 'record' && event.category === 'consulta' &&
        ['registro_clinico_verificado', 'corregido_adenda'].includes(event.verificationStatus))
        .sort((a,b)=>b.date.localeCompare(a.date))[0]
    : undefined;

  const activeBranchName =
    branches.find((b) => b.id === accessHelpers.activeBranchId)?.name || 'Todas las sedes';

  return (
    <div className="zv-vet-stack zws-clinic-dashboard">
      <section className="card zpw-clinic-overview zvp-clinic-overview" aria-labelledby="zvDashTitle">
        <div className="bar zpw-workspace-heading">
          <div className="zpw-heading-copy">
            <span className="zpw-eyebrow">Espacio profesional · Atención veterinaria</span>
            <h2 id="zvDashTitle">
              <Activity size={18} aria-hidden="true" /> Hoy en la clínica ·{' '}
              {activeClinic?.name || 'Establecimiento veterinario'}
            </h2>
            <p className="muted completeness-meta">
              Sede: <strong>{activeBranchName}</strong> · Pacientes en directorio:{' '}
              <strong className="tabular-nums">{patients.length}</strong> · Fecha operativa:{' '}
              <span className="tabular-nums">{formatClinicalDate(todayIso)}</span>
            </p>

          </div>
          <div className="controls zvp-clinic-primary">
            <button
              type="button"
              className="pp-btn"
              onClick={() => onNavigateSection('consultas')}
            >
              <Stethoscope size={15} aria-hidden="true" />
              {hasLocalDraft ? 'Continuar consulta' : 'Nueva consulta'}
            </button>
          </div>
        </div>

        {activePatient && (
          <div className="zvp-patient-context" aria-label="Paciente activo" role="group">
            <div className="zvp-patient-identity">
              <span className="zvp-patient-avatar" aria-hidden="true"><PawPrint size={19} /></span>
              <div>
                <small className="zvp-patient-state"><CheckCircle2 size={13} aria-hidden="true" />Paciente activo</small>
                <strong>{activePatient.petName}</strong>
                <span className="muted">{activePatient.species}{activePatient.breed ? ` · ${activePatient.breed}` : ''}</span>
              </div>
            </div>
            {canReadConsultations && (
              <div className="zsq-record-status zvp-patient-consult" role="status" aria-label="Estado de la consulta del paciente">
                {hasLocalDraft ? <FileClock size={19} aria-hidden="true" /> : <FileCheck2 size={19} aria-hidden="true" />}
                <div><small>Estado de la consulta</small>
                  <strong>{hasLocalDraft ? 'Borrador local · No publicado' : publishedConsultation ? 'Consulta publicada' : 'Sin consulta publicada disponible'}</strong>
                  {publishedConsultation && !hasLocalDraft && <span>{formatClinicalDate(publishedConsultation.date)}</span>}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="zws-day-summary" aria-label="Resumen operativo">
          <div><span>Citas de hoy</span><strong className="tabular-nums">{activeQueue.filter(a => a.requestedDate === todayIso).length}</strong></div>
          <div><span>Triaje activo</span><strong className="tabular-nums">{sortedTriage.length}</strong></div>
          <div><span>Hospitalizados</span><strong className="tabular-nums">{activeHosp.length}</strong></div>
        </div>
      </section>

      <div className="vet-two-col">
        <section className="card" aria-labelledby="zvDashApptsTitle">
          <div className="bar">
            <h3 id="zvDashApptsTitle">
              <CalendarCheck2 size={17} aria-hidden="true" /> Agenda de atención
            </h3>
            <button
              type="button"
              className="pp-btn alt"
              onClick={() => onNavigateSection('agenda')}
            >
              {visibleQueue.length > 6 ? `Ver las ${visibleQueue.length} citas en agenda` : 'Abrir agenda'}
            </button>
          </div>
          <div className="zaw-queue-filters" role="group" aria-label="Filtrar agenda de atención">
            {queueFilters.map(filter => <button key={filter.id} type="button" className="pp-btn alt" aria-pressed={queueFilter === filter.id} onClick={()=>setQueueFilter(filter.id)}>{filter.label} <span>{filter.count}</span></button>)}
          </div>
          <p className="muted" role="status">{visibleQueue.length} {visibleQueue.length === 1 ? 'cita' : 'citas'} · {queueFilter === 'pendientes' ? 'Solicitudes, atención en curso y citas de fechas anteriores sin cerrar' : queueFilter === 'hoy' ? 'Fecha operativa local' : 'Citas sin cancelar ni completar'}</p>
          {visibleQueue.length === 0 ? (
            <div className="zv-empty-state">
              <CalendarCheck2 size={30} aria-hidden="true" /><strong>Sin citas en esta vista</strong><p className="muted">{queueFilter === 'hoy' && pendingQueue.length > 0 ? 'Hay solicitudes o atenciones pendientes.' : 'Sin resultados para el filtro seleccionado.'}</p>
              {queueFilter === 'hoy' && pendingQueue.length > 0 ? (
                <button type="button" className="pp-btn" onClick={() => setQueueFilter('pendientes')}>Revisar {pendingQueue.length} {pendingQueue.length === 1 ? 'pendiente' : 'pendientes'}</button>
              ) : queueFilter !== 'todas' && activeQueue.length > 0 ? (
                <button type="button" className="pp-btn alt" onClick={() => setQueueFilter('todas')}>Ver todas las citas ({activeQueue.length})</button>
              ) : null}

            </div>
          ) : (
            <div className="zv-vet-list">
              {visibleQueue.slice(0, 6).map((appt) => (
                <article key={appt.id} className="care-appt-row">
                  <div className="zv-vet-row-main">
                    <div className="zv-vet-row-headline">
                      <strong>
                        {appt.petName} ({appt.petSpecies}) · {appt.reason}
                      </strong>
                      <AppointmentStatusBadge appointmentId={appt.id} status={appt.status} />
                    </div>
                    <small className="muted tabular-nums">
                      {formatClinicalDate(appt.requestedDate)} {appt.requestedTime} · Propietario: {appt.ownerName}
                    </small>
                    {(() => {
                      const triage = sortedTriage.find((t) => t.petId === appt.petId);
                      if (!triage) return null;
                      const meta = TRIAGE_PRIORITY_META[triage.priority];
                      return (
                        <small className="zv-status-chip" role="status">
                          Triaje: {meta?.label || triage.priority} · {TRIAGE_STATUS_LABELS[triage.status] || triage.status} · espera {calculateWaitMinutes(triage.arrivalAtIso)} min
                        </small>
                      );
                    })()}
                  </div>
                  <div className="controls">
                    {appt.status === 'solicitada' ? (
                      <button
                        type="button"
                        className="pp-btn"
                        disabled={Boolean(busyApptId)}
                        onClick={async () => {
                          setBusyApptId(appt.id);
                          try {
                            await onConfirmAppointment(appt);
                            onStatusFeedback(`Cita de ${appt.petName} confirmada.`);
                          } catch (err) {
                            onStatusFeedback(
                              err instanceof Error
                                ? err.message
                                : `No se pudo confirmar la cita de ${appt.petName}.`
                            );
                          } finally {
                            setBusyApptId('');
                          }
                        }}
                      >
                        {busyApptId === appt.id ? 'Confirmando…' : 'Confirmar'}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className={appt.status === 'solicitada' ? 'pp-btn alt' : 'pp-btn'}
                      aria-label={`Abrir consulta de ${appt.petName}`}
                      onClick={() => onOpenAppointmentConsultation ? onOpenAppointmentConsultation(appt) : openPatientSection(appt.petId, 'consultas')}
                    >
                      {sortedTriage.some((t) => t.petId === appt.petId)
                        ? 'Atender ahora'
                        : appt.status === 'confirmada' || appt.status === 'reprogramada'
                          ? 'Registrar consulta'
                          : 'Abrir consulta'}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className={`card ${sortedTriage.some(t=>t.priority==='critico_I' || t.priority==='urgente_II') ? 'zsq-triage-attention' : ''}`} aria-labelledby="zvDashTriageTitle">
          <div className="bar">
            <h3 id="zvDashTriageTitle">
              <AlertTriangle size={17} aria-hidden="true" /> En sala de espera y hospitalización
            </h3>
            <button
              type="button"
              className="pp-btn alt"
              onClick={() => onNavigateSection('triaje')}
            >
              {sortedTriage.length === 0 && activeHosp.length === 0 ? 'Registrar ingreso a triaje' : 'Gestionar triaje'}
            </button>
          </div>

          {sortedTriage.length === 0 && activeHosp.length === 0 ? (
            <div className="zv-empty-state">
              <p className="muted">
                No hay pacientes en triaje ni hospitalizaciones activas.
              </p>

            </div>
          ) : (
            <div className="zv-vet-list">
              {sortedTriage.slice(0, 4).map((t) => {
                const meta = TRIAGE_PRIORITY_META[t.priority];
                const waitMin = calculateWaitMinutes(t.arrivalAtIso);
                return (
                  <article key={t.id} className={`row zv-vet-triage-row is-${meta?.tone || 'standard'}`}>
                    <div className="zv-vet-row-main">
                      <div className="zv-vet-row-headline">
                        <strong>
                          {(meta?.tone === 'critical' || meta?.tone === 'urgent') && <AlertTriangle className="zpr-triage-icon" size={16} aria-hidden="true" />} {t.petName} ({t.species}) · {meta?.label || t.priority}
                        </strong>
                        <span className="zv-status-chip">
                          {TRIAGE_STATUS_LABELS[t.status] || t.status}
                        </span>
                      </div>
                      <small className="muted tabular-nums">
                        Motivo: {t.chiefComplaint} · Espera: {waitMin} min
                      </small>
                    </div>
                    <div className="controls">
                      <button
                        type="button"
                        className="pp-btn"
                        aria-label={`Atender a ${t.petName}`}
                        onClick={() => openPatientSection(t.petId, 'consultas')}
                      >
                        Atender
                      </button>
                      <button
                        type="button"
                        className="pp-btn alt"
                        onClick={() => openPatientSection(t.petId, 'triaje')}
                      >
                        Ver triaje
                      </button>
                    </div>
                  </article>
                );
              })}

              {activeHosp.slice(0, 4).map((h) => (
                <article key={h.id} className="row">
                  <div className="zv-vet-row-main">
                    <div className="zv-vet-row-headline">
                      <strong>
                        <BedDouble size={14} aria-hidden="true" /> {h.petName} · {h.wardOrCage}
                      </strong>
                      <span className="zv-status-chip">Hospitalizado</span>
                    </div>
                    <small className="muted">
                      {h.workingDiagnosis || h.reason} · Turno vet: {h.attendingVetName}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="pp-btn alt"
                    onClick={() => openPatientSection(h.petId, 'hospitalizacion')}
                  >
                    <ClipboardCheck size={14} aria-hidden="true" /> Kardex
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
      <section className="card zaw-operational-followup" aria-label="Seguimiento operativo">
        <h3>Seguimiento operativo</h3>
        <p className="muted">Acciones basadas en registros autorizados. No modifican estados ni sustituyen decisiones clínicas.</p>
        {activePatient && <div className="zaw-queue-filters" role="group" aria-label="Alcance del seguimiento">
          <button type="button" className="pp-btn alt" aria-pressed={!clinicWide} onClick={()=>{setClinicWideForPet('');setShowAllCare(false);}}>Paciente activo · {patientCare.length}</button>
          <button type="button" className="pp-btn alt" aria-pressed={clinicWide} onClick={()=>{setClinicWideForPet(activePatient.petId);setShowAllCare(false);}}>Toda la clínica · {careTasks.length}</button>
        </div>}
        {activePatient && !clinicWide && <p className="muted">Seguimiento de {activePatient.petName}. El triaje y la agenda conservan su alcance habitual.</p>}
        {orderedCare.length > 0 && (
          <div className="zaw-queue-filters" role="group" aria-label="Filtrar tipo de seguimiento">
            <button
              type="button"
              className="pp-btn alt"
              aria-pressed={careFilter === 'all'}
              onClick={() => { setCareFilter('all'); setShowAllCare(false); }}
            >
              Todos <span className="tabular-nums">{orderedCare.length}</span>
            </button>
            {(Object.keys(careLabels) as CareKind[])
              .filter((kind) => careCountsByKind[kind] > 0)
              .map((kind) => (
                <button
                  key={kind}
                  type="button"
                  className="pp-btn alt"
                  aria-pressed={careFilter === kind}
                  onClick={() => { setCareFilter(kind); setShowAllCare(false); }}
                >
                  {careLabels[kind].label} <span className="tabular-nums">{careCountsByKind[kind]}</span>
                </button>
              ))}
          </div>
        )}
        {filteredCare.length === 0 ? <p className="muted">{clinicWide?'No se encontraron acciones de seguimiento en los registros disponibles de esta sede.':'No hay grupos de seguimiento en los registros autorizados de este paciente.'}</p> :
          <div className="zv-vet-list">{(showAllCare?filteredCare:filteredCare.slice(0,4)).map(task=>{
            const pat = patients.find(p=>p.petId===task.petId);
            return (
              <button
                key={JSON.stringify([task.kind,task.petId])} type="button" className="pp-btn alt zaw-care-task" data-current-patient={task.petId === activePatient?.petId ? 'true' : undefined}
                onClick={()=>openPatientSection(task.petId,careLabels[task.kind].section)}>
                <span>{pat?.petName || 'Paciente'}{pat?.species ? ` (${pat.species})` : ''} · {careLabels[task.kind].label} (<span className="tabular-nums">{task.count}</span>)</span>
                <ArrowRight size={15} aria-hidden="true"/>
              </button>
            );
          })}</div>}
        {filteredCare.length>4 && <button type="button" className="pp-btn alt" aria-expanded={showAllCare} onClick={()=>setShowAllCare(v=>!v)}>{showAllCare?'Mostrar menos':`Ver los ${filteredCare.length} grupos de seguimiento`}</button>}
      </section>

      <details open className="card zws-disclosure">
        <summary>Indicadores de gestión clínica</summary>
        <div className="controls">
            <button
              type="button"
              className="pp-btn alt"
              aria-expanded={showFormulas}
              onClick={() => setShowFormulas((v) => !v)}
            >
              <FileSpreadsheet size={15} aria-hidden="true" />
              {showFormulas ? 'Ocultar fórmulas KPI' : 'Ver fórmulas KPI'}
            </button>
        </div>
        <div className="zv-vet-kpi-grid zsig-bento-clinic">
          {kpis.map((kpi) => (
            <article key={kpi.id} className="zv-vet-kpi-card">
              <span className="zv-vet-kpi-label">{kpi.label}</span>
              <strong className="zv-vet-kpi-value tabular-nums">{kpi.value}</strong>
              <small className="muted tabular-nums">Muestra: n={kpi.sampleSize}</small>
              {showFormulas ? (
                <p className="zv-vet-kpi-formula">Fórmula: {kpi.formula}</p>
              ) : null}
            </article>
          ))}
        </div>
      </details>

      {activePatient ? (
        <EcosystemPillarsPanel
          portalMode="vet"
          petId={activePatient.petId}
          petName={activePatient.petName}
          todayIso={todayIso}
          historyEvents={(timelineEventsByPet[activePatient.petId] || []).map((ev) => ({
            date: ev.date,
            clinic: ev.clinicName,
            verified:
              ev.verificationStatus === 'registro_clinico_verificado' ||
              ev.verificationStatus === 'corregido_adenda',
            category: ev.category,
          }))}
          activeMedPlans={medicationPlans}
          appointments={appointments}
          clinicalWeightKg={activePatient.weightKg ?? null}
          openLabsCount={
            labOrders.filter(
              (l) => l.petId === activePatient.petId && l.status !== 'completado'
            ).length
          }
          allergiesConfirmed={Boolean(
            activePatient.allergies && activePatient.allergies.length > 0
          )}
          onAction={(target) => {
            if (target === 'memoria_historial') onNavigateSection('historia');
            else if (target === 'memoria_permisos') onNavigateSection('pacientes');
            else if (target === 'prevencion_vacunas') onNavigateSection('vacunacion');
            else if (target === 'prevencion_seguimiento') onNavigateSection('agenda');
            else if (target === 'colaboracion_tratamientos') onNavigateSection('prescripciones');
            else if (target === 'colaboracion_consulta') onNavigateSection('consultas');
            else onNavigateSection('historia');
          }}
        />
      ) : null}

      {activePatient ? (
        <ZoovioIntelligenceEnginePanel
          portalMode="vet"
          petId={activePatient.petId}
          petName={activePatient.petName}
          species={activePatient.species}
          weightKg={activePatient.weightKg ?? null}
          allergies={activePatient.allergies}
          timelineEvents={timelineEventsByPet[activePatient.petId] || []}
          medicationPlans={medicationPlans}
          labOrders={labOrders}
          imagingStudies={imagingStudies}
          appointments={appointments}
          clinicId={activeClinic?.id}
          branchId={accessHelpers.activeBranchId || 'main'}
          getIdToken={getIdToken}
          onNavigateSection={(sec) => onNavigateSection(sec)}
          onStatusFeedback={onStatusFeedback}
        />
      ) : null}

      {activePatient ? (
        <PredictiveAlertsPanel
          portalMode="vet"
          petId={activePatient.petId}
          petName={activePatient.petName}
          species={activePatient.species}
          currentWeightKg={activePatient.weightKg ?? null}
          timelineEvents={timelineEventsByPet[activePatient.petId] || []}
          medicationPlans={medicationPlans}
          labOrders={labOrders}
          imagingStudies={imagingStudies}
          appointments={appointments}
          onAction={(kind) => {
            if (kind === 'agendar') onNavigateSection('agenda');
            else if (kind === 'examenes') onNavigateSection('laboratorio');
            else if (kind === 'tratamiento') onNavigateSection('prescripciones');
            else onNavigateSection('historia');
          }}
        />
      ) : null}

      <ZoovioAnalyticsPanel
        appointments={appointments}
        activeMedPlans={medicationPlans}
      />

      {activePatient ? (
        <ZoovioTeleVetPanel
          role="vet"
          petId={activePatient.petId}
          scopeKey={`${activeClinic?.id || userUid}_${activePatient.petId}`}
          petName={activePatient.petName}
          clinicId={activeClinic?.id}
          clinicName={activeClinic?.name}
          authorLabel={accessHelpers.activeOperatorName || activeClinic?.name || 'Clínica'}
          onOpenChat={() => onNavigateSection('mensajes')}
          onBookInPerson={() => onNavigateSection('agenda')}
        />
      ) : null}
    </div>
  );
};

export const VetClinicalDashboard = React.memo(VetClinicalDashboardBase);


