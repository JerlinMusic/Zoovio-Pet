import '../zoovio-intelligence.css';
import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  Copy,
  RefreshCw,
  Sparkles,
  UserX,
} from 'lucide-react';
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

const DURATION_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'auto', label: 'Automática según especialidad' },
  { value: '15', label: '15 min' },
  { value: '20', label: '20 min' },
  { value: '25', label: '25 min' },
  { value: '30', label: '30 min' },
  { value: '45', label: '45 min' },
  { value: '60', label: '60 min' },
  { value: '90', label: '90 min' },
  { value: '120', label: '120 min' },
];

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
  const [customDuration, setCustomDuration] = useState<string>('auto');
  const [preferredWindow, setPreferredWindow] = useState<'cualquiera' | 'manana' | 'tarde'>(
    'cualquiera'
  );
  const [selectedSlotTime, setSelectedSlotTime] = useState<string>('');
  const [copiedSlot, setCopiedSlot] = useState<string>('');
  const [busyId, setBusyId] = useState('');
  const [batchBusy, setBatchBusy] = useState(false);

  const analysis = useMemo(
    () =>
      buildSmartScheduleAnalysis({
        appointments,
        scheduleBlocks,
        services,
        targetDate,
        specialty,
        patientNeed,
        customDurationMinutes:
          customDuration === 'auto' ? undefined : Number(customDuration),
        preferredWindow,
      }),
    [
      appointments,
      scheduleBlocks,
      services,
      targetDate,
      specialty,
      patientNeed,
      customDuration,
      preferredWindow,
    ]
  );

  const handleCopySlot = async (time: string) => {
    const summary = `${specialty} (${analysis.estimatedDurationMinutes} min) · ${targetDate} ${time}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(summary);
      }
      setCopiedSlot(time);
      onFeedback?.(`Franja sugerida copiada: ${summary}.`);
      window.setTimeout(() => setCopiedSlot((prev) => (prev === time ? '' : prev)), 2000);
    } catch {
      onFeedback?.(`Franja seleccionada: ${summary}.`);
    }
  };

  const handleQuickReorganize = async (
    appt: Appointment,
    suggestedDate: string,
    suggestedTime: string
  ) => {
    if (!onRescheduleAppointment || !canManageSchedule || busyId || batchBusy) return;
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

  const handleBatchReorganize = async () => {
    if (
      !onRescheduleAppointment ||
      !canManageSchedule ||
      busyId ||
      batchBusy ||
      analysis.noShowCandidates.length === 0
    ) {
      return;
    }
    setBatchBusy(true);
    let moved = 0;
    let failed = 0;
    try {
      for (const item of analysis.noShowCandidates) {
        try {
          await onRescheduleAppointment(
            item.appointment,
            item.suggestedDate,
            item.suggestedTime,
            'Reorganización en lote desde Agenda inteligente tras posible inasistencia.'
          );
          moved += 1;
        } catch {
          failed += 1;
        }
      }
      if (failed === 0) {
        onFeedback?.(`${moved} cita(s) reorganizada(s) automáticamente para ${analysis.nextRecommendedDate}.`);
      } else {
        onFeedback?.(`${moved} cita(s) reorganizada(s); ${failed} requirieron revisión manual.`);
      }
    } finally {
      setBatchBusy(false);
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
        <span className="zi-schedule-meta tabular-nums">
          Ocupación: <strong>{analysis.utilizationPercent}%</strong> · {analysis.totalBookedMinutes} min ocupados · {analysis.freeMinutes} min libres
        </span>
      </div>

      <div className="zi-form-grid">
        <label className="pp-label">
          Especialidad / tipo de cita
          <select
            className="pp-select"
            value={specialty}
            onChange={(e) => {
              setSpecialty(e.target.value);
              setSelectedSlotTime('');
            }}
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
            onChange={(e) => {
              setPatientNeed(
                e.target.value as 'rutina' | 'seguimiento' | 'posoperatorio' | 'urgente'
              );
              setSelectedSlotTime('');
            }}
          >
            <option value="rutina">Rutina</option>
            <option value="seguimiento">Seguimiento</option>
            <option value="posoperatorio">Posoperatorio</option>
            <option value="urgente">Prioridad urgente</option>
          </select>
        </label>

        <label className="pp-label">
          Duración estimada
          <select
            className="pp-select"
            value={customDuration}
            onChange={(e) => {
              setCustomDuration(e.target.value);
              setSelectedSlotTime('');
            }}
          >
            {DURATION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="pp-label">
          Preferencia horaria
          <select
            className="pp-select"
            value={preferredWindow}
            onChange={(e) => {
              setPreferredWindow(e.target.value as 'cualquiera' | 'manana' | 'tarde');
              setSelectedSlotTime('');
            }}
          >
            <option value="cualquiera">Todo el día</option>
            <option value="manana">Mañana (08:00 – 12:30)</option>
            <option value="tarde">Tarde (14:00 – 18:00)</option>
          </select>
        </label>
      </div>

      <div>
        <div className="zi-subhead-row">
          <h4 className="zi-subhead-title">
            <CalendarClock size={15} aria-hidden="true" /> Franjas recomendadas ({analysis.estimatedDurationMinutes} min)
          </h4>
          {selectedSlotTime ? (
            <button
              type="button"
              className="pp-btn alt zi-btn-compact"
              onClick={() => void handleCopySlot(selectedSlotTime)}
            >
              {copiedSlot === selectedSlotTime ? (
                <>
                  <Check size={14} aria-hidden="true" /> Copiada {selectedSlotTime}
                </>
              ) : (
                <>
                  <Copy size={14} aria-hidden="true" /> Copiar franja {selectedSlotTime}
                </>
              )}
            </button>
          ) : null}
        </div>
        {analysis.freeSlots.length === 0 ? (
          <p className="muted zi-empty-copy">
            Sin franjas libres para {analysis.estimatedDurationMinutes} min en la ventana seleccionada. Prueba otra jornada o el día {analysis.nextRecommendedDate}.
          </p>
        ) : (
          <div className="zi-slot-row" role="listbox" aria-label="Franjas horarias recomendadas">
            {analysis.freeSlots.map((slot) => {
              const isSelected = selectedSlotTime === slot.time;
              return (
                <button
                  key={slot.time}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`zi-slot-pill tabular-nums ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => setSelectedSlotTime(slot.time)}
                >
                  <strong>{slot.time}</strong>
                  <small>Afinidad {slot.score}% · {slot.durationMinutes} min</small>
                  <small>{slot.reason}</small>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {analysis.noShowCandidates.length > 0 ? (
        <div className="zi-panel" role="region" aria-label="Posibles inasistencias detectadas">
          <div className="zi-subhead-row">
            <h4 className="zi-subhead-title">
              <UserX size={15} aria-hidden="true" /> Posibles inasistencias por reorganizar ({analysis.noShowCandidates.length})
            </h4>
            {onRescheduleAppointment && canManageSchedule && analysis.noShowCandidates.length > 1 ? (
              <button
                type="button"
                className="pp-btn alt zi-btn-compact"
                disabled={batchBusy || Boolean(busyId)}
                onClick={() => void handleBatchReorganize()}
              >
                <RefreshCw size={14} aria-hidden="true" />
                {batchBusy ? 'Reorganizando lote…' : 'Reorganizar todas'}
              </button>
            ) : null}
          </div>
          {analysis.noShowCandidates.map((item) => (
            <article key={item.appointment.id} className="zi-noshow-row">
              <div className="zi-noshow-copy">
                <strong>
                  {item.appointment.petName} · {item.appointment.reason}
                </strong>
                <div className="muted tabular-nums zi-noshow-meta">
                  Fecha previa: {item.appointment.requestedDate} ({item.appointment.requestedTime}) ·{' '}
                  {item.daysOverdue} {item.daysOverdue === 1 ? 'día' : 'días'} sin cierre
                </div>
                {item.repeatNoShowCount >= 2 ? (
                  <div className="zi-repeat-warning tabular-nums">
                    <AlertTriangle size={13} aria-hidden="true" />
                    Reincidente: {item.repeatNoShowCount} inasistencias previas sin cierre (conviene confirmar por teléfono).
                  </div>
                ) : null}
              </div>
              {onRescheduleAppointment && canManageSchedule ? (
                <button
                  type="button"
                  className="pp-btn alt"
                  disabled={batchBusy || busyId === item.appointment.id}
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
