import '../zoovio-intelligence.css';
import React, { useMemo, useState } from 'react';
import { CalendarClock, Sparkles, UserX } from 'lucide-react';
import { buildSmartScheduleAnalysis } from '../../lib/zoovioIntelligence';
import type { Appointment, ClinicService, ScheduleBlockEntry } from '../../types/zoovioPet';

interface SmartSchedulePanelProps {
  appointments: Appointment[];
  scheduleBlocks?: ScheduleBlockEntry[];
  services?: ClinicService[];
  targetDate: string;
  canManageSchedule: boolean;
  onRescheduleAppointment?: (
    appt: Appointment,
    newDate: string,
    newTime: string,
    note: string
  ) => Promise<void>;
  onFeedback?: (message: string) => void;
}

export const SmartSchedulePanel: React.FC<SmartSchedulePanelProps> = ({
  appointments,
  scheduleBlocks,
  services,
  targetDate,
  canManageSchedule,
  onRescheduleAppointment,
  onFeedback,
}) => {
  const [specialty, setSpecialty] = useState('Consulta general');
  const [patientNeed, setPatientNeed] = useState<
    'rutina' | 'seguimiento' | 'posoperatorio' | 'urgente'
  >('rutina');
  const [busyId, setBusyId] = useState('');

  const analysis = useMemo(
    () =>
      buildSmartScheduleAnalysis({
        appointments,
        scheduleBlocks,
        services,
        targetDate,
        specialty,
        patientNeed,
      }),
    [appointments, scheduleBlocks, services, targetDate, specialty, patientNeed]
  );

  const handleQuickReorganize = async (
    appt: Appointment,
    suggestedDate: string,
    suggestedTime: string
  ) => {
    if (!onRescheduleAppointment || !canManageSchedule || busyId) return;
    setBusyId(appt.id);
    try {
      await onRescheduleAppointment(
        appt,
        suggestedDate,
        suggestedTime,
        'Reorganizada desde Agenda inteligente tras posible inasistencia.'
      );
      onFeedback?.(
        `Cita de ${appt.petName} reorganizada para el ${suggestedDate} a las ${suggestedTime}.`
      );
    } catch (err) {
      onFeedback?.(
        err instanceof Error ? err.message : 'No fue posible reorganizar la cita.'
      );
    } finally {
      setBusyId('');
    }
  };

  return (
    <section className="card zi-panel" aria-labelledby="smartScheduleTitle">
      <div className="zi-header-bar">
        <div>
          <span className="zi-eyebrow">Optimización operativa</span>
          <h3 id="smartScheduleTitle">
            <Sparkles size={17} aria-hidden="true" /> Agenda inteligente · {targetDate}
          </h3>
        </div>
        <span className="zi-confidence-chip tabular-nums">
          Ocupación: {analysis.utilizationPercent}% ({analysis.totalBookedMinutes} min)
        </span>
      </div>

      <div className="zi-form-grid">
        <label className="pp-label">
          Especialidad / tipo de cita
          <select
            className="pp-select"
            value={specialty}
            onChange={(e) => setSpecialty(e.target.value)}
          >
            <option value="Consulta general">Consulta general (30 min)</option>
            <option value="Vacunación">Vacunación (20 min)</option>
            <option value="Control posoperatorio">Control posoperatorio (25 min)</option>
            <option value="TeleVet seguimiento">TeleVet seguimiento (20 min)</option>
            <option value="Diagnóstico / ecografía">Diagnóstico / ecografía (45 min)</option>
            <option value="Odontología">Odontología (60 min)</option>
            <option value="Cirugía">Cirugía (90 min)</option>
          </select>
        </label>
        <label className="pp-label">
          Necesidad del paciente
          <select
            className="pp-select"
            value={patientNeed}
            onChange={(e) =>
              setPatientNeed(
                e.target.value as 'rutina' | 'seguimiento' | 'posoperatorio' | 'urgente'
              )
            }
          >
            <option value="rutina">Rutina</option>
            <option value="seguimiento">Seguimiento</option>
            <option value="posoperatorio">Posoperatorio</option>
            <option value="urgente">Prioridad urgente</option>
          </select>
        </label>
      </div>

      <div>
        <h4 style={{ margin: '0 0 8px', fontSize: '0.88rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <CalendarClock size={15} aria-hidden="true" /> Franjas recomendadas ({analysis.estimatedDurationMinutes} min)
        </h4>
        {analysis.freeSlots.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            Sin franjas libres para esta duración en la fecha seleccionada.
          </p>
        ) : (
          <div className="zi-slot-row">
            {analysis.freeSlots.map((slot) => (
              <div key={slot.time} className="zi-slot-pill tabular-nums">
                <strong>{slot.time}</strong>
                <small>Afinidad {slot.score}%</small>
                <small>{slot.reason}</small>
              </div>
            ))}
          </div>
        )}
      </div>

      {analysis.noShowCandidates.length > 0 ? (
        <div className="zi-panel" role="region" aria-label="Posibles inasistencias detectadas">
          <h4 style={{ margin: 0, fontSize: '0.88rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <UserX size={15} aria-hidden="true" /> Posibles inasistencias por reorganizar ({analysis.noShowCandidates.length})
          </h4>
          {analysis.noShowCandidates.map((item) => (
            <article key={item.appointment.id} className="zi-noshow-row">
              <div>
                <strong>
                  {item.appointment.petName} · {item.appointment.reason}
                </strong>
                <div className="muted tabular-nums" style={{ fontSize: '0.78rem' }}>
                  Fecha previa: {item.appointment.requestedDate} ({item.appointment.requestedTime}) ·{' '}
                  {item.daysOverdue} días sin cierre
                </div>
              </div>
              {onRescheduleAppointment && canManageSchedule ? (
                <button
                  type="button"
                  className="pp-btn alt"
                  disabled={busyId === item.appointment.id}
                  onClick={() =>
                    void handleQuickReorganize(
                      item.appointment,
                      item.suggestedDate,
                      item.suggestedTime
                    )
                  }
                >
                  {busyId === item.appointment.id
                    ? 'Reorganizando…'
                    : `Reorganizar → ${item.suggestedDate} ${item.suggestedTime}`}
                </button>
              ) : null}
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
};
